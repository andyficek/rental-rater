import { describe, expect, it } from "vitest";
import { computeCashFlow, monthlyPI } from "../cashflow.ts";
import { detectRedFlags } from "../redflags.ts";
import type { CashFlowResult, NeighborhoodData, PropertyInputs } from "../../types.ts";

const base = {
  price: 300000, downPaymentPct: 0.2, interestRate: 0.065, loanYears: 30,
  monthlyRent: 2400, hoaMonthly: 0, propertyTaxAnnual: 3600, insuranceAnnual: 1500,
};

describe("monthlyPI", () => {
  it("matches the standard amortization formula", () => {
    // $240k loan at 6.5% for 30 years is about $1,517/mo.
    expect(monthlyPI(240000, 0.065, 30)).toBeCloseTo(1517, -1);
  });
  it("handles zero rate and zero principal", () => {
    expect(monthlyPI(240000, 0, 30)).toBeCloseTo(240000 / 360, 5);
    expect(monthlyPI(0, 0.065, 30)).toBe(0);
  });
});

describe("computeCashFlow", () => {
  it("break-even rent covers every expense including the vacancy reserve", () => {
    const r = computeCashFlow(base);
    // If rent equals break-even, cash flow should be ~0 (within rounding).
    const r2 = computeCashFlow({ ...base, monthlyRent: r.breakEvenRent });
    expect(Math.abs(r2.monthlyCashFlow)).toBeLessThanOrEqual(2);
  });
  it("returns positive cash flow for a solid deal", () => {
    const r = computeCashFlow(base);
    expect(r.monthlyCashFlow).toBeGreaterThan(0);
    expect(r.capRate).toBeGreaterThan(0);
  });
  it("flags nothing weird on clean numbers", () => {
    const r = computeCashFlow(base);
    expect(r.monthlyExpenses).toBeGreaterThan(r.monthlyPandI);
  });
});

describe("detectRedFlags", () => {
  const hood: NeighborhoodData = {
    county: "Test County", state: "TX", medianIncome: 60000,
    vacancyRate: 0.05, populationGrowthPct: 1, fmrRent: 1400, source: "census-hud",
  };
  const prop = (over: Partial<PropertyInputs>): PropertyInputs => ({
    address: "1 Test St", propertyType: "residential", price: 300000,
    monthlyRent: 2400, squareFeet: 1500, yearBuilt: 2000, hoaMonthly: 0,
    propertyTaxAnnual: 3000, ...over,
    sources: { price: "user", monthlyRent: "user", squareFeet: "user", yearBuilt: "user", hoaMonthly: "user", propertyTaxAnnual: "user" },
  });
  const cash = (over: Partial<CashFlowResult>): CashFlowResult => ({
    monthlyRent: 2400,
    monthlyPandI: 1500, monthlyTax: 300, monthlyInsurance: 125, monthlyHoa: 0,
    monthlyMaintenance: 250, monthlyVacancyReserve: 120, monthlyExpenses: 2300,
    monthlyCashFlow: 100, capRate: 5, cashOnCash: 2, breakEvenRent: 2400, ...over,
  });

  it("flags pre-1978 construction", () => {
    const flags = detectRedFlags(prop({ yearBuilt: 1965 }), hood, cash({}));
    expect(flags.map((f) => f.key)).toContain("lead-paint");
  });
  it("flags HOA that eats the rent", () => {
    const flags = detectRedFlags(prop({ hoaMonthly: 400 }), hood, cash({}));
    expect(flags.map((f) => f.key)).toContain("hoa-heavy");
  });
  it("flags rent below break-even as serious", () => {
    const flags = detectRedFlags(prop({}), hood, cash({ breakEvenRent: 2900 }));
    const f = flags.find((x) => x.key === "break-even");
    expect(f?.severity).toBe("serious");
  });
  it("discloses sample data as info", () => {
    const flags = detectRedFlags(prop({}), { ...hood, source: "sample" }, cash({}));
    expect(flags.find((x) => x.key === "sample-data")?.severity).toBe("info");
  });
});
