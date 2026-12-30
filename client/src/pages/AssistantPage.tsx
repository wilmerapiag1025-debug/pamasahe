import { useEffect, useState, type FormEvent } from "react";
import { Bot, Send } from "lucide-react";
import { PageIntro } from "../components/PageIntro";
import { apiRequest, explanationResponseSchema, fareSearchSchema, type FareSearchResult } from "../services/api";

export function AssistantPage() {
  const [question, setQuestion] = useState("");
  const [transportTypeId, setTransportTypeId] = useState("");
  const [tripId, setTripId] = useState("");
  const [tripToken, setTripToken] = useState("");
  const [types, setTypes] = useState<FareSearchResult["transportTypes"]>([]);
  const [answer, setAnswer] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest("/api/fare-rules", fareSearchSchema)
      .then((data) => setTypes(data.transportTypes))
      .catch((requestError: unknown) => setError(requestError instanceof Error ? requestError.message : "Fare types could not be loaded."));
  }, []);

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setAnswer("");
    try {
      const payload = {
        question,
        ...(transportTypeId ? { transportTypeId } : {}),
        ...(tripId.trim() ? { tripId: tripId.trim() } : {})
      };
      const data = await apiRequest("/api/ai/fare-explanation", explanationResponseSchema, {
        method: "POST",
        body: JSON.stringify(payload)
      }, tripToken.trim() || undefined);
      setAnswer(data.explanation);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The assistant could not answer right now.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="page-container">
      <PageIntro eyebrow="AI-ASSISTED EXPLANATION" title="Ask the Fare Assistant" description="Get a plain-language explanation based on fare information fetched by PAMASAHE's server. The assistant does not set official rates." />
      <div className="assistant-layout">
        <section className="surface-card assistant-card">
          <div className="card-heading"><span className="card-icon"><Bot size={19} aria-hidden="true" /></span><div><h2>What would you like to understand?</h2><p>Do not include personal or sensitive information.</p></div></div>
          <form className="form-stack" onSubmit={(event) => void ask(event)}>
            <label>
              Your question
              <textarea required minLength={3} maxLength={1200} rows={4} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="For example: How does the included distance affect this fare rule?" />
            </label>
            <label>
              Fare context (optional)
              <select value={transportTypeId} onChange={(event) => setTransportTypeId(event.target.value)}>
                <option value="">Use available verified rules</option>
                {types.map(({ transportType }) => <option key={transportType.id} value={transportType.id}>{transportType.name}</option>)}
              </select>
            </label>
            <details className="optional-trip">
              <summary>Explain one of my saved trips</summary>
              <div className="form-stack details-fields">
                <label>Trip record ID<input value={tripId} onChange={(event) => setTripId(event.target.value)} placeholder="Trip ID" /></label>
                <label>Trip access token<input type="password" autoComplete="off" value={tripToken} onChange={(event) => setTripToken(event.target.value)} placeholder="Anonymous trip token" /></label>
              </div>
            </details>
            {error && <div className="alert alert-error" role="alert">{error}</div>}
            <button className="button button-primary" type="submit" disabled={pending}>
              {pending ? <><span className="spinner" /> Preparing explanation…</> : <>Ask assistant <Send size={15} aria-hidden="true" /></>}
            </button>
          </form>
        </section>
        <aside className="assistant-result" aria-live="polite">
          {answer ? (
            <article className="answer-card"><span className="answer-kicker"><Bot size={15} aria-hidden="true" /> FARE ASSISTANT</span><p>{answer}</p><small>Check the listed official source for authoritative fare information.</small></article>
          ) : (
            <div className="estimate-placeholder"><span className="placeholder-icon"><Bot size={23} aria-hidden="true" /></span><h2>Clear explanations, grounded in data</h2><p>If a rule or detail is unavailable, the assistant should say so instead of guessing.</p></div>
          )}
        </aside>
      </div>
      <div className="notice-card compact-notice"><span className="notice-icon"><Bot size={18} aria-hidden="true" /></span><div><strong>AI can make mistakes.</strong><p>It cannot invent a fare rate or determine that a driver overcharged.</p></div></div>
    </div>
  );
}
