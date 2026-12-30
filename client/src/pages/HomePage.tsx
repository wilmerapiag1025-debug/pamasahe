import { ArrowRight, BusFront, ShieldCheck } from "lucide-react";
import type { PageId } from "../app/App";

export function HomePage({ onNavigate }: { onNavigate: (page: PageId) => void }) {
  return (
    <div className="home-page">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow hero-eyebrow">TRANSPARENT FARE INFORMATION · IPIL</p>
          <h1>Know the fare.<br /><span>Plan your ride.</span></h1>
          <p className="hero-description">
            Find verified fare references, get a road-distance estimate, and keep a private record of what you paid.
          </p>
          <div className="hero-actions">
            <button className="button button-primary" onClick={() => onNavigate("calculator")}>
              Estimate a fare <ArrowRight size={17} aria-hidden="true" />
            </button>
            <button className="button button-quiet" onClick={() => onNavigate("search")}>Browse fare rules</button>
          </div>
          <p className="hero-note"><ShieldCheck size={16} aria-hidden="true" /> Verified sources shown where available</p>
        </div>
        <div className="hero-panel" aria-label="PAMASAHE service summary">
          <div className="panel-orbit orbit-one" />
          <div className="panel-orbit orbit-two" />
          <div className="panel-center">
            <span className="panel-icon"><BusFront size={30} aria-hidden="true" /></span>
            <strong>Clearer fares,</strong>
            <strong>better journeys.</strong>
            <span>Made for Ipil</span>
          </div>
          <div className="floating-label"><span className="status-dot" /> Verified information</div>
        </div>
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div><p className="eyebrow">GET STARTED</p><h2>What would you like to do?</h2></div>
          <p>Passenger access is anonymous. No account is needed.</p>
        </div>
        <div className="feature-grid">
          <FeatureCard number="01" title="Search fare rules" detail="Check verified rules with their source and effective date." action="Search fares" onClick={() => onNavigate("search")} />
          <FeatureCard number="02" title="Estimate a trip" detail="Use road distance and a currently applicable verified rule." action="Calculate fare" onClick={() => onNavigate("calculator")} />
          <FeatureCard number="03" title="Understand a fare" detail="Ask the assistant to explain known fare information." action="Ask a question" onClick={() => onNavigate("assistant")} />
        </div>
      </section>

      <section className="notice-card">
        <span className="notice-icon"><ShieldCheck size={20} aria-hidden="true" /></span>
        <div>
          <strong>Estimates are not accusations.</strong>
          <p>Actual fares can vary. PAMASAHE does not automatically label a driver as overcharging when a payment differs from an estimate.</p>
        </div>
      </section>
    </div>
  );
}

function FeatureCard({ number, title, detail, action, onClick }: {
  number: string;
  title: string;
  detail: string;
  action: string;
  onClick: () => void;
}) {
  return (
    <article className="feature-card">
      <span className="feature-number">{number}</span>
      <h3>{title}</h3>
      <p>{detail}</p>
      <button className="text-button" onClick={onClick}>{action}<ArrowRight size={15} aria-hidden="true" /></button>
    </article>
  );
}
