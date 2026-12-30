import { lazy, Suspense, useEffect, useState, type FormEvent } from "react";
import { ArrowRight, Check, MapPin, RotateCw } from "lucide-react";
import { PageIntro } from "../components/PageIntro";
import {
  apiRequest,
  estimateSchema,
  fareSearchSchema,
  tripResponseSchema,
  type Estimate,
  type FareSearchResult
} from "../services/api";
import { EmptyState, FareRuleSummary, formatCurrency, formatDate } from "./FareSearchPage";

const OpenStreetMapRoute = lazy(() => import("../components/OpenStreetMapRoute").then((module) => ({
  default: module.OpenStreetMapRoute
})));

export function CalculatorPage({ accessToken, onTokenIssued }: { accessToken: string; onTokenIssued: (token: string) => void }) {
  const [types, setTypes] = useState<FareSearchResult["transportTypes"]>([]);
  const [transportTypeId, setTransportTypeId] = useState("");
  const [pickup, setPickup] = useState("");
  const [destination, setDestination] = useState("");
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [actualFare, setActualFare] = useState("");
  const [loadingTypes, setLoadingTypes] = useState(true);
  const [pending, setPending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    apiRequest("/api/fare-rules", fareSearchSchema)
      .then((data) => {
        setTypes(data.transportTypes);
        const firstType = data.transportTypes.find((item) => item.fareRules.length > 0);
        if (firstType) setTransportTypeId(firstType.transportType.id);
      })
      .catch((requestError: unknown) => setError(requestError instanceof Error ? requestError.message : "Fare options could not be loaded."))
      .finally(() => setLoadingTypes(false));
  }, []);

  async function submitEstimate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest("/api/fare-estimates", estimateSchema, {
        method: "POST",
        body: JSON.stringify({ pickup, destination, transportTypeId })
      });
      setEstimate(result);
    } catch (requestError) {
      setEstimate(null);
      setError(requestError instanceof Error ? requestError.message : "An estimate could not be calculated.");
    } finally {
      setPending(false);
    }
  }

  async function saveTrip(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!estimate) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest("/api/trips", tripResponseSchema, {
        method: "POST",
        body: JSON.stringify({
          pickup,
          destination,
          transportTypeId,
          actualFare: actualFare === "" ? null : Number(actualFare),
          tripDate: new Date().toISOString()
        })
      }, accessToken || undefined);
      if (result.accessToken) {
        onTokenIssued(result.accessToken);
        setNotice("Trip saved. Copy your new access token now; the API will show it only once.");
      } else {
        setNotice("Trip saved to your existing anonymous session. Its token was not returned again.");
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The trip could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  const selectedType = types.find((item) => item.transportType.id === transportTypeId);

  return (
    <div className="page-container">
      <PageIntro eyebrow="ROAD-DISTANCE ESTIMATE" title="Estimate a fare" description="Add locations in Ipil and choose an active transportation type. The API calculates distance and applies a verified rule." />
      <div className="content-grid">
        <section className="surface-card">
          <div className="card-heading"><span className="card-icon"><MapPin size={18} aria-hidden="true" /></span><div><h2>Your route</h2><p>Pickup and destination are used for routing only.</p></div></div>
          {loadingTypes ? <div className="loading-state" role="status">Loading transportation options…</div> : (
            <form className="form-stack" onSubmit={(event) => void submitEstimate(event)}>
              <label>
                Pickup location
                <input required minLength={2} maxLength={160} value={pickup} onChange={(event) => setPickup(event.target.value)} placeholder="e.g. Barangay or landmark, Ipil" />
              </label>
              <label>
                Destination
                <input required minLength={2} maxLength={160} value={destination} onChange={(event) => setDestination(event.target.value)} placeholder="e.g. Destination or landmark, Ipil" />
              </label>
              <label>
                Transportation type
                <select required value={transportTypeId} onChange={(event) => setTransportTypeId(event.target.value)}>
                  <option value="">Choose a type</option>
                  {types.map(({ transportType, fareRules }) => (
                    <option key={transportType.id} value={transportType.id} disabled={!fareRules.length}>
                      {transportType.name}{fareRules.length ? "" : " — no verified rate"}
                    </option>
                  ))}
                </select>
              </label>
              <p className="privacy-note">Locations are sent to OpenRouteService for routing. The route map loads tiles from OpenStreetMap.</p>
              {error && <div className="alert alert-error" role="alert">{error}</div>}
              <button className="button button-primary full-width" type="submit" disabled={pending || !transportTypeId}>
                {pending ? <><span className="spinner" /> Calculating…</> : <>Calculate estimate <ArrowRight size={16} aria-hidden="true" /></>}
              </button>
            </form>
          )}
        </section>

        <section className="estimate-column" aria-live="polite">
          {!estimate && !error && <div className="estimate-placeholder"><span className="placeholder-icon"><MapPin size={23} aria-hidden="true" /></span><h2>Your estimate will appear here</h2><p>Enter a route to see road distance, the applied verified rule, and the estimated fare.</p></div>}
          {!estimate && error && <EmptyState title="No estimate available" detail="Check the location and fare rule, then try again." />}
          {estimate && (
            <article className="estimate-card">
              <div className="estimate-label"><span className="status-dot" /> ESTIMATE · NOT AN OFFICIAL QUOTE</div>
              <p className="estimate-amount">{formatCurrency(estimate.estimatedFare)}</p>
              <p className="estimate-type">{estimate.transportType.name} · {estimate.roadDistanceKm.toFixed(2)} km by road</p>
              <div className="route-summary"><span>{estimate.pickup}</span><ArrowRight size={15} aria-hidden="true" /><span>{estimate.destination}</span></div>
              <Suspense fallback={<div className="route-map map-loading" role="status">Loading route map…</div>}>
                <OpenStreetMapRoute coordinates={estimate.routeCoordinates} />
              </Suspense>
              <div className="estimate-rule"><div><strong>{estimate.fareRule.rule_name}</strong><span>Effective {formatDate(estimate.fareRule.effective_date)}</span></div><FareRuleSummary rule={estimate.fareRule} /></div>
              <p className="estimate-disclaimer">Actual payments may vary. A difference from this estimate does not by itself establish that a driver overcharged.</p>
              <form className="save-trip-form" onSubmit={(event) => void saveTrip(event)}>
                <label>
                  Actual fare paid (optional)
                  <input inputMode="decimal" type="number" min="0" step="0.01" value={actualFare} onChange={(event) => setActualFare(event.target.value)} placeholder="Record what you paid" />
                </label>
                <button className="button button-outline full-width" type="submit" disabled={saving}>
                  {saving ? <><span className="spinner" /> Saving…</> : <>Save anonymous trip <ArrowRight size={16} aria-hidden="true" /></>}
                </button>
              </form>
              {notice && <div className="alert alert-success" role="status"><Check size={17} aria-hidden="true" /> {notice}</div>}
            </article>
          )}
        </section>
      </div>
      {accessToken && <TokenNotice token={accessToken} />}
      {selectedType && !selectedType.fareRules.length && <div className="alert alert-info"><RotateCw size={16} aria-hidden="true" /> No verified rule is available for this type yet.</div>}
    </div>
  );
}

function TokenNotice({ token }: { token: string }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  async function copyToken() {
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
      setCopyError("");
    } catch {
      setCopied(false);
      setCopyError("Clipboard access is unavailable. Select and copy the token manually.");
    }
  }
  return (
    <div className="token-notice">
      <strong>Your anonymous trip access token</strong>
      <p>Keep this secret. Anyone with it can retrieve these trip records.</p>
      <code>{token}</code>
      <button className="button button-primary" type="button" onClick={() => void copyToken()}>{copied ? "Copied" : "Copy access token"}</button>
      {copyError && <p className="copy-error" role="alert">{copyError}</p>}
    </div>
  );
}
