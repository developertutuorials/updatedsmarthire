import express from "express";
import { rateLimit } from "express-rate-limit";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";
import { one, execute } from "./db.js";

const deriveKey = promisify(scrypt);
const sessionLength = 7 * 24 * 60 * 60 * 1000;
const cookieName = "smarthire_session";
const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.SMARTHIRE_COOKIE_SECURE === undefined
    ? process.env.NODE_ENV === "production"
    : process.env.SMARTHIRE_COOKIE_SECURE === "true",
  path: "/",
};
const hashToken = (token) => createHash("sha256").update(token).digest("hex");
const readToken = (req) => /(?:^|;\s*)smarthire_session=([a-f0-9]{64})(?:;|$)/
  .exec(req.headers.cookie ?? "")?.[1];
const getPublicUser = id => one('SELECT id, email, full_name AS "fullName", role FROM users WHERE id = $1', id);

export async function loadUser(req, _, next) {
  const token = readToken(req);
  if (token) {
    req.user = await one(`
      SELECT users.id, users.email, users.full_name AS "fullName", users.role
      FROM sessions JOIN users ON users.id = sessions.user_id
      WHERE token_hash = $1 AND expires_at > $2
    `, hashToken(token), Date.now());
  }
  next();
}

export function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "Sign in to continue." });
  next();
}

export function requireRole(role) {
  return (req, res, next) => {
    if (req.user?.role !== role) return res.status(403).json({ error: `This action requires a ${role} account.` });
    next();
  };
}

const credentials = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(8).max(128),
});

async function startSession(req, res, userId, status = 200) {
  const previous = readToken(req);
  if (previous) await execute("DELETE FROM sessions WHERE token_hash = $1", hashToken(previous));
  await execute("DELETE FROM sessions WHERE expires_at <= $1", Date.now());
  const token = randomBytes(32).toString("hex");
  await execute("INSERT INTO sessions VALUES ($1, $2, $3)", hashToken(token), userId, Date.now() + sessionLength);
  res.cookie(cookieName, token, { ...cookieOptions, maxAge: sessionLength });
  res.status(status).json(await getPublicUser(userId));
}

export const auth = express.Router();

auth.get("/session", async (req, res) => res.json(req.user ?? null));

const credentialLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many sign-in attempts. Please try again later." },
});

auth.post("/register", credentialLimit, async (req, res) => {
  const { email, password, fullName } = credentials.extend({
    fullName: z.string().trim().min(1).max(100),
  }).parse(req.body);
  const salt = randomBytes(16).toString("hex");
  const digest = await deriveKey(password, salt, 64);
  const result = await execute("INSERT INTO users (email, full_name, password) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING id", email, fullName, `${salt}:${digest.toString("hex")}`);
  if (!result.changes) return res.status(409).json({ error: "An account already exists for this email." });
  await startSession(req, res, result.id, 201);
});

auth.post("/login", credentialLimit, async (req, res) => {
  const { email, password } = credentials.parse(req.body);
  const user = await one("SELECT id, password FROM users WHERE email = $1", email);
  const [salt, digest] = user?.password.split(":") ?? ["0".repeat(32), "0".repeat(128)];
  const actual = await deriveKey(password, salt, 64);
  if (!timingSafeEqual(actual, Buffer.from(digest, "hex")) || !user) {
    return res.status(401).json({ error: "Email or password is incorrect." });
  }
  await startSession(req, res, user.id);
});

auth.post("/logout", async (req, res) => {
  const token = readToken(req);
  if (token) await execute("DELETE FROM sessions WHERE token_hash = $1", hashToken(token));
  res.clearCookie(cookieName, cookieOptions).json(null);
});

auth.patch("/role", requireUser, async (req, res) => {
  const role = z.enum(["candidate", "recruiter"]).parse(req.body?.role);
  const result = await execute("UPDATE users SET role = $1 WHERE id = $2 AND role IS NULL", role, req.user.id);
  if (!result.changes && req.user.role !== role) {
    return res.status(409).json({ error: "This account already has a role." });
  }
  res.json(await getPublicUser(req.user.id));
});
