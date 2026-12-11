export type PropertyType = "residential" | "commercial";

export interface PropertyInputs {
  address: string;
  propertyType: PropertyType;
  /** Estimated market price in USD. */
  price: number;
  /** Estimated gross monthly rent in USD. */
  monthlyRent: number;
  squareFeet: number;
  yearBuilt: number;
  /** Monthly HOA / association fees in USD. */
  hoaMonthly: number;
  /** Annual property tax in USD. */
  propertyTaxAnnual: number;
  /** Where each number came from, so the UI can disclose it. */
  sources: InputSources;
}

export interface InputSources {
  price: "prefilled" | "user";
  monthlyRent: "prefilled" | "user" | "hud-fmr";
  squareFeet: "prefilled" | "user";
  yearBuilt: "prefilled" | "user";
  hoaMonthly: "prefilled" | "user";
  propertyTaxAnnual: "prefilled" | "user";
}

export interface NeighborhoodData {
  county: string;
  state: string;
  /** Median household income in USD (Census ACS). */
  medianIncome: number;
  /** Rental vacancy rate, 0-1 (Census ACS). */
  vacancyRate: number;
  /** Population change over the last measured period, as a percent. */
  populationGrowthPct: number;
  /** HUD Fair Market Rent for the county (e.g. 2-bedroom). */
  fmrRent: number;
  source: "census-hud" | "sample";
}

export interface MetricScore {
  key: "yield" | "location" | "property" | "growth";
  label: string;
  /** 0-100 */
  score: number;
  /** One plain-English sentence on the biggest factor. */
  explanation: string;
}

export interface RentalScore {
  total: number;
  grade: "A" | "B" | "C" | "D" | "F";
  metrics: MetricScore[];
}

export interface CashFlowInputs {
  price: number;
  /** Down payment as a percent of price, 0-1. */
  downPaymentPct: number;
  /** Annual interest rate, e.g. 0.065. */
  interestRate: number;
  /** Loan term in years. */
  loanYears: number;
  monthlyRent: number;
  hoaMonthly: number;
  propertyTaxAnnual: number;
  /** Annual insurance premium in USD. */
  insuranceAnnual: number;
}

export interface CashFlowResult {
  /** Market rent used for the calc, echoed back for downstream rules. */
  monthlyRent: number;
  monthlyPandI: number;
  monthlyTax: number;
  monthlyInsurance: number;
  monthlyHoa: number;
  /** Reserve for repairs, 1% of price per year. */
  monthlyMaintenance: number;
  /** Vacancy reserve, 5% of rent. */
  monthlyVacancyReserve: number;
  monthlyExpenses: number;
  monthlyCashFlow: number;
  /** Net operating income / price. */
  capRate: number;
  /** Annual cash flow / cash invested. */
  cashOnCash: number;
  /** Minimum rent to break even after all reserves. */
  breakEvenRent: number;
}

export interface RedFlag {
  key: string;
  label: string;
  detail: string;
  severity: "info" | "warning" | "serious";
}
