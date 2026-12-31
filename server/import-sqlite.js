import Database from "better-sqlite3";
import { db, initialize } from "./db.js";

const source = new Database(process.argv[2] ?? "server/data/smarthire.sqlite", {
  readonly: true, fileMustExist: true,
});
const tables = {
  users: "id email full_name password role",
  companies: "id name logo logo_type",
  jobs: "id recruiter_id company_id title description location requirements isopen created_at",
  applications: "id job_id applicant_id name experience skills education status created_at resume resume_type resume_name",
  saved_jobs: "id user_id job_id",
};

await initialize();
const client = await db.connect();
try {
  source.exec("BEGIN");
  await client.query("BEGIN");
  await client.query("LOCK TABLE users, companies, jobs, applications, saved_jobs IN EXCLUSIVE MODE");
  for (const [table, fields] of Object.entries(tables)) {
    const existing = await client.query(`SELECT 1 FROM ${table} LIMIT 1`);
    if (existing.rowCount) throw new Error("Import requires an empty destination.");
    const columns = fields.split(" ");
    const placeholders = columns.map((_, index) => "$" + (index + 1));
    const sql = `INSERT INTO ${table} (${columns.join(",")}) VALUES (${placeholders.join(",")})`;
    for (const row of source.prepare(`SELECT * FROM ${table}`).iterate()) {
      await client.query(sql, columns.map(column => row[column === "full_name" ? "fullName" : column]));
    }
    await client.query(`SELECT setval(pg_get_serial_sequence('${table}', 'id'), COALESCE(MAX(id), 1), COUNT(*) > 0) FROM ${table}`);
  }
  await client.query("COMMIT");
  console.log("Import complete. Sign in again to create a new session.");
} catch (error) {
  await client.query("ROLLBACK");
  console.error("Import failed:", error.code ?? error.message);
  process.exitCode = 1;
} finally {
  source.close();
  client.release();
  await db.end();
}
