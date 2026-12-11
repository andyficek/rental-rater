import type { RentalScore } from "../types.ts";

const GRADE_STYLES: Record<RentalScore["grade"], string> = {
  A: "bg-good",
  B: "bg-good/80",
  C: "bg-warn",
  D: "bg-bad/70",
  F: "bg-bad",
};

function barColor(score: number): string {
  if (score >= 70) return "bg-good";
  if (score >= 50) return "bg-warn";
  return "bg-bad";
}

export default function Scorecard({ score, address }: { score: RentalScore; address: string }) {
  return (
    <div className="bg-white rounded-lg border border-slate-200 p-5">
      <div className="flex items-center gap-5">
        <div
          className={`w-24 h-24 rounded-full ${GRADE_STYLES[score.grade]} text-white flex flex-col items-center justify-center shrink-0`}
        >
          <span className="text-3xl font-bold leading-none">{score.total}</span>
          <span className="text-xs opacity-80">/ 100</span>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-400">Rental Score</p>
          <h2 className="text-xl font-semibold">{address}</h2>
          <p className="text-sm text-slate-500">
            Grade {score.grade} &middot; {score.grade === "A" ? "strong rental candidate" : score.grade === "B" ? "solid candidate with caveats" : score.grade === "C" ? "marginal, check the details" : score.grade === "D" ? "weak rental economics" : "poor rental economics"}
          </p>
        </div>
      </div>

      <div className="mt-5 space-y-4">
        {score.metrics.map((m) => (
          <div key={m.key}>
            <div className="flex justify-between text-sm font-medium">
              <span>{m.label}</span>
              <span>{m.score}/100</span>
            </div>
            <div className="h-2.5 bg-slate-100 rounded-full mt-1.5 overflow-hidden">
              <div
                className={`h-full rounded-full ${barColor(m.score)}`}
                style={{ width: `${m.score}%` }}
              />
            </div>
            <p className="text-xs text-slate-500 mt-1">{m.explanation}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
