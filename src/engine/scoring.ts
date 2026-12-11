import type {
  MetricScore,
  NeighborhoodData,
  PropertyInputs,
  RentalScore,
} from "../types.ts";
import { THRESHOLDS, WEIGHTS } from "./weights.ts";

/** Map a value from [min,max] to a 0-100 score, clamped. */
export function normalize(value: number, min: number, max: number): number {
  if (max <= min) return 0;
  const pct = ((value - min) / (max - min)) * 100;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

/** Normalize, but inverted: low values score high (used for vacancy). */
export function normalizeInverse(value: number, min: number, max: number): number {
  return 100 - normalize(value, min, max);
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function scoreYield(p: PropertyInputs, n: NeighborhoodData): MetricScore {
  const annualRent = p.monthlyRent * 12;
  const grossYield = p.price > 0 ? annualRent / p.price : 0;
  const rentToFmr = n.fmrRent > 0 ? p.monthlyRent / n.fmrRent : 1;
  const yieldScore = normalize(grossYield, THRESHOLDS.grossYield.min, THRESHOLDS.grossYield.max);
  const fmrScore = normalize(rentToFmr, THRESHOLDS.rentToFmr.min, THRESHOLDS.rentToFmr.max);
  const score = Math.round(yieldScore * 0.7 + fmrScore * 0.3);
  const explanation =
    rentToFmr < 1
      ? `A gross yield of ${round1(grossYield * 100)}% and rent ${Math.round((1 - rentToFmr) * 100)}% below the area fair market rent hold this score down.`
      : `A gross yield of ${round1(grossYield * 100)}% and rent at or above the area fair market rent push this score up.`;
  return { key: "yield", label: "Rent-to-Price Yield", score, explanation };
}

function scoreLocation(p: PropertyInputs, n: NeighborhoodData): MetricScore {
  const incomeScore = normalize(n.medianIncome, THRESHOLDS.medianIncome.min, THRESHOLDS.medianIncome.max);
  const vacancyScore = normalizeInverse(n.vacancyRate, THRESHOLDS.vacancy.min, THRESHOLDS.vacancy.max);
  const score = Math.round(incomeScore * 0.6 + vacancyScore * 0.4);
  const explanation =
    vacancyScore < incomeScore
      ? `Median household income of $${n.medianIncome.toLocaleString()} supports demand, but a ${round1(n.vacancyRate * 100)}% vacancy rate raises the risk of empty months.`
      : `Low vacancy of ${round1(n.vacancyRate * 100)}% keeps units filled, with median household income of $${n.medianIncome.toLocaleString()} behind it.`;
  return { key: "location", label: "Location & Demand", score, explanation };
}

function scorePropertyAttributes(p: PropertyInputs): MetricScore {
  const ageScore = normalize(p.yearBuilt, THRESHOLDS.yearBuilt.min, THRESHOLDS.yearBuilt.max);
  const hoaShare = p.monthlyRent > 0 ? p.hoaMonthly / p.monthlyRent : 1;
  const hoaScore = Math.round(100 - Math.min(100, (hoaShare / THRESHOLDS.hoaShareCap) * 100));
  const score = Math.round(ageScore * 0.6 + hoaScore * 0.4);
  const explanation =
    hoaShare > THRESHOLDS.hoaShareCap / 2
      ? `HOA fees of $${p.hoaMonthly.toLocaleString()} per month take a big bite out of rent, and a ${p.yearBuilt} build adds age risk.`
      : `Built in ${p.yearBuilt}, this property keeps fees lean${
          p.hoaMonthly > 0 ? ` with a modest $${p.hoaMonthly} monthly HOA` : " with no HOA"
        }.`;
  return { key: "property", label: "Property Attributes", score, explanation };
}

function scoreGrowth(n: NeighborhoodData): MetricScore {
  const score = normalize(n.populationGrowthPct, THRESHOLDS.popGrowthPct.min, THRESHOLDS.popGrowthPct.max);
  const explanation =
    n.populationGrowthPct >= 1
      ? `Population growing ${round1(n.populationGrowthPct)}% per year signals rising rental demand ahead.`
      : n.populationGrowthPct >= 0
        ? `Population roughly flat at ${round1(n.populationGrowthPct)}% growth means steady but not accelerating demand.`
        : `Population shrinking ${round1(Math.abs(n.populationGrowthPct))}% per year is a warning sign for future rent growth.`;
  return { key: "growth", label: "Market Growth", score, explanation };
}

export function gradeFor(total: number): RentalScore["grade"] {
  if (total >= 85) return "A";
  if (total >= 70) return "B";
  if (total >= 55) return "C";
  if (total >= 40) return "D";
  return "F";
}

/**
 * The core scoring model. Deterministic, weight-config driven, and fully
 * explainable: every metric returns its own score plus a one-sentence reason.
 */
export function scoreProperty(p: PropertyInputs, n: NeighborhoodData): RentalScore {
  const weights = WEIGHTS[p.propertyType];
  const metrics = [
    scoreYield(p, n),
    scoreLocation(p, n),
    scorePropertyAttributes(p),
    scoreGrowth(n),
  ];
  const total = Math.round(
    metrics.reduce((sum, m) => sum + m.score * weights[m.key], 0) / 100
  );
  return { total, grade: gradeFor(total), metrics };
}
