import type { PropertyInputs } from "../types.ts";

interface Props {
  property: PropertyInputs;
  onChange: (p: PropertyInputs) => void;
}

const FIELDS: { key: keyof PropertyInputs; label: string; kind: "price" | "year" }[] = [
  { key: "price", label: "Purchase price", kind: "price" },
  { key: "monthlyRent", label: "Monthly rent", kind: "price" },
  { key: "squareFeet", label: "Square feet", kind: "year" },
  { key: "yearBuilt", label: "Year built", kind: "year" },
  { key: "hoaMonthly", label: "HOA / month", kind: "price" },
  { key: "propertyTaxAnnual", label: "Property tax / year", kind: "price" },
];

/**
 * Every number here is user-correctable. Prefilled values are guesses from
 * public data, and the human always has the final word.
 */
export default function InputsPanel({ property, onChange }: Props) {
  return (
    <div className="bg-white rounded-lg border border-slate-200 p-5">
      <h3 className="font-semibold text-sm uppercase tracking-wide text-slate-400">
        Property facts
      </h3>
      <p className="text-xs text-slate-500 mt-1">
        Prefilled from public data or estimates. Correct anything that looks wrong
        and the score updates instantly.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {FIELDS.map(({ key, label }) => (
          <label key={key} className="text-sm">
            <span className="text-slate-500 text-xs">{label}</span>
            <input
              type="number"
              className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
              value={property[key] as number}
              min={0}
              onChange={(e) =>
                onChange({
                  ...property,
                  [key]: Number(e.target.value) || 0,
                  sources: { ...property.sources, [key]: "user" },
                })
              }
            />
          </label>
        ))}
      </div>
    </div>
  );
}
