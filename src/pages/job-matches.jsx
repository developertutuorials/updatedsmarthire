import { useEffect, useRef, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { ArrowUpRight, Bot, Send, Paperclip } from "lucide-react";
import { api } from "@/api/client";
import { useUser } from "@/auth/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { readResume } from "@/lib/read-resume";

export default function JobMatches() {
  const { user } = useUser();
  const [resumeText, setResume] = useState("");
  const [answers, setAnswers] = useState([]);
  const [draft, setDraft] = useState("");
  const chat = useRef(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (chat.current) chat.current.scrollTop = chat.current.scrollHeight;
  }, [answers, loading, result, error]);

  if (user.role !== "candidate") return <Navigate to="/jobs" replace />;

  async function upload(event) {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = "";
    setLoading(true);
    setError("");
    try {
      const text = await readResume(file);
      if (!text) throw new Error("Use a PDF with selectable text or a TXT file.");
      setResume(text);
      setAnswers([file.name]);
      setDraft("");
      setResult(null);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setLoading(false);
    }
  }

  const [filename, role, skills, location] = answers;
  const prompt = !filename ? "Upload your resume to get started."
    : !role ? "What role are you looking for? For example, Software Engineer."
    : !skills ? `Which skills should I prioritize for ${role}? You can say “Use my resume”.`
    : !location ? "Where would you like to work? Enter a city, Remote or Anywhere."
    : result ? `I found ${result.matches.length} matches. Want to try another location or change your role?`
    : "Send your location again to retry.";

  async function reply(value) {
    const answer = value.trim();
    if (!answer || loading) return;
    setDraft("");
    setError("");
    if (!role || !skills) {
      setAnswers([...answers, answer]);
      return;
    }
    const query = [role, skills === "Use my resume" ? "" : skills, answer === "Anywhere" ? "" : answer]
      .filter(Boolean).join(" ");
    setAnswers([filename, role, skills, answer]);
    setLoading(true);
    setResult(null);
    try {
      const data = await api("/job-matches", {
        method: "POST", body: { resumeText, jobDescription: query, role, location: answer },
      });
      setResult({ ...data, query });
    } catch (failure) {
      setError(failure.message === "Endpoint not found."
        ? "This server needs an update. Restart the SmartHire API and retry."
        : failure.message);
    } finally {
      setLoading(false);
    }
  }

  const keyword = encodeURIComponent(result?.query ?? "");
  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="gradient-title text-4xl font-bold sm:text-6xl">Job Match Agent</h1>
      <section className="mt-6 rounded-2xl border bg-background/60 p-5">
        <div ref={chat} role="log" aria-live="polite" className="flex max-h-80 flex-col gap-3 overflow-y-auto">
          {answers.map((answer, index) => (
            <div key={index} className="flex flex-col gap-2">
              <p className="text-sm text-muted-foreground">{["Resume", "Preferred role", "Skills", "Location"][index]}</p>
              <p className="max-w-[85%] self-end break-words rounded-2xl rounded-br-sm bg-blue-600 px-4 py-2 text-white">{answer}</p>
            </div>
          ))}
          <div className="flex items-start gap-3">
            <Bot className="mt-2 shrink-0 text-blue-400" />
            <p className="rounded-2xl rounded-tl-sm bg-muted px-4 py-3">{loading ? "Working on your request…" : prompt}</p>
          </div>
        </div>
        {error && <p role="alert" className="mt-3 text-red-400">{error}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm focus-within:ring-2">
            <Paperclip size={16} /> {filename ? "Replace resume" : "Upload PDF or TXT · 5 MB max"}
            <input className="sr-only" type="file" accept=".pdf,.txt" disabled={loading} onChange={upload} />
          </label>
          {role && <Button variant="outline" disabled={loading} onClick={() => {
            setAnswers([filename]); setResult(null); setError(""); setDraft("");
          }}>Change role or skills</Button>}
          {role && !skills && <Button variant="outline" disabled={loading} onClick={() => reply("Use my resume")}>Use my resume</Button>}
          {skills && ["Remote", "Anywhere"].map(choice => (
            <Button key={choice} variant="outline" disabled={loading} onClick={() => reply(choice)}>{choice}</Button>
          ))}
        </div>
        {filename && <form className="mt-4 flex gap-2" onSubmit={event => { event.preventDefault(); reply(draft); }}>
          <Input aria-label="Reply to agent" placeholder={location ? "Try a new location…" : "Type your reply…"}
            value={draft} onChange={event => setDraft(event.target.value)} maxLength={100} disabled={loading} />
          <Button variant="blue" aria-label="Send reply" disabled={loading || !draft.trim()}><Send size={18} /></Button>
        </form>}
      </section>
      {result && <>
        <div className="my-6 flex flex-wrap items-center gap-4">
          <h2 className="mr-auto text-xl font-semibold">{result.matches.length} matching jobs</h2>
          <a target="_blank" rel="noreferrer" href={`https://www.linkedin.com/jobs/search/?keywords=${keyword}`}>Search LinkedIn ↗</a>
          <a target="_blank" rel="noreferrer" href={`https://www.naukri.com/${encodeURIComponent(result.query.replace(/[^a-z0-9]+/gi, "-"))}-jobs`}>Search Naukri ↗</a>
        </div>
        {result.unavailable.length > 0 && <p role="status">Unavailable right now: {result.unavailable.join(", ")}</p>}
        {!result.matches.length && <p>Try a different role or add a specific skill.</p>}
        <div className="grid gap-4 md:grid-cols-2">
          {result.matches.map(job => (
            <article key={job.applyUrl} className="flex flex-col gap-3 rounded-xl border p-5">
              <p className="text-sm text-muted-foreground">{job.company.name} · {job.location}</p>
              <h3 className="text-xl font-bold">{job.title}</h3>
              <p className="text-sm text-blue-400">{job.keywords.join(" · ")}</p>
              <div className="mt-auto">
                <Button asChild variant="outline">
                  {job.source === "SmartHire"
                    ? <Link to={job.applyUrl}>Apply on SmartHire</Link>
                    : <a href={job.applyUrl} target="_blank" rel="noreferrer">Apply via {job.source} <ArrowUpRight size={16} /></a>}
                </Button>
              </div>
            </article>
          ))}
        </div>
      </>}
    </main>
  );
}
