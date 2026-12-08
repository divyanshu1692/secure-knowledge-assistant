import { useEffect, useMemo, useState } from "react";
import { askQuestion } from "./api.js";
import "./App.css";

const TEAMS = [
  { slug: "hr", label: "HR" },
  { slug: "finance", label: "Finance" },
  { slug: "general", label: "General" },
  { slug: "engineering", label: "Engineering" }
];

const STORAGE_KEY = "ska.demo.apiKeys";

function loadStoredKeys() {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "{}");
  } catch {
    return {};
  }
}

export default function App() {
  const [team, setTeam] = useState("hr");
  const [apiKey, setApiKey] = useState("");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const stored = loadStoredKeys();
    if (stored[team]) {
      setApiKey(stored[team]);
    } else {
      setApiKey("");
    }
  }, [team]);

  const canAsk = useMemo(
    () => apiKey.trim().length > 0 && question.trim().length > 0 && !loading,
    [apiKey, question, loading]
  );

  function persistKey(value) {
    const stored = loadStoredKeys();
    stored[team] = value;
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  }

  function handleKeyChange(value) {
    setApiKey(value);
    persistKey(value);
  }

  function clearChat() {
    setMessages([]);
    setError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canAsk) {
      return;
    }

    const trimmed = question.trim();
    setError("");
    setLoading(true);
    setMessages((prev) => [...prev, { role: "user", text: trimmed }]);
    setQuestion("");

    try {
      const result = await askQuestion(apiKey.trim(), trimmed);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: result.answer ?? "",
          refused: Boolean(result.refused),
          citations: result.citations ?? []
        }
      ]);
    } catch (err) {
      setError(err.message ?? "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="layout">
      <header>
        <h1>Secure Knowledge Assistant</h1>
        <p>
          Demo UI for <code>POST /ask</code>. Your team is determined by the API key on the
          server — not by what you type in the question.
        </p>
      </header>

      <section className="panel">
        <div className="auth-row">
          <label>
            Team (label only)
            <select value={team} onChange={(e) => setTeam(e.target.value)}>
              {TEAMS.map((entry) => (
                <option key={entry.slug} value={entry.slug}>
                  {entry.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            API key
            <input
              type="password"
              autoComplete="off"
              placeholder="Paste key from .dev-api-keys.json"
              value={apiKey}
              onChange={(e) => handleKeyChange(e.target.value)}
            />
          </label>
        </div>
        <p className="hint">
          Keys are kept in session storage for this tab only. Copy the matching team key from{" "}
          <code>.dev-api-keys.json</code> after <code>npm run compose:setup</code>.
        </p>
      </section>

      <section className="panel messages">
        {messages.length === 0 ? (
          <p className="hint">
            Try: “How many days of annual leave do employees get?” with the HR key.
          </p>
        ) : (
          messages.map((message, index) => (
            <article
              key={`${message.role}-${index}`}
              className={`message ${message.role} ${message.refused ? "refused" : ""}`}
            >
              <div className="message-meta">{message.role === "user" ? "You" : "Assistant"}</div>
              <div className="message-body">{message.text}</div>
              {message.citations?.length > 0 && (
                <ul className="citations">
                  {message.citations.map((citation, citeIndex) => (
                    <li key={`${citation.sourcePath}-${citeIndex}`}>
                      {citation.documentTitle ?? "Document"} · {citation.heading ?? citation.sectionKey}
                      <br />
                      {citation.sourcePath}
                    </li>
                  ))}
                </ul>
              )}
            </article>
          ))
        )}
      </section>

      <section className="panel">
        <form onSubmit={handleSubmit}>
          <label>
            Question
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about policies, handbook, runbooks…"
            />
          </label>
          {error ? <p className="error-banner">{error}</p> : null}
          <div className="actions">
            <button type="button" className="ghost" onClick={clearChat} disabled={loading}>
              Clear
            </button>
            <button type="submit" className="primary" disabled={!canAsk}>
              {loading ? "Asking…" : "Ask"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}