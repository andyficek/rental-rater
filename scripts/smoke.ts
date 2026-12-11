/**
 * Runnable smoke test: `node scripts/smoke.ts` (Node 22+ runs TS natively).
 * No npm install needed, which makes it handy for a quick sanity check.
 */
import { scoreProperty, gradeFor } from "../src/engine/scoring.ts";
import { computeCashFlow } from "../src/engine/cashflow.ts";
import { detectRedFlags } from "../src/engine/redflags.ts";
import { readFileSync } from "node:fs";

const data = JSON.parse(
  readFileSync(new URL("../src/data/sampleProperties.json", import.meta.url), "utf8")
) as { properties: any[] };

let failures = 0;
for (const p of data.properties) {
  const score = scoreProperty(
    {
      address: p.address, propertyType: p.propertyType, price: p.price,
      monthlyRent: p.monthlyRent, squareFeet: p.squareFeet, yearBuilt: p.yearBuilt,
      hoaMonthly: p.hoaMonthly, propertyTaxAnnual: p.propertyTaxAnnual,
      sources: { price: "prefilled", monthlyRent: "prefilled", squareFeet: "prefilled", yearBuilt: "prefilled", hoaMonthly: "prefilled", propertyTaxAnnual: "prefilled" },
    },
    { ...p.neighborhood, source: "sample" }
  );
  const cash = computeCashFlow({
    price: p.price, downPaymentPct: 0.2, interestRate: 0.065, loanYears: 30,
    monthlyRent: p.monthlyRent, hoaMonthly: p.hoaMonthly,
    propertyTaxAnnual: p.propertyTaxAnnual, insuranceAnnual: Math.round(p.price * 0.005),
  });
  const flags = detectRedFlags(
    { address: p.address, propertyType: p.propertyType, price: p.price,
      monthlyRent: p.monthlyRent, squareFeet: p.squareFeet, yearBuilt: p.yearBuilt,
      hoaMonthly: p.hoaMonthly, propertyTaxAnnual: p.propertyTaxAnnual,
      sources: { price: "prefilled", monthlyRent: "prefilled", squareFeet: "prefilled", yearBuilt: "prefilled", hoaMonthly: "prefilled", propertyTaxAnnual: "prefilled" } },
    { ...p.neighborhood, source: "sample" },
    { ...cash, monthlyRent: p.monthlyRent }
  );
  const ok =
    score.total >= 0 && score.total <= 100 &&
    score.metrics.length === 4 &&
    cash.breakEvenRent > 0 &&
    Number.isFinite(cash.capRate);

  // break-even sanity: at break-even rent, cash flow ~ 0
  const atBE = computeCashFlow({
    price: p.price, downPaymentPct: 0.2, interestRate: 0.065, loanYears: 30,
    monthlyRent: cash.breakEvenRent, hoaMonthly: p.hoaMonthly,
    propertyTaxAnnual: p.propertyTaxAnnual, insuranceAnnual: Math.round(p.price * 0.005),
  });
  const beOk = Math.abs(atBE.monthlyCashFlow) <= 3;

  if (!ok || !beOk) failures++;
  console.log(
    `${ok && beOk ? "PASS" : "FAIL"} ${String(score.total).padStart(3)} (${gradeFor(score.total)}) ${p.propertyType === "residential" ? "res" : "com"} | BE rent $${cash.breakEvenRent} | cash $${cash.monthlyCashFlow}/mo | ${flags.length} flags | ${p.address}`
  );
}

console.log(`\n${data.properties.length - failures}/${data.properties.length} passed`);
process.exit(failures > 0 ? 1 : 0);
