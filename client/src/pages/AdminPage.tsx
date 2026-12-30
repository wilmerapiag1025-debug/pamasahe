import { useState, type FormEvent } from "react";
import { Check, LogOut, Plus, ShieldCheck } from "lucide-react";
import { PageIntro } from "../components/PageIntro";
import {
  adminFareRulesSchema,
  adminTransportTypesSchema,
  apiRequest,
  createdRuleSchema,
  createdTransportSchema,
  fareRuleSchema,
  type FareRule,
  type TransportType
} from "../services/api";
import { createBrowserAuthClient } from "../services/supabase-auth";
import { formatDate } from "./FareSearchPage";

const authClient = createBrowserAuthClient();

export function AdminPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [adminToken, setAdminToken] = useState("");
  const [transportTypes, setTransportTypes] = useState<TransportType[]>([]);
  const [fareRules, setFareRules] = useState<FareRule[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);

  async function loadAdminData(token: string) {
    const [typesData, rulesData] = await Promise.all([
      apiRequest("/api/admin/transport-types", adminTransportTypesSchema, {}, token),
      apiRequest("/api/admin/fare-rules", adminFareRulesSchema, {}, token)
    ]);
    setTransportTypes(typesData.transportTypes);
    setFareRules(rulesData.fareRules);
  }

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setNotice("");
    try {
      if (!authClient) throw new Error("Administrator sign-in is not configured in this client.");
      const { data, error: signInError } = await authClient.auth.signInWithPassword({ email, password });
      if (signInError) throw new Error("Sign-in failed. Check your administrator credentials.");
      if (!data.session?.access_token) throw new Error("Supabase Auth did not return an administrator session.");
      await loadAdminData(data.session.access_token);
      setAdminToken(data.session.access_token);
      setPassword("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Administrator sign-in failed.");
    } finally {
      setPending(false);
    }
  }

  async function signOut() {
    if (authClient) {
      const { error: signOutError } = await authClient.auth.signOut();
      if (signOutError) {
        setError("Sign-out failed. Close this tab to discard the in-memory session.");
        return;
      }
    }
    setAdminToken("");
    setFareRules([]);
    setTransportTypes([]);
    setNotice("");
  }

  async function refresh() {
    setError("");
    try {
      await loadAdminData(adminToken);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Administrator data could not be refreshed.");
    }
  }

  return (
    <div className="page-container">
      <PageIntro eyebrow="PROTECTED ADMINISTRATION" title="Fare management" description="Only pre-provisioned administrators can add, verify, retire, or revise official fare information." />
      {!adminToken ? (
        <section className="surface-card admin-login-card">
          <div className="card-heading"><span className="card-icon"><ShieldCheck size={18} aria-hidden="true" /></span><div><h2>Administrator sign-in</h2><p>No public registration is available.</p></div></div>
          <form className="form-stack" onSubmit={(event) => void signIn(event)}>
            <label>Email<input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
            <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
            {error && <div className="alert alert-error" role="alert">{error}</div>}
            <button className="button button-primary full-width" type="submit" disabled={pending}>
              {pending ? <><span className="spinner" /> Verifying…</> : "Sign in"}
            </button>
          </form>
          <p className="privacy-note">The API verifies the signed identity and server-controlled administrator role. A browser-supplied role is never accepted.</p>
        </section>
      ) : (
        <div className="admin-dashboard">
          <div className="admin-toolbar"><div><span className="verified-tag"><ShieldCheck size={14} aria-hidden="true" /> Authenticated administrator</span></div><button className="button button-outline" onClick={() => void signOut()}><LogOut size={15} aria-hidden="true" /> Sign out</button></div>
          {error && <div className="alert alert-error" role="alert">{error}<button className="inline-action" onClick={() => void refresh()}>Refresh</button></div>}
          {notice && <div className="alert alert-success" role="status"><Check size={16} aria-hidden="true" /> {notice}</div>}
          <div className="admin-grid">
            <CreateTransportTypeForm token={adminToken} onCreated={(created) => {
              setTransportTypes((current) => [...current, created].sort((a, b) => a.name.localeCompare(b.name)));
              setNotice("Transportation type created.");
            }} onError={setError} />
            <CreateFareRuleForm token={adminToken} types={transportTypes.filter((type) => type.is_active !== false)} onCreated={(created) => {
              setFareRules((current) => [created, ...current]);
              setNotice("Fare rule created as a draft. Verify it only after confirming its official source and effective date.");
            }} onError={setError} />
          </div>
          <section className="admin-rules">
            <div className="section-heading"><div><p className="eyebrow">TRANSPORTATION</p><h2>Transportation types</h2></div></div>
            <div className="admin-type-list">
              {transportTypes.map((type) => <AdminTransportTypeCard key={type.id} type={type} token={adminToken} onUpdated={(updated) => {
                setTransportTypes((current) => current.map((item) => item.id === updated.id ? updated : item).sort((a, b) => a.name.localeCompare(b.name)));
                setNotice("Transportation type updated.");
              }} onError={setError} />)}
            </div>
          </section>
          <section className="admin-rules">
            <div className="section-heading"><div><p className="eyebrow">ALL RULES</p><h2>Fare rule history</h2></div><button className="button button-outline" onClick={() => void refresh()}>Refresh list</button></div>
            {!fareRules.length ? <div className="empty-state"><strong>No fare rules yet</strong><p>Add a sourced draft rule above.</p></div> : fareRules.map((rule) => (
              <AdminRuleCard key={rule.id} rule={rule} token={adminToken} types={transportTypes} onUpdated={(updated, message) => {
                setFareRules((current) => [updated, ...current.filter((item) => item.id !== updated.id)]);
                setNotice(message);
                void refresh();
              }} onError={setError} />
            ))}
          </section>
        </div>
      )}
    </div>
  );
}

function CreateTransportTypeForm({ token, onCreated, onError }: {
  token: string;
  onCreated: (type: TransportType) => void;
  onError: (message: string) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    onError("");
    try {
      const created = await apiRequest("/api/transport-types", createdTransportSchema, {
        method: "POST",
        body: JSON.stringify({ name, description: description || null })
      }, token);
      onCreated(created);
      setName("");
      setDescription("");
    } catch (requestError) {
      onError(requestError instanceof Error ? requestError.message : "Transportation type could not be created.");
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="surface-card">
      <div className="card-heading"><span className="card-icon"><Plus size={18} aria-hidden="true" /></span><div><h2>Transportation type</h2><p>Add a type for fare-rule management.</p></div></div>
      <form className="form-stack" onSubmit={(event) => void submit(event)}>
        <label>Name<input required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label>Description (optional)<textarea maxLength={500} rows={2} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
        <button className="button button-outline full-width" type="submit" disabled={pending}>{pending ? "Creating…" : "Add transportation type"}</button>
      </form>
    </section>
  );
}

function AdminTransportTypeCard({ type, token, onUpdated, onError }: {
  type: TransportType;
  token: string;
  onUpdated: (type: TransportType) => void;
  onError: (message: string) => void;
}) {
  const [name, setName] = useState(type.name);
  const [pending, setPending] = useState(false);
  async function update(values: { name?: string; isActive?: boolean }) {
    setPending(true);
    onError("");
    try {
      const updated = await apiRequest(`/api/transport-types/${type.id}`, createdTransportSchema, {
        method: "PATCH",
        body: JSON.stringify(values)
      }, token);
      onUpdated(updated);
    } catch (requestError) {
      onError(requestError instanceof Error ? requestError.message : "Transportation type could not be updated.");
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="admin-type-card">
      <label>{type.is_active ? "Active" : "Inactive"} transportation type<input value={name} onChange={(event) => setName(event.target.value)} maxLength={100} /></label>
      <div className="admin-rule-actions">
        <button className="button button-outline button-small" disabled={pending || !name.trim() || name.trim() === type.name} onClick={() => void update({ name: name.trim() })}>Save name</button>
        <button className="button button-outline button-small" disabled={pending} onClick={() => void update({ isActive: !type.is_active })}>{type.is_active ? "Deactivate" : "Reactivate"}</button>
      </div>
    </div>
  );
}

function CreateFareRuleForm({ token, types, onCreated, onError }: {
  token: string;
  types: TransportType[];
  onCreated: (rule: FareRule) => void;
  onError: (message: string) => void;
}) {
  const [typeId, setTypeId] = useState("");
  const [ruleName, setRuleName] = useState("");
  const [baseFare, setBaseFare] = useState("");
  const [includedKm, setIncludedKm] = useState("");
  const [ratePerKm, setRatePerKm] = useState("");
  const [formulaMode, setFormulaMode] = useState<"base" | "tiers">("base");
  const [tiersText, setTiersText] = useState('[{"upToKm": 3, "fare": 20}, {"upToKm": null, "fare": 35}]');
  const [sourceName, setSourceName] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    onError("");
    try {
      const tiers = formulaMode === "tiers" ? JSON.parse(tiersText) as unknown : null;
      const created = await apiRequest("/api/fare-rules", createdRuleSchema, {
        method: "POST",
        body: JSON.stringify({
          transportTypeId: typeId,
          ruleName,
          baseFare: formulaMode === "base" ? Number(baseFare) : null,
          includedDistanceKm: formulaMode === "base" ? Number(includedKm) : null,
          additionalRatePerKm: formulaMode === "base" ? Number(ratePerKm) : null,
          distanceTiers: tiers,
          sourceName,
          sourceUrl,
          effectiveDate
        })
      }, token);
      onCreated(created);
      setRuleName("");
    } catch (requestError) {
      onError(requestError instanceof Error ? requestError.message : "Fare rule could not be created.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="surface-card">
      <div className="card-heading"><span className="card-icon"><Plus size={18} aria-hidden="true" /></span><div><h2>New fare rule</h2><p>New rules are saved as unverified drafts.</p></div></div>
      <form className="form-stack" onSubmit={(event) => void submit(event)}>
        <label>Transportation type<select required value={typeId} onChange={(event) => setTypeId(event.target.value)}><option value="">Choose a type</option>{types.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</select></label>
        <label>Rule name<input required maxLength={120} value={ruleName} onChange={(event) => setRuleName(event.target.value)} /></label>
        <label>Fare formula<select value={formulaMode} onChange={(event) => setFormulaMode(event.target.value as "base" | "tiers")}><option value="base">Base fare + additional distance</option><option value="tiers">Distance tiers (fixed fare by distance)</option></select></label>
        {formulaMode === "base" ? <div className="field-grid three-fields">
          <label>Base fare<input required type="number" min="0" step="0.01" value={baseFare} onChange={(event) => setBaseFare(event.target.value)} /></label>
          <label>Included km<input required type="number" min="0" step="0.01" value={includedKm} onChange={(event) => setIncludedKm(event.target.value)} /></label>
          <label>Rate per km<input required type="number" min="0" step="0.0001" value={ratePerKm} onChange={(event) => setRatePerKm(event.target.value)} /></label>
        </div> : <label>Distance tiers JSON<textarea required rows={4} value={tiersText} onChange={(event) => setTiersText(event.target.value)} /><small>Use ascending `upToKm` limits, `fare` amounts, and a final open-ended tier with `upToKm: null`.</small></label>}
        <label>Official source name<input required maxLength={160} value={sourceName} onChange={(event) => setSourceName(event.target.value)} /></label>
        <label>Official source URL<input required type="url" value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} /></label>
        <label>Effective date<input required type="date" value={effectiveDate} onChange={(event) => setEffectiveDate(event.target.value)} /></label>
        <button className="button button-outline full-width" type="submit" disabled={pending || !types.length}>{pending ? "Saving draft…" : "Create fare-rule draft"}</button>
      </form>
    </section>
  );
}

function AdminRuleCard({ rule, token, types, onUpdated, onError }: {
  rule: FareRule;
  token: string;
  types: TransportType[];
  onUpdated: (rule: FareRule, message: string) => void;
  onError: (message: string) => void;
}) {
  const [pending, setPending] = useState(false);
  const [editing, setEditing] = useState(false);
  const [effectiveDate, setEffectiveDate] = useState(rule.status === "verified" ? "" : rule.effective_date);
  const [ruleName, setRuleName] = useState(rule.rule_name);
  const [baseFare, setBaseFare] = useState(rule.base_fare?.toString() ?? "");
  const [includedKm, setIncludedKm] = useState(rule.included_distance_km?.toString() ?? "");
  const [ratePerKm, setRatePerKm] = useState(rule.additional_rate_per_km?.toString() ?? "");
  const [formulaMode, setFormulaMode] = useState<"base" | "tiers">(rule.distance_tiers ? "tiers" : "base");
  const [tiersText, setTiersText] = useState(JSON.stringify(rule.distance_tiers ?? [{ upToKm: null, fare: 0 }], null, 2));
  const [sourceName, setSourceName] = useState(rule.source_name);
  const [sourceUrl, setSourceUrl] = useState(rule.source_url);
  const typeName = types.find((type) => type.id === rule.transport_type_id)?.name ?? "Transportation";

  async function updateStatus(status: "draft" | "verified" | "rejected" | "retired") {
    setPending(true);
    onError("");
    try {
      const updated = await apiRequest(`/api/fare-rules/${rule.id}`, fareRuleSchema, {
        method: "PATCH",
        body: JSON.stringify({ status })
      }, token);
      onUpdated(updated, status === "verified" ? "Fare rule verified and published." : `Fare rule marked ${status}.`);
    } catch (requestError) {
      onError(requestError instanceof Error ? requestError.message : "Fare rule status could not be changed.");
    } finally {
      setPending(false);
    }
  }

  async function revise(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    onError("");
    try {
      const tiers = formulaMode === "tiers" ? JSON.parse(tiersText) as unknown : null;
      const revised = await apiRequest(`/api/fare-rules/${rule.id}`, fareRuleSchema, {
        method: "PATCH",
        body: JSON.stringify({
          ruleName,
          baseFare: formulaMode === "base" ? Number(baseFare) : null,
          includedDistanceKm: formulaMode === "base" ? Number(includedKm) : null,
          additionalRatePerKm: formulaMode === "base" ? Number(ratePerKm) : null,
          distanceTiers: tiers,
          sourceName,
          sourceUrl,
          effectiveDate
        })
      }, token);
      onUpdated(
        revised,
        rule.status === "verified"
          ? "Revision created as a draft. The previous rule remains in history through its final effective date."
          : "Draft fare rule updated. It remains unpublished until an administrator verifies it."
      );
      setEditing(false);
    } catch (requestError) {
      onError(requestError instanceof Error ? requestError.message : "Fare-rule revision could not be created.");
    } finally {
      setPending(false);
    }
  }

  return (
    <article className="admin-rule-card">
      <div className="admin-rule-main">
        <div><span className={`status-tag status-${rule.status}`}>{rule.status}</span><h3>{rule.rule_name}</h3><p>{typeName} · Effective {formatDate(rule.effective_date)}{rule.expiration_date ? ` – ${formatDate(rule.expiration_date)}` : ""}</p><small>Source: {rule.source_name}</small></div>
        <div className="admin-rule-actions">
          {rule.status === "draft" && <button className="button button-outline button-small" onClick={() => setEditing((current) => !current)}>{editing ? "Cancel edit" : "Edit draft"}</button>}
          {rule.status === "draft" && <button className="button button-primary button-small" disabled={pending} onClick={() => void updateStatus("verified")}><Check size={14} aria-hidden="true" /> Verify</button>}
          {rule.status === "draft" && <button className="button button-outline button-small" disabled={pending} onClick={() => void updateStatus("rejected")}>Reject</button>}
          {rule.status === "rejected" && <button className="button button-outline button-small" disabled={pending} onClick={() => void updateStatus("draft")}>Reopen draft</button>}
          {rule.status === "verified" && <>
            <button className="button button-outline button-small" onClick={() => setEditing((current) => !current)}>{editing ? "Cancel revision" : "Revise"}</button>
            <button className="button button-outline button-small" disabled={pending} onClick={() => void updateStatus("retired")}>Retire</button>
          </>}
        </div>
      </div>
      {editing && <form className="form-stack revision-form" onSubmit={(event) => void revise(event)}>
        <p className="privacy-note">{rule.status === "verified"
          ? "A verified rule is never overwritten. This creates a draft revision and closes the old rule on the day before the new effective date."
          : "Draft details can be edited. The rule remains unpublished until an administrator verifies it."}</p>
        <label>Revised rule name<input required maxLength={120} value={ruleName} onChange={(event) => setRuleName(event.target.value)} /></label>
        <label>Fare formula<select value={formulaMode} onChange={(event) => setFormulaMode(event.target.value as "base" | "tiers")}><option value="base">Base fare + additional distance</option><option value="tiers">Distance tiers (fixed fare by distance)</option></select></label>
        {formulaMode === "base" && <div className="field-grid three-fields">
          <label>Base fare<input required type="number" min="0" step="0.01" value={baseFare} onChange={(event) => setBaseFare(event.target.value)} /></label>
          <label>Included km<input required type="number" min="0" step="0.01" value={includedKm} onChange={(event) => setIncludedKm(event.target.value)} /></label>
          <label>Rate per km<input required type="number" min="0" step="0.0001" value={ratePerKm} onChange={(event) => setRatePerKm(event.target.value)} /></label>
        </div>
        }
        {formulaMode === "tiers" && <label>Distance tiers JSON<textarea required rows={4} value={tiersText} onChange={(event) => setTiersText(event.target.value)} /><small>Use ascending `upToKm` limits, `fare` amounts, and a final open-ended tier with `upToKm: null`.</small></label>}
        <label>Source name<input required maxLength={160} value={sourceName} onChange={(event) => setSourceName(event.target.value)} /></label>
        <label>Source URL<input required type="url" value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} /></label>
        <label>New effective date<input required type="date" value={effectiveDate} onChange={(event) => setEffectiveDate(event.target.value)} /></label>
        <button className="button button-outline" type="submit" disabled={pending}>{pending ? "Saving…" : rule.status === "verified" ? "Create draft revision" : "Save draft changes"}</button>
      </form>}
    </article>
  );
}
