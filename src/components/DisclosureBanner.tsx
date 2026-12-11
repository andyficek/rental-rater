export default function DisclosureBanner({ usedSampleData }: { usedSampleData: boolean }) {
  if (!usedSampleData) return null;
  return (
    <div className="rounded-lg bg-amber-50 border border-amber-300 px-4 py-3 text-sm text-amber-800">
      <strong>Sample data in use.</strong> Live data services were unreachable,
      so these numbers come from the bundled sample dataset. Treat this as a
      demo of the scoring model, not a real valuation.
    </div>
  );
}
