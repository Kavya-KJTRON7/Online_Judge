import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import Editor from "@monaco-editor/react";
import API from "./api";

const DEFAULT_CPP_CODE = `#include <iostream>
using namespace std;

int main() {
    // Write your solution here
    int a, b;
    if (cin >> a >> b) {
        cout << a + b;
    }
    return 0;
}
`;

export default function ProblemDetail() {
  const { id } = useParams();
  const [problem, setProblem] = useState(null);
  const [code, setCode] = useState(DEFAULT_CPP_CODE);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [activeTab, setActiveTab] = useState("description");
  const [consoleOpen, setConsoleOpen] = useState(true);

  // 1. Fetch problem details on load
  useEffect(() => {
    async function fetchProblem() {
      try {
        const res = await API.get(`/problems/${id}`);
        setProblem(res.data.problem);
      } catch (err) {
        console.error("Failed to load problem:", err);
      }
    }
    fetchProblem();
  }, [id]);

  // 2. Handle code submission via RabbitMQ async queue
  const handleSubmit = async () => {
    setSubmitting(true);
    setResult({
      verdict: "Pending",
      executionTime: 0,
      testCasesPassed: 0,
      totalTestCases: problem?.testcases?.length || 1
    });
    setConsoleOpen(true);

    const user = JSON.parse(localStorage.getItem("user") || "{}");

    try {
      // Step A: Send code to queue (returns in ~15ms)
      const res = await API.post("/submissions", {
        problemId: id,
        language: "cpp",
        code: code,
        userId: user._id || "6ab937103240b1549fcfb161"
      });

      const submissionId = res.data.submission._id;

      // Step B: Poll every 1s until verdict changes from "Pending"
      const pollTimer = setInterval(async () => {
        try {
          const pollRes = await API.get(`/submissions/${submissionId}`);
          const current = pollRes.data.submission;

          if (current.verdict !== "Pending") {
            clearInterval(pollTimer);
            setResult({
              ...current,
              totalTestCases: problem?.testcases?.length || current.totalTestCases || 1
            });
            setSubmitting(false);
          }
        } catch (pollErr) {
          console.error("Polling error:", pollErr);
          clearInterval(pollTimer);
          setSubmitting(false);
        }
      }, 1000);

    } catch (err) {
      console.error("Submission failed:", err);
      setResult({
        verdict: err.response?.data?.message || "Error submitting code",
        executionTime: 0,
        testCasesPassed: 0,
        totalTestCases: problem?.testcases?.length || 1
      });
      setSubmitting(false);
    }
  };

  const getDifficultyBadge = (diff) => {
    const config = {
      Easy: { color: "#00b8a3", bg: "#00b8a318" },
      Medium: { color: "#ffc01e", bg: "#ffc01e18" },
      Hard: { color: "#ff375f", bg: "#ff375f18" }
    }[diff] || { color: "#ccc", bg: "#333" };

    return (
      <span style={{ ...styles.diffBadge, color: config.color, backgroundColor: config.bg }}>
        {diff}
      </span>
    );
  };

  if (!problem) {
    return (
      <div style={styles.loadingContainer}>
        <div style={styles.spinner}></div>
        <p style={{ color: "#888", marginTop: "16px" }}>Loading problem workspace...</p>
      </div>
    );
  }

  // Verdict style helpers
  const isPending = result?.verdict === "Pending";
  const isAccepted = result?.verdict === "Accepted";
  const verdictColor = isPending ? "#ffa116" : isAccepted ? "#00b8a3" : "#ff375f";
  const verdictBg = isPending ? "#2b1e09" : isAccepted ? "#0d2119" : "#281216";

  return (
    <div style={styles.workspace}>
      {/* LEFT PANEL: Problem Description & Test Cases */}
      <div style={styles.leftPanel}>
        <div style={styles.leftHeader}>
          <Link to="/" style={styles.backLink}>← All Problems</Link>
          <div style={styles.titleRow}>
            <h1 style={styles.problemTitle}>{problem.title}</h1>
            {getDifficultyBadge(problem.difficulty)}
          </div>

          {/* TAGS */}
          <div style={styles.tagWrap}>
            {problem.tags && problem.tags.map((t, idx) => (
              <span key={idx} style={styles.tag}>{t}</span>
            ))}
          </div>

          {/* TABS */}
          <div style={styles.tabBar}>
            <button
              onClick={() => setActiveTab("description")}
              style={{ ...styles.tabBtn, ...(activeTab === "description" ? styles.activeTab : {}) }}
            >
              📄 Description
            </button>
            <button
              onClick={() => setActiveTab("examples")}
              style={{ ...styles.tabBtn, ...(activeTab === "examples" ? styles.activeTab : {}) }}
            >
              🧪 Test Cases ({problem.testcases ? problem.testcases.length : 0})
            </button>
          </div>
        </div>

        {/* TAB CONTENT */}
        <div style={styles.leftContent}>
          {activeTab === "description" && (
            <div style={styles.descriptionText}>
              {problem.description}
            </div>
          )}

          {activeTab === "examples" && (
            <div>
              {problem.testcases && problem.testcases.map((tc, idx) => (
                <div key={idx} style={styles.exampleCard}>
                  <div style={styles.exampleHeader}>Case #{idx + 1} {tc.isHidden && <span style={styles.hiddenPill}>Hidden</span>}</div>
                  <div style={styles.codeBlockWrap}>
                    <div style={styles.codeLabel}>Input:</div>
                    <pre style={styles.codePre}>{tc.input || "<empty>"}</pre>
                  </div>
                  <div style={styles.codeBlockWrap}>
                    <div style={styles.codeLabel}>Expected Output:</div>
                    <pre style={styles.codePre}>{tc.expectedOutput}</pre>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT PANEL: Monaco Editor & Submit */}
      <div style={styles.rightPanel}>
        {/* TOOLBAR */}
        <div style={styles.toolbar}>
          <div style={styles.langPill}>
            <span style={{ color: "#007acc", fontWeight: "bold" }}>C++</span>
            <span style={{ color: "#666", fontSize: "11px" }}>gcc 13</span>
          </div>

          <button
            onClick={handleSubmit}
            disabled={submitting}
            style={{
              ...styles.submitBtn,
              backgroundColor: submitting ? "#333" : "#00b8a3",
              cursor: submitting ? "not-allowed" : "pointer",
              opacity: submitting ? 0.8 : 1
            }}
          >
            {submitting ? "⏳ Sandboxing in Docker..." : "▶ Submit Code"}
          </button>
        </div>

        {/* MONACO CODE EDITOR */}
        <div style={{
          flex: result && consoleOpen ? "0 0 60%" : "1 1 auto",
          minHeight: "150px",
          position: "relative",
          overflow: "hidden"
        }}>
          <Editor
            height="100%"
            defaultLanguage="cpp"
            theme="vs-dark"
            value={code}
            onChange={(newCode) => setCode(newCode || "")}
            options={{
              fontSize: 14,
              fontFamily: "'Fira Code', Consolas, Monaco, monospace",
              minimap: { enabled: false },
              scrollBeyondLastLine: false,
              automaticLayout: true,
              tabSize: 4
            }}
          />
        </div>

        {/* VERDICT CONSOLE DRAWER (CLICK TO EXPAND / COLLAPSE) */}
        {result && (
          <div style={{
            ...styles.consoleDrawer,
            height: consoleOpen ? "40%" : "44px",
            borderTop: `2px solid ${verdictColor}`
          }}>
            {/* CLICKABLE DRAWER HEADER */}
            <div
              onClick={() => setConsoleOpen(!consoleOpen)}
              style={{
                ...styles.drawerHeader,
                backgroundColor: verdictBg
              }}
            >
              <div style={styles.drawerHeaderLeft}>
                <span style={{
                  fontSize: "15px",
                  fontWeight: "700",
                  color: verdictColor
                }}>
                  {isPending
                    ? "⏳ In Queue / Judging..."
                    : isAccepted
                    ? "🎉 Accepted"
                    : `❌ ${result.verdict}`}
                </span>
                <span style={styles.pullToggle}>
                  {consoleOpen ? "▼ Minimize" : "▲ Pull up to view output"}
                </span>
              </div>

              <div style={styles.statPills}>
                {!isPending && (
                  <>
                    <span style={styles.statPill}>⏱️ {result.executionTime} ms</span>
                    <span style={styles.statPill}>
                      ✓ {result.testCasesPassed} / {result.totalTestCases || 1} passed
                    </span>
                  </>
                )}
                {isPending && (
                  <span style={{ ...styles.statPill, color: "#ffa116" }}>Running sandbox...</span>
                )}
              </div>
            </div>

            {/* EXPANDED DRAWER BODY */}
            {consoleOpen && (
              <div style={styles.drawerBody}>
                {isPending ? (
                  <div style={styles.pendingNotice}>
                    <div style={styles.miniSpinner}></div>
                    <span>Worker is running solution against sandbox test cases...</span>
                  </div>
                ) : (
                  <div>
                    <div style={{ fontSize: "12px", color: "#888", marginBottom: "8px", fontWeight: "600" }}>
                      Test Case Breakdown:
                    </div>
                    <div style={styles.casesList}>
                      {problem.testcases && problem.testcases.map((tc, idx) => {
                        const isPassed = idx < result.testCasesPassed;
                        return (
                          <div key={idx} style={styles.caseRow}>
                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                              <span style={{
                                fontSize: "12px",
                                fontWeight: "bold",
                                color: isPassed ? "#00b8a3" : "#ff375f"
                              }}>
                                {isPassed ? "✓ Passed" : "✗ Failed"} — Case #{idx + 1}
                              </span>
                              {tc.isHidden && <span style={styles.hiddenPill}>Hidden</span>}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const styles = {
  workspace: {
    display: "flex",
    height: "calc(100vh - 56px)",
    maxHeight: "calc(100vh - 56px)",
    backgroundColor: "#141414",
    color: "#fff",
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    overflow: "hidden"
  },
  loadingContainer: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    height: "70vh"
  },
  spinner: {
    width: "36px",
    height: "36px",
    border: "3px solid #333",
    borderTop: "3px solid #ffa116",
    borderRadius: "50%",
    animation: "spin 1s linear infinite"
  },
  miniSpinner: {
    width: "14px",
    height: "14px",
    border: "2px solid #555",
    borderTop: "2px solid #ffa116",
    borderRadius: "50%",
    animation: "spin 0.8s linear infinite"
  },
  leftPanel: {
    width: "42%",
    borderRight: "1px solid #262626",
    display: "flex",
    flexDirection: "column",
    backgroundColor: "#1a1a1a",
    overflow: "hidden"
  },
  leftHeader: {
    padding: "20px 24px 0 24px",
    borderBottom: "1px solid #262626"
  },
  backLink: {
    color: "#888",
    textDecoration: "none",
    fontSize: "13px",
    display: "inline-block",
    marginBottom: "12px"
  },
  titleRow: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    marginBottom: "10px"
  },
  problemTitle: {
    fontSize: "22px",
    fontWeight: "700",
    margin: 0
  },
  diffBadge: {
    padding: "3px 10px",
    borderRadius: "12px",
    fontSize: "12px",
    fontWeight: "600"
  },
  tagWrap: {
    display: "flex",
    gap: "6px",
    flexWrap: "wrap",
    marginBottom: "16px"
  },
  tag: {
    backgroundColor: "#262626",
    color: "#aaa",
    fontSize: "11px",
    padding: "3px 8px",
    borderRadius: "4px"
  },
  tabBar: {
    display: "flex",
    gap: "16px"
  },
  tabBtn: {
    background: "none",
    border: "none",
    color: "#888",
    padding: "10px 4px",
    cursor: "pointer",
    fontSize: "13px",
    fontWeight: "500",
    borderBottom: "2px solid transparent"
  },
  activeTab: {
    color: "#fff",
    borderBottom: "2px solid #ffa116",
    fontWeight: "600"
  },
  leftContent: {
    flex: "1",
    overflowY: "auto",
    padding: "20px 24px"
  },
  descriptionText: {
    fontSize: "14px",
    lineHeight: "1.6",
    color: "#ccc",
    whiteSpace: "pre-line"
  },
  exampleCard: {
    backgroundColor: "#222",
    borderRadius: "8px",
    padding: "14px",
    marginBottom: "14px",
    border: "1px solid #333"
  },
  exampleHeader: {
    fontSize: "13px",
    fontWeight: "600",
    color: "#ffa116",
    marginBottom: "10px",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between"
  },
  hiddenPill: {
    backgroundColor: "#333",
    color: "#888",
    fontSize: "10px",
    padding: "2px 6px",
    borderRadius: "4px",
    fontWeight: "normal"
  },
  codeBlockWrap: {
    marginBottom: "8px"
  },
  codeLabel: {
    fontSize: "11px",
    color: "#888",
    marginBottom: "4px"
  },
  codePre: {
    margin: 0,
    backgroundColor: "#161616",
    padding: "8px 12px",
    borderRadius: "4px",
    fontSize: "13px",
    fontFamily: "monospace",
    color: "#eee"
  },
  rightPanel: {
    flex: "1",
    height: "100%",
    display: "flex",
    flexDirection: "column",
    backgroundColor: "#1e1e1e",
    overflow: "hidden"
  },
  toolbar: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "8px 16px",
    backgroundColor: "#252526",
    borderBottom: "1px solid #333",
    height: "44px",
    flexShrink: 0
  },
  langPill: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "13px"
  },
  submitBtn: {
    color: "#fff",
    border: "none",
    padding: "6px 16px",
    borderRadius: "6px",
    fontWeight: "600",
    fontSize: "13px",
    transition: "all 0.2s ease"
  },
  consoleDrawer: {
    backgroundColor: "#181818",
    display: "flex",
    flexDirection: "column",
    flexShrink: 0,
    overflow: "hidden",
    transition: "height 0.2s ease"
  },
  drawerHeader: {
    padding: "10px 18px",
    height: "44px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    cursor: "pointer",
    userSelect: "none",
    flexShrink: 0
  },
  drawerHeaderLeft: {
    display: "flex",
    alignItems: "center",
    gap: "12px"
  },
  pullToggle: {
    fontSize: "11px",
    color: "#aaa",
    backgroundColor: "rgba(255,255,255,0.08)",
    padding: "3px 8px",
    borderRadius: "10px"
  },
  statPills: {
    display: "flex",
    gap: "10px"
  },
  statPill: {
    backgroundColor: "rgba(255,255,255,0.06)",
    padding: "4px 10px",
    borderRadius: "6px",
    fontSize: "12px",
    color: "#ddd"
  },
  drawerBody: {
    padding: "14px 18px",
    backgroundColor: "#161616",
    borderTop: "1px solid #222",
    overflowY: "auto",
    flex: 1
  },
  pendingNotice: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    color: "#ffa116",
    fontSize: "13px",
    padding: "10px 0"
  },
  casesList: {
    display: "flex",
    flexDirection: "column",
    gap: "6px"
  },
  caseRow: {
    backgroundColor: "#1f1f1f",
    padding: "8px 12px",
    borderRadius: "6px",
    border: "1px solid #2a2a2a"
  }
x};
