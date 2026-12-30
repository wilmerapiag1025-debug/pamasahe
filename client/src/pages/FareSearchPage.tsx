import { useEffect, useState } from "react";
import { ExternalLink, RotateCw, ShieldCheck } from "lucide-react";
import { apiRequest, fareSearchSchema, type FareSearchResult } from "../services/api";
import { PageIntro } from "../components/PageIntro";

export function FareSearchPage() {
  const [results, setResults] = useState<FareSearchResult["transportTypes"]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadRules() {
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest("/api/fare-rules", fareSearchSchema);
      setResults(data.transportTypes);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Fare information could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadRules(); }, []);

  return (
    <div className="page-container">
      <PageIntro eyebrow="PUBLIC FARE INFORMATION" title="Search fare rules" description="Browse only verified rules that are currently effective. Every listed rule includes its source." />
      {error && <div className="alert alert-error" role="alert">{error}<button className="inline-action" onClick={() => void loadRules()}>Try again</button></div>}
      {loading ? <div className="loading-state" role="status">Loading verified fare information…</div> : (
        <div className="stack-lg">
          {!results.length && !error && <EmptyState title="No transportation types found" detail="Verified fare information is not available yet." />}
          {results.map(({ transportType, fareRules }) => (
            <section className="result-group" key={transportType.id}>
              <div className="result-group-heading">
                <div><p className="eyebrow">TRANSPORTATION</p><h2>{transportType.name}</h2></div>
                <span className="type-pill"><ShieldCheck size={14} aria-hidden="true" /> Active type</span>
              </div>
              {!fareRules.length ? (
                <div className="empty-inline"><strong>No verified fare rule is currently available.</strong><span>Unverified information is not shown as an official rate.</span></div>
              ) : (
                <div className="rule-list">
                  {fareRules.map((rule) => (
                    <article className="rule-card" key={rule.id}>
                      <div className="rule-card-top">
                        <div>
                          <span className="verified-tag"><ShieldCheck size={14} aria-hidden="true" /> Verified</span>
                          <h3>{rule.rule_name}</h3>
                        </div>
                        <div className="rule-effective"><span>Effective</span><strong>{formatDate(rule.effective_date)}</strong></div>
                      </div>
                      <FareRuleSummary rule={rule} />
                      <div className="source-row">
                        <span>Source: {rule.source_name}</span>
                        <a href={rule.source_url} target="_blank" rel="noreferrer">View reference <ExternalLink size={13} aria-hidden="true" /></a>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
      {!loading && <button className="button button-outline refresh-button" onClick={() => void loadRules()}><RotateCw size={15} aria-hidden="true" /> Refresh</button>}
    </div>
  );
}

export function FareRuleSummary({ rule }: { rule: FareSearchResult["transportTypes"][number]["fareRules"][number] }) {
  if (rule.distance_tiers) {
    return <p className="formula-copy">Fare varies by road-distance tier. Ask the Fare Calculator for an estimate.</p>;
  }
  return (
    <div className="formula-line">
      <span>Base fare <strong>{formatCurrency(rule.base_fare ?? 0)}</strong></span>
      <span>Includes <strong>{rule.included_distance_km ?? 0} km</strong></span>
      <span>Then <strong>{formatCurrency(rule.additional_rate_per_km ?? 0)} / km</strong></span>
    </div>
  );
}

export function EmptyState({ title, detail }: { title: string; detail: string }) {
  return <div className="empty-state"><strong>{title}</strong><p>{detail}</p></div>;
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(amount);
}

export function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" })
    .format(new Date(`${value.slice(0, 10)}T00:00:00+08:00`));
}
