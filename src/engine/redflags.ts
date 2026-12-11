import type { CashFlowResult, NeighborhoodData, PropertyInputs, RedFlag } from "../types.ts";

/**
 * Rule-based red flag detection. Deliberately not ML: each flag is a named
 * rule the user can read and challenge, which serves the explainability
 * requirement and keeps the user in charge of the final call.
 */
export function detectRedFlags(
  p: PropertyInputs,
  n: NeighborhoodData,
  cash: CashFlowResult
): RedFlag[] {
  const flags: RedFlag[] = [];

  if (p.yearBuilt < 1978) {
    flags.push({
      key: "lead-paint",
      label: "Pre-1978 construction",
      detail: `Built in ${p.yearBuilt}. Federal lead-paint disclosure rules apply and renovation costs can run higher.`,
      severity: "warning",
    });
  }
  if (p.monthlyRent > 0 && p.hoaMonthly / p.monthlyRent > 0.15) {
    flags.push({
      key: "hoa-heavy",
      label: "HOA eats the yield",
      detail: `HOA of $${p.hoaMonthly.toLocaleString()}/month is ${Math.round((p.hoaMonthly / p.monthlyRent) * 100)}% of rent, which is a lot.`,
      severity: "warning",
    });
  }
  if (p.price > 0 && p.propertyTaxAnnual / p.price > 0.025) {
    flags.push({
      key: "tax-ratio",
      label: "High property tax ratio",
      detail: `Annual tax of $${p.propertyTaxAnnual.toLocaleString()} is ${Math.round((p.propertyTaxAnnual / p.price) * 100) / 10}% of price, well above a typical 1%.`,
      severity: "warning",
    });
  }
  if (n.vacancyRate > 0.08) {
    flags.push({
      key: "vacancy",
      label: "High area vacancy",
      detail: `${Math.round(n.vacancyRate * 100)}% rental vacancy in ${n.county} means longer empty stretches.`,
      severity: "warning",
    });
  }
  if (cash.monthlyRent > 0 && cash.breakEvenRent > cash.monthlyRent * 1.1) {
    flags.push({
      key: "break-even",
      label: "Rent below break-even",
      detail: `Break-even rent is $${cash.breakEvenRent.toLocaleString()}/month but the market rent estimate is $${cash.monthlyRent.toLocaleString()}. This one loses money every month.`,
      severity: "serious",
    });
  } else if (cash.monthlyRent > 0 && cash.breakEvenRent > cash.monthlyRent) {
    flags.push({
      key: "break-even-tight",
      label: "Break-even is tight",
      detail: `Break-even rent ($${cash.breakEvenRent.toLocaleString()}) is close to market rent ($${cash.monthlyRent.toLocaleString()}), so there is little cushion for surprises.`,
      severity: "info",
    });
  }
  if (n.source === "sample") {
    flags.push({
      key: "sample-data",
      label: "Sample data in use",
      detail: "Live data services were unreachable, so these numbers come from the bundled sample dataset.",
      severity: "info",
    });
  }
  return flags;
}
