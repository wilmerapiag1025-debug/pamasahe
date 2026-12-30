import { useState } from "react";
import { BusFront, Calculator, CircleHelp, ClipboardList, Home, Search, ShieldCheck } from "lucide-react";
import { HomePage } from "../pages/HomePage";
import { FareSearchPage } from "../pages/FareSearchPage";
import { CalculatorPage } from "../pages/CalculatorPage";
import { TripRecordsPage } from "../pages/TripRecordsPage";
import { AssistantPage } from "../pages/AssistantPage";
import { AdminPage } from "../pages/AdminPage";

const navigation = [
  { id: "home", label: "Home", icon: Home },
  { id: "search", label: "Fare search", icon: Search },
  { id: "calculator", label: "Fare calculator", icon: Calculator },
  { id: "trips", label: "Trip records", icon: ClipboardList },
  { id: "assistant", label: "Fare assistant", icon: CircleHelp },
  { id: "admin", label: "Admin", icon: ShieldCheck }
] as const;

export type PageId = typeof navigation[number]["id"];

export function App() {
  const [page, setPage] = useState<PageId>("home");
  const [anonymousAccessToken, setAnonymousAccessToken] = useState("");

  function navigate(nextPage: PageId) {
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="brand" href="#home" onClick={(event) => { event.preventDefault(); navigate("home"); }}>
          <span className="brand-mark"><BusFront size={21} aria-hidden="true" /></span>
          <span>
            <strong>PAMASAHE</strong>
            <small>Ipil fare information</small>
          </span>
        </a>
        <nav className="main-nav" aria-label="Main navigation">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button
              className={`nav-link ${page === id ? "active" : ""}`}
              key={id}
              onClick={() => navigate(id)}
              aria-current={page === id ? "page" : undefined}
            >
              <Icon size={16} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </header>

      <main id="main-content">
        {page === "home" && <HomePage onNavigate={navigate} />}
        {page === "search" && <FareSearchPage />}
        {page === "calculator" && <CalculatorPage accessToken={anonymousAccessToken} onTokenIssued={setAnonymousAccessToken} />}
        {page === "trips" && <TripRecordsPage accessToken={anonymousAccessToken} />}
        {page === "assistant" && <AssistantPage />}
        {page === "admin" && <AdminPage />}
      </main>

      <footer className="site-footer">
        <p>Fare information for Ipil, Zamboanga Sibugay</p>
        <p>Estimates are for guidance only. A difference from an actual payment does not prove overcharging.</p>
      </footer>
    </div>
  );
}
