import type {
  InputSources,
  NeighborhoodData,
  PropertyInputs,
  PropertyType,
} from "../types.ts";
import sampleData from "../data/sampleProperties.json";

export interface LookupResult {
  property: PropertyInputs;
  neighborhood: NeighborhoodData;
  /** true when we fell back to the bundled sample dataset. */
  usedSampleData: boolean;
}

interface SampleProperty {
  address: string;
  propertyType: PropertyType;
  price: number;
  monthlyRent: number;
  squareFeet: number;
  yearBuilt: number;
  hoaMonthly: number;
  propertyTaxAnnual: number;
  neighborhood: Omit<NeighborhoodData, "source">;
}

const SAMPLES = sampleData.properties as SampleProperty[];

function prefillSources(): InputSources {
  return {
    price: "prefilled",
    monthlyRent: "prefilled",
    squareFeet: "prefilled",
    yearBuilt: "prefilled",
    hoaMonthly: "prefilled",
    propertyTaxAnnual: "prefilled",
  };
}

function toSampleResult(s: SampleProperty): LookupResult {
  return {
    property: {
      address: s.address,
      propertyType: s.propertyType,
      price: s.price,
      monthlyRent: s.monthlyRent,
      squareFeet: s.squareFeet,
      yearBuilt: s.yearBuilt,
      hoaMonthly: s.hoaMonthly,
      propertyTaxAnnual: s.propertyTaxAnnual,
      sources: prefillSources(),
    },
    neighborhood: { ...s.neighborhood, source: "sample" },
    usedSampleData: true,
  };
}

/**
 * Live path: the serverless route returns county demographics and the HUD
 * fair market rent. Property facts start as conservative prefills (rent =
 * county FMR, tax = 1.1% of price) that the user can correct, which keeps a
 * human in the loop on every number.
 */
function buildLiveResult(
  address: string,
  propertyType: PropertyType,
  n: Omit<NeighborhoodData, "source">
): LookupResult {
  const price = Math.round(n.fmrRent * 140); // ~14x annual rent heuristic
  return {
    property: {
      address,
      propertyType,
      price,
      monthlyRent: n.fmrRent,
      squareFeet: propertyType === "residential" ? 1400 : 3500,
      yearBuilt: 1990,
      hoaMonthly: 0,
      propertyTaxAnnual: Math.round(price * 0.011),
      sources: prefillSources(),
    },
    neighborhood: { ...n, source: "census-hud" },
    usedSampleData: false,
  };
}

/**
 * Try the live lookup endpoint first. If it fails, times out, or returns
 * incomplete data, fall back to the bundled sample dataset and disclose it.
 */
export async function lookupProperty(
  address: string,
  propertyType: PropertyType
): Promise<LookupResult> {
  try {
    const res = await fetch(
      `/api/lookup?address=${encodeURIComponent(address)}`,
      { signal: AbortSignal.timeout(9000) }
    );
    if (!res.ok) throw new Error(`lookup failed: ${res.status}`);
    const n = (await res.json()) as Omit<NeighborhoodData, "source">;
    if (!n?.county || !n.medianIncome || !n.fmrRent) {
      throw new Error("incomplete data");
    }
    return buildLiveResult(address, propertyType, n);
  } catch {
    return sampleFallback(address, propertyType);
  }
}

/**
 * Fallback: exact address match first, then same state, then any property
 * of the requested type. Always disclosed as sample data.
 */
export function sampleFallback(
  address: string,
  propertyType: PropertyType
): LookupResult {
  const cleaned = address.trim().toLowerCase();
  const exact = SAMPLES.find((s) => s.address.toLowerCase() === cleaned);
  if (exact) return toSampleResult(exact);

  const stateMatch = cleaned.match(/,\s*([a-z]{2})\s*$/);
  const st = stateMatch?.[1]?.toUpperCase();
  const pool = st
    ? SAMPLES.filter((s) => s.address.endsWith(`, ${st}`))
    : SAMPLES.filter((s) => s.propertyType === propertyType);
  const finalPool = pool.length > 0 ? pool : SAMPLES;
  return toSampleResult(finalPool[Math.floor(Math.random() * finalPool.length)]);
}

/** A few sample addresses for the UI's "try one" suggestions. */
export function sampleAddresses(): string[] {
  return SAMPLES.slice(0, 6).map((s) => s.address);
}

/** Every known preset address, for the search box autocomplete. */
export function presetAddresses(): string[] {
  return SAMPLES.map((s) => s.address);
}
