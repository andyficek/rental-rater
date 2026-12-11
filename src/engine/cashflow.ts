import type { CashFlowInputs, CashFlowResult } from "../types.ts";

/** Standard amortization payment. */
export function monthlyPI(
  principal: number,
  annualRate: number,
  years: number
): number {
  if (principal <= 0 || years <= 0) return 0;
  const n = years * 12;
  const r = annualRate / 12;
  if (r === 0) return principal / n;
  return (principal * r) / (1 - Math.pow(1 + r, -n));
}

export function computeCashFlow(i: CashFlowInputs): CashFlowResult {
  const down = i.price * i.downPaymentPct;
  const loan = i.price - down;
  const monthlyPandI = Math.round(monthlyPI(loan, i.interestRate, i.loanYears));
  const monthlyTax = Math.round(i.propertyTaxAnnual / 12);
  const monthlyInsurance = Math.round(i.insuranceAnnual / 12);
  const monthlyHoa = i.hoaMonthly;
  const monthlyMaintenance = Math.round((i.price * 0.01) / 12);
  const monthlyVacancyReserve = Math.round(i.monthlyRent * 0.05);

  const monthlyExpenses =
    monthlyPandI + monthlyTax + monthlyInsurance + monthlyHoa +
    monthlyMaintenance + monthlyVacancyReserve;

  const monthlyCashFlow = i.monthlyRent - monthlyExpenses;
  const noi = (i.monthlyRent - monthlyTax - monthlyInsurance - monthlyHoa -
    monthlyMaintenance - monthlyVacancyReserve) * 12;
  const capRate = i.price > 0 ? noi / i.price : 0;
  const cashInvested = down + Math.round(i.price * 0.03); // 3% closing costs
  const cashOnCash = cashInvested > 0 ? (monthlyCashFlow * 12) / cashInvested : 0;
  // Expenses scale with rent via the 5% vacancy reserve, so:
  // rent = fixed + 0.05 * rent  =>  rent = fixed / 0.95
  const breakEvenRent = Math.ceil((monthlyExpenses - monthlyVacancyReserve) / 0.95);

  return {
    monthlyRent: i.monthlyRent,
    monthlyPandI, monthlyTax, monthlyInsurance, monthlyHoa,
    monthlyMaintenance, monthlyVacancyReserve,
    monthlyExpenses: Math.round(monthlyExpenses),
    monthlyCashFlow: Math.round(monthlyCashFlow),
    capRate: Math.round(capRate * 1000) / 10,
    cashOnCash: Math.round(cashOnCash * 1000) / 10,
    breakEvenRent,
  };
}
