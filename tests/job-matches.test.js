import test from "node:test";
import assert from "node:assert/strict";
import { matchInput, matchJobs, checkResume } from "../server/resume.js";

test("role and location constrain results, resume terms improve rank", () => {
  const input = matchInput({
    resumeText: "React SQL", jobDescription: "React Engineer Bengaluru",
    role: "React Engineer", location: "Bengaluru",
  });
  const job = {
    id: 1, title: "React Engineer", location: "Bangalore", company: { name: "Example" },
    description: "SQL", requirements: "",
  };
  const matches = matchJobs(input, [
    { ...job, id: 2, description: "" }, job,
    { ...job, id: 3, location: "Delhi" }, { ...job, id: 4, title: "Designer" },
  ]);
  assert.deepEqual(matches.map(row => row.applyUrl), ["/job/1?apply=1", "/job/2?apply=1"]);
  assert.equal(matches[0].score, 21);
});

test("empty resumes fail validation and checker returns keyword coverage", () => {
  assert.throws(() => matchInput({ resumeText: " ", jobDescription: "React" }));
  const report = checkResume({ resumeText: "Skills: React", jobDescription: "React Python" });
  assert.deepEqual(report.keywords_found, ["react"]);
  assert.deepEqual(report.keywords_missing, ["python"]);
});
