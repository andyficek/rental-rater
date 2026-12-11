import { useMemo, useState } from "react";
import type { PropertyInputs, PropertyType } from "./types.ts";
import { lookupProperty, sampleAddresses, type LookupResult } from "./lib/lookup.ts";
import { scoreProperty } from "./engine/scoring.ts";
import { computeCashFlow } from "./engine/cashflow.ts";
import { detectRedFlags } from "./engine/redflags.ts";
import SearchBar from "./components/SearchBar.tsx";
import CountyMap from "./components/CountyMap.tsx";
import DisclosureBanner from "./components/DisclosureBanner.tsx";
import Scorecard from "./components/Scorecard.tsx";
import InputsPanel from "./components/InputsPanel.tsx";
import CashFlowPanel from "./components/CashFlowPanel.tsx";
import RedFlagsPanel from "./components/RedFlagsPanel.tsx";
import NeighborhoodPanel from "./components/NeighborhoodPanel.tsx";

export default function App() {
  const [result, setResult] = useState<LookupResult | null>(null);
  const [property, setProperty] = useState<PropertyInputs | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"rate" | "map">("rate");

  async function handleSearch(address: string, type: PropertyType) {
    setLoading(true);
    setError(null);
    try {
      const r = await lookupProperty(address, type);
      setResult(r);
      setProperty(r.property);
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  }

  /** Everything derives from the current property + neighborhood inputs. */
  const analysis = useMemo(() => {
    if (!property || !result) return null;
    const score = scoreProperty(property, result.neighborhood);
    const cash = computeCashFlow({
      price: property.price,
      downPaymentPct: 0.2,
      interestRate: 0.065,
      loanYears: 30,
      monthlyRent: property.monthlyRent,
      hoaMonthly: property.hoaMonthly,
      propertyTaxAnnual: property.propertyTaxAnnual,
      insuranceAnnual: Math.round(property.price * 0.005),
    });
    const flags = detectRedFlags(property, result.neighborhood, {
      ...cash,
      monthlyRent: property.monthlyRent,
    });
    return { score, cash, flags };
  }, [property, result]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 py-6">
          <h1 className="text-2xl font-bold text-accent">Rental Rater</h1>
          <p className="text-sm text-slate-500">
            Type an address, get a rental investment score with the reasoning shown.
          </p>
          <nav className="mt-4 flex gap-2">
            <button
              className={`rounded-lg px-4 py-1.5 text-sm font-semibold ${
                tab === "rate"
                  ? "bg-accent text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
              onClick={() => setTab("rate")}
            >
              Rate a property
            </button>
            <button
              className={`rounded-lg px-4 py-1.5 text-sm font-semibold ${
                tab === "map"
                  ? "bg-accent text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
              onClick={() => setTab("map")}
            >
              County Map
            </button>
          </nav>
        </div>
      </header>

      {tab === "map" && (
        <main className="max-w-7xl mx-auto px-4 py-4">
          <CountyMap />
        </main>
      )}

      <main className="max-w-4xl mx-auto px-4 py-6 space-y-6">
        {tab === "rate" && <SearchBar onSearch={handleSearch} loading={loading} />}
        {tab === "rate" && error && <p className="text-bad text-sm">{error}</p>}
        {tab === "rate" && !result && !loading && (
          <div className="bg-white rounded-lg border border-slate-200 p-4">
            <p className="text-sm text-slate-500">
              Try one of these sample addresses:
            </p>
            <ul className="mt-2 space-y-1">
              {sampleAddresses().map((a) => (
                <li key={a}>
                  <button
                    className="text-accent underline text-sm"
                    onClick={() => handleSearch(a, "residential")}
                  >
                    {a}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {tab === "rate" && result && property && analysis && (
          <>
            <DisclosureBanner usedSampleData={result.usedSampleData} />
            <Scorecard score={analysis.score} address={property.address} />
            <div className="grid md:grid-cols-2 gap-6">
              <InputsPanel property={property} onChange={setProperty} />
              <CashFlowPanel cash={analysis.cash} />
            </div>
            <RedFlagsPanel flags={analysis.flags} />
            <NeighborhoodPanel data={result.neighborhood} />
            <p className="text-xs text-slate-400">
              Estimates only, not investment advice. Verify every number before
              making a decision.
            </p>
          </>
        )}
      </main>
    </div>
  );
}
