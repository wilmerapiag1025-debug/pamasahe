import { useEffect, useState, type FormEvent } from "react";
import { ClipboardCheck, LockKeyhole } from "lucide-react";
import { PageIntro } from "../components/PageIntro";
import { apiRequest, tripsSchema, updateTripActualFare, type Trip } from "../services/api";
import { EmptyState, formatCurrency } from "./FareSearchPage";

export function TripRecordsPage({ accessToken }: { accessToken?: string }) {
  const [token, setToken] = useState(accessToken ?? "");
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (accessToken) setToken(accessToken);
  }, [accessToken]);

  async function retrieveTrips(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setTrips(null);
    try {
      const data = await apiRequest("/api/trips", tripsSchema, { method: "GET" }, token.trim());
      setTrips(data.trips);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Trip records could not be retrieved.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="page-container">
      <PageIntro eyebrow="PRIVATE ANONYMOUS RECORDS" title="Your trip records" description="Enter the access token you received when saving a trip. PAMASAHE does not require a passenger account." />
      <div className="content-grid records-grid">
        <section className="surface-card">
          <div className="card-heading"><span className="card-icon"><LockKeyhole size={18} aria-hidden="true" /></span><div><h2>Retrieve your trips</h2><p>Your token is sent securely to the API and is not saved by this page.</p></div></div>
          <form className="form-stack" onSubmit={(event) => void retrieveTrips(event)}>
            <label>
              Anonymous access token
              <input required type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} placeholder="Paste your trip access token" />
            </label>
            {error && <div className="alert alert-error" role="alert">{error}</div>}
            <button className="button button-primary full-width" type="submit" disabled={pending}>
              {pending ? <><span className="spinner" /> Retrieving…</> : "View my trips"}
            </button>
          </form>
          <p className="privacy-note">Keep the token private. Anyone who has it can access the records associated with it.</p>
        </section>

        <section className="records-results" aria-live="polite">
          {trips === null && !error && <div className="estimate-placeholder"><span className="placeholder-icon"><ClipboardCheck size={23} aria-hidden="true" /></span><h2>Your saved records</h2><p>After token verification, only matching trip records are returned.</p></div>}
          {trips && !trips.length && <EmptyState title="No trips found for this token" detail="Check the token and try again. A new token does not reveal other passengers' records." />}
          {trips && trips.length > 0 && (
            <div className="stack-md">
              <div className="result-group-heading"><div><p className="eyebrow">PRIVATE RECORDS</p><h2>{trips.length} trip{trips.length === 1 ? "" : "s"}</h2></div></div>
              {trips.map((trip) => <TripCard key={trip.id} trip={trip} accessToken={token.trim()} onUpdated={(updated) => {
                setTrips((current) => current?.map((item) => item.id === updated.id ? updated : item) ?? null);
              }} />)}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function TripCard({
  trip,
  accessToken,
  onUpdated
}: {
  trip: Trip;
  accessToken: string;
  onUpdated: (trip: Trip) => void;
}) {
  const [actualFare, setActualFare] = useState(trip.actual_fare?.toFixed(2) ?? "");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setActualFare(trip.actual_fare?.toFixed(2) ?? "");
  }, [trip.actual_fare]);

  async function saveActualFare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setNotice("");
    setError("");
    try {
      const result = await updateTripActualFare(trip.id, Number(actualFare), accessToken);
      onUpdated(result.trip);
      const difference = formatCurrency(Math.abs(result.difference));
      setNotice(result.comparison === "equal"
        ? "The actual fare matches the estimated fare."
        : `The actual fare is ${difference} ${result.comparison === "lower" ? "lower than" : "higher than"} the estimated fare.`);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The actual fare could not be saved.");
    } finally {
      setPending(false);
    }
  }

  return (
    <article className="trip-card">
      <div className="trip-card-head"><strong>{new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" }).format(new Date(trip.trip_date))}</strong><span>Estimated {formatCurrency(trip.estimated_fare)}</span></div>
      <p className="trip-route">{trip.pickup_name}<span aria-hidden="true"> → </span>{trip.destination_name}</p>
      <div className="trip-meta"><span>{trip.road_distance_km.toFixed(2)} km road distance</span><span>{trip.actual_fare === null ? "Actual fare not recorded" : `Actual paid ${formatCurrency(trip.actual_fare)}`}</span></div>
      <form className="trip-actual-form" onSubmit={(event) => void saveActualFare(event)}>
        <label>
          Actual fare paid
          <input required inputMode="decimal" type="number" min="0" max="9999999999.99" step="0.01" value={actualFare} onChange={(event) => setActualFare(event.target.value)} placeholder="Enter the fare paid" />
        </label>
        <button className="button button-outline" type="submit" disabled={pending || !accessToken}>
          {pending ? "Saving…" : trip.actual_fare === null ? "Save actual fare" : "Correct actual fare"}
        </button>
      </form>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {notice && <div className="alert alert-info" role="status">{notice}</div>}
      <p className="trip-note">An estimate/payment difference is not a determination of overcharging.</p>
    </article>
  );
}
