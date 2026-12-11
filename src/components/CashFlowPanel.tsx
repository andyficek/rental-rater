import type { CashFlowResult } from "../types.ts";

function fmt(n: number): string {
  return `$${Math.round(n).toLocaleString()}`;
}

export default function CashFlowPanel({ cash }: { cash: CashFlowResult }) {
  const positive = cash.monthlyCashFlow >= 0;
  return (
    <div className="bg-white rounded-lg border border-slate-200 p-5">
      <h3 className="font-semibold text-sm uppercase tracking-wide text-slate-400">
        Cash flow (20% down, 30 yr, 6.5%)
      </h3>
      <div
        className={`mt-3 rounded-lg p-4 ${positive ? "bg-green-50 text-good" : "bg-red-50 text-bad"}`}
      >
        <p className="text-xs uppercase tracking-wide">Monthly cash flow</p>
        <p className="text-3xl font-bold">
          {positive ? "+" : "-"}
          {fmt(Math.abs(cash.monthlyCashFlow))}
        </p>
      </div>
      <dl className="mt-3 space-y-1.5 text-sm">
        <div className="flex justify-between"><dt>Principal &amp; interest</dt><dd>{fmt(cash.monthlyPandI)}</dd></div>
        <div className="flex justify-between"><dt>Property tax</dt><dd>{fmt(cash.monthlyTax)}</dd></div>
        <div className="flex justify-between"><dt>Insurance</dt><dd>{fmt(cash.monthlyInsurance)}</dd></div>
        <div className="flex justify-between"><dt>HOA</dt><dd>{fmt(cash.monthlyHoa)}</dd></div>
        <div className="flex justify-between"><dt>Maintenance reserve (1%/yr)</dt><dd>{fmt(cash.monthlyMaintenance)}</dd></div>
        <div className="flex justify-between"><dt>Vacancy reserve (5%)</dt><dd>{fmt(cash.monthlyVacancyReserve)}</dd></div>
        <div className="flex justify-between font-semibold border-t pt-1.5"><dt>Break-even rent</dt><dd>{fmt(cash.breakEvenRent)}</dd></div>
        <div className="flex justify-between"><dt>Cap rate</dt><dd>{cash.capRate}%</dd></div>
        <div className="flex justify-between"><dt>Cash on cash</dt><dd>{cash.cashOnCash}%</dd></div>
      </dl>
    </div>
  );
}
