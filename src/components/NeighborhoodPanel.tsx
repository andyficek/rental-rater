import type { NeighborhoodData } from "../types.ts";

export default function NeighborhoodPanel({ data }: { data: NeighborhoodData }) {
  return (
    <div className="bg-white rounded-lg border border-slate-200 p-5">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm uppercase tracking-wide text-slate-400">
          Neighborhood snapshot
        </h3>
        <span className="text-xs rounded-full bg-slate-100 px-2.5 py-1 text-slate-500">
          {data.source === "sample" ? "Sample data" : "Census + HUD"}
        </span>
      </div>
      <dl className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
        <div>
          <dt className="text-xs text-slate-500">County</dt>
          <dd className="font-medium">{data.county}, {data.state}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Median income</dt>
          <dd className="font-medium">${data.medianIncome.toLocaleString()}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Rental vacancy</dt>
          <dd className="font-medium">{(data.vacancyRate * 100).toFixed(1)}%</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Fair market rent</dt>
          <dd className="font-medium">${data.fmrRent.toLocaleString()}/mo</dd>
        </div>
      </dl>
      <p className="mt-3 text-xs text-slate-500">
        Population growth estimate: {data.populationGrowthPct}%/yr. Demographics from
        the Census ACS 5-year survey, rent benchmarks from HUD Fair Market Rents.
      </p>
    </div>
  );
}
