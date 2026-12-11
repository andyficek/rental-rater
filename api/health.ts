/**
 * Minimal liveness probe: no upstream calls, no imports beyond types.
 * If this 500s in prod, the function runtime/build is broken, not our code.
 */
export default async function handler(req: unknown, res: {
  status: (c: number) => { json: (b: unknown) => void };
}) {
  return res.status(200).json({ ok: true });
}
