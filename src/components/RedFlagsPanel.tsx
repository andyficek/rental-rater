import type { RedFlag } from "../types.ts";

const SEVERITY_STYLES: Record<RedFlag["severity"], string> = {
  info: "bg-blue-50 border-blue-200 text-blue-800",
  warning: "bg-amber-50 border-amber-300 text-amber-800",
  serious: "bg-red-50 border-red-300 text-red-800",
};

export default function RedFlagsPanel({ flags }: { flags: RedFlag[] }) {
  return (
    <div className="bg-white rounded-lg border border-slate-200 p-5">
      <h3 className="font-semibold text-sm uppercase tracking-wide text-slate-400">
        Red flags
      </h3>
      {flags.length === 0 ? (
        <p className="text-sm text-good mt-2">
          No red flags detected. Still verify the numbers yourself.
        </p>
      ) : (
        <ul className="mt-2 space-y-2">
          {flags.map((f) => (
            <li key={f.key} className={`rounded-md border px-3 py-2 text-sm ${SEVERITY_STYLES[f.severity]}`}>
              <p className="font-semibold">{f.label}</p>
              <p className="opacity-90">{f.detail}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
