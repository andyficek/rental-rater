import type { PropertyType } from "../types.ts";

/**
 * Weight configs per property type. Sums to 100.
 * Residential: yield matters most, but neighborhood quality carries a lot.
 * Commercial: cap-rate yield and location dominate, building age matters less.
 */
export const WEIGHTS: Record<PropertyType, Record<string, number>> = {
  residential: { yield: 40, location: 25, property: 20, growth: 15 },
  commercial: { yield: 45, location: 30, property: 10, growth: 15 },
};

/**
 * Thresholds used by the normalization helpers in scoring.ts.
 * Kept here so every number that shapes a score is visible in one file:
 * that is the transparency story for this app.
 */
export const THRESHOLDS = {
  /** Gross yield (annual rent / price). 3% scores low, 12%+ scores max. */
  grossYield: { min: 0.03, max: 0.12 },
  /** Rent-to-FMR ratio. 0.8 scores low, 1.2+ scores max. */
  rentToFmr: { min: 0.8, max: 1.2 },
  /** Price per sqft vs a $260 baseline metro average. */
  pricePerSqftBaseline: 260,
  /** Vacancy rate. 2% scores max, 12% scores min. */
  vacancy: { min: 0.02, max: 0.12 },
  /** Median income. $35k scores low, $110k scores max. */
  medianIncome: { min: 35000, max: 110000 },
  /** Population growth percent per year. -1% low, +3% max. */
  popGrowthPct: { min: -1, max: 3 },
  /** Year built. 1920 scores low, 2015+ scores max. */
  yearBuilt: { min: 1920, max: 2015 },
  /** HOA as share of rent. 20%+ scores 0. */
  hoaShareCap: 0.2,
} as const;
