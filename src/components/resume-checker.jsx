import { readResume } from "@/lib/read-resume";
import { useState, useRef } from "react";
import { api } from "@/api/client";

const ResumeChecker = () => {
  const [file, setFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [jobDescription, setJobDescription] = useState("");
  const fileInputRef = useRef(null);

  const handleFileChange = (selectedFile) => {
    if (!selectedFile) return;
    if (!/\.(txt|pdf)$/i.test(selectedFile.name)) {
      setError("Upload a text file or a PDF with selectable text.");
      setFile(null);
      setResult(null);
      return;
    }
    if (selectedFile.size > 5 * 1024 * 1024) {
      setError("Choose a file up to 5 MB.");
      setFile(null);
      setResult(null);
      return;
    }
    setFile(selectedFile);
    setResult(null);
    setError(null);
  };

  const handleAnalyze = async () => {
    if (!file) return;
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const resumeText = await readResume(file);
      const analysis = await api("/resume-check", {
        method: "POST",
        body: { resumeText, jobDescription },
      });
      setResult(analysis);
    } catch (err) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const getScoreColor = (score) => {
    if (score >= 80) return "#22c55e";
    if (score >= 60) return "#f59e0b";
    if (score >= 40) return "#f97316";
    return "#ef4444";
  };

  const getGradeBg = (grade) => {
    const map = {
      A: "#22c55e",
      B: "#84cc16",
      C: "#f59e0b",
      D: "#f97316",
      F: "#ef4444",
    };
    return map[grade] || "#6b7280";
  };

  const CircularScore = ({ score }) => {
    const radius = 54;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (score / 100) * circumference;
    const color = getScoreColor(score);

    return (
      <div className="flex flex-col items-center">
        <svg width="140" height="140" className="rotate-[-90deg]">
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke="#e5e7eb"
            strokeWidth="10"
          />
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth="10"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            style={{ transition: "stroke-dashoffset 1s ease" }}
          />
        </svg>
        <div
          className="absolute flex flex-col items-center"
          style={{ marginTop: "30px" }}
        >
          <span className="text-4xl font-bold" style={{ color }}>
            {score}
          </span>
          <span className="text-xs text-gray-500 font-medium">ATS Score</span>
        </div>
      </div>
    );
  };

  const SectionBar = ({ label, score }) => (
    <div className="mb-3">
      <div className="flex justify-between text-sm mb-1">
        <span className="text-gray-600 font-medium">{label}</span>
        <span className="font-bold" style={{ color: getScoreColor(score) }}>
          {score}%
        </span>
      </div>
      <div className="w-full bg-gray-100 rounded-full h-2">
        <div
          className="h-2 rounded-full transition-all duration-700"
          style={{ width: `${score}%`, backgroundColor: getScoreColor(score) }}
        />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 py-10 px-4">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 bg-blue-50 text-blue-700 text-sm font-semibold px-4 py-2 rounded-full mb-4">
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
              <path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
            Local Resume Analysis
          </div>
          <h1 className="text-4xl font-extrabold text-gray-900 mb-3">
            Resume ATS Score Checker
          </h1>
          <p className="text-gray-500 text-lg max-w-xl mx-auto">
            Check for common resume sections and compare your wording with a job description.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          {/* Upload Box */}
          <div
            className={`bg-white rounded-2xl border-2 border-dashed p-8 flex flex-col items-center justify-center cursor-pointer transition-all ${
              isDragging
                ? "border-blue-500 bg-blue-50"
                : "border-gray-200 hover:border-blue-400"
            }`}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFileChange(e.dataTransfer.files[0]);
            }}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.pdf"
              className="hidden"
              onChange={(e) => handleFileChange(e.target.files[0])}
            />
            <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center mb-4">
              <svg
                className="w-8 h-8 text-blue-500"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                />
              </svg>
            </div>
            {file ? (
              <div className="text-center">
                <p className="font-semibold text-gray-800">{file.name}</p>
                <p className="text-sm text-gray-400 mt-1">
                  {(file.size / 1024).toFixed(1)} KB
                </p>
                <button
                  className="mt-3 text-xs text-blue-500 hover:underline"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFile(null);
                    setResult(null);
                  }}
                >
                  Change file
                </button>
              </div>
            ) : (
              <div className="text-center">
                <p className="font-semibold text-gray-700">
                  Drop your resume here
                </p>
                <p className="text-sm text-gray-400 mt-1">or click to browse</p>
                <p className="text-xs text-gray-300 mt-2">
                  .txt, .pdf
                </p>
              </div>
            )}
          </div>

          {/* Job Description */}
          <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm">
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Job Description{" "}
              <span className="text-gray-400 font-normal">
                (optional but recommended)
              </span>
            </label>
            <textarea
              className="w-full h-40 text-sm text-gray-700 border border-gray-200 rounded-xl p-3 resize-none focus:outline-none focus:ring-2 focus:ring-blue-300"
              placeholder="Paste the job description here to get a tailored ATS score and keyword match analysis..."
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
            />
          </div>
        </div>

        {/* Analyze Button */}
        <div className="flex justify-center mb-8">
          <button
            onClick={handleAnalyze}
            disabled={!file || loading}
            className="px-10 py-4 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white font-bold text-lg rounded-2xl shadow-lg transition-all flex items-center gap-3"
          >
            {loading ? (
              <>
                <svg
                  className="animate-spin w-5 h-5"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8v8z"
                  />
                </svg>
                Analyzing Resume...
              </>
            ) : (
              <>
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M13 10V3L4 14h7v7l9-11h-7z"
                  />
                </svg>
                Analyze Resume
              </>
            )}
          </button>
        </div>

        {/* Error */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-5 mb-6 text-red-700 flex items-start gap-3">
            <svg
              className="w-5 h-5 mt-0.5 flex-shrink-0"
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path
                fillRule="evenodd"
                d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                clipRule="evenodd"
              />
            </svg>
            <p className="text-sm font-medium">{error}</p>
          </div>
        )}

        {/* Results */}
        {result && (
          <div className="space-y-6">
            {/* Score Overview */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8">
              <div className="flex flex-col md:flex-row items-center gap-8">
                <div className="relative flex items-center justify-center">
                  <CircularScore score={result.ats_score} />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-3">
                    <span
                      className="text-white text-2xl font-extrabold w-12 h-12 rounded-xl flex items-center justify-center"
                      style={{ backgroundColor: getGradeBg(result.grade) }}
                    >
                      {result.grade}
                    </span>
                    <div>
                      <p className="text-xl font-bold text-gray-900">
                        {result.ats_score >= 80
                          ? "Excellent Resume!"
                          : result.ats_score >= 60
                            ? "Good, Needs Minor Fixes"
                            : result.ats_score >= 40
                              ? "Average, Needs Work"
                              : "Needs Major Improvement"}
                      </p>
                      <p className="text-sm text-gray-500">
                        ATS Compatibility Grade
                      </p>
                    </div>
                  </div>
                  <p className="text-gray-600 leading-relaxed">
                    {result.summary}
                  </p>
                </div>
              </div>
            </div>

            {/* Section Scores */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
              <h3 className="text-lg font-bold text-gray-800 mb-5">
                Section Breakdown
              </h3>
              <SectionBar
                label="Contact Information"
                score={result.sections.contact_info}
              />
              <SectionBar
                label="Work Experience"
                score={result.sections.work_experience}
              />
              <SectionBar label="Education" score={result.sections.education} />
              <SectionBar label="Skills" score={result.sections.skills} />
              <SectionBar
                label="Formatting"
                score={result.sections.formatting}
              />
            </div>

            {/* Strengths & Improvements */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-green-50 rounded-2xl border border-green-100 p-6">
                <h3 className="text-base font-bold text-green-800 mb-4 flex items-center gap-2">
                  <svg
                    className="w-5 h-5"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                  >
                    <path
                      fillRule="evenodd"
                      d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                      clipRule="evenodd"
                    />
                  </svg>
                  Strengths
                </h3>
                <ul className="space-y-2">
                  {result.strengths.map((s, i) => (
                    <li
                      key={i}
                      className="text-sm text-green-800 flex items-start gap-2"
                    >
                      <span className="mt-1 w-1.5 h-1.5 bg-green-500 rounded-full flex-shrink-0" />
                      {s}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="bg-amber-50 rounded-2xl border border-amber-100 p-6">
                <h3 className="text-base font-bold text-amber-800 mb-4 flex items-center gap-2">
                  <svg
                    className="w-5 h-5"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                  >
                    <path
                      fillRule="evenodd"
                      d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                      clipRule="evenodd"
                    />
                  </svg>
                  Improvements
                </h3>
                <ul className="space-y-2">
                  {result.improvements.map((s, i) => (
                    <li
                      key={i}
                      className="text-sm text-amber-800 flex items-start gap-2"
                    >
                      <span className="mt-1 w-1.5 h-1.5 bg-amber-500 rounded-full flex-shrink-0" />
                      {s}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Keywords */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
              <h3 className="text-lg font-bold text-gray-800 mb-4">
                Keyword Analysis
              </h3>
              <div className="mb-4">
                <p className="text-sm font-semibold text-green-700 mb-2">
                  ✅ Found in Resume
                </p>
                <div className="flex flex-wrap gap-2">
                  {result.keywords_found.map((kw, i) => (
                    <span
                      key={i}
                      className="bg-green-100 text-green-700 text-xs font-semibold px-3 py-1 rounded-full"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-sm font-semibold text-red-600 mb-2">
                  ❌ Missing Keywords
                </p>
                <div className="flex flex-wrap gap-2">
                  {result.keywords_missing.map((kw, i) => (
                    <span
                      key={i}
                      className="bg-red-50 text-red-600 text-xs font-semibold px-3 py-1 rounded-full border border-red-200"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Quick Wins */}
            <div className="bg-blue-50 rounded-2xl border border-blue-100 p-6">
              <h3 className="text-lg font-bold text-blue-800 mb-4 flex items-center gap-2">
                <svg
                  className="w-5 h-5"
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path d="M11.3 1.046A1 1 0 0112 2v5h4a1 1 0 01.82 1.573l-7 10A1 1 0 018 18v-5H4a1 1 0 01-.82-1.573l7-10a1 1 0 011.12-.38z" />
                </svg>
                Quick Wins — Do These First
              </h3>
              <ol className="space-y-3">
                {result.quick_wins.map((tip, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <span className="bg-blue-600 text-white text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0">
                      {i + 1}
                    </span>
                    <p className="text-sm text-blue-800">{tip}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ResumeChecker;
