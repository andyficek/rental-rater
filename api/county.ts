import { countyCore } from "./countyCore.js";

/**
 * Vercel serverless wrapper: /api/county?fips=17113 -> county rental stats.
 *
 * NOTE: intentionally no `@vercel/node` import — structural types only, so
 * the lambda has zero external module dependencies at load time.
 */
interface Req {
  query: Record<string, string | string[] | undefined>;
}
interface Res {
  setHeader(name: string, value: string): void;
  status(code: number): { json(body: unknown): void };
}

export default async function handler(req: Req, res: Res) {
  const fips = String(req.query.fips ?? "").trim();
  if (!fips) {
    return res.status(400).json({ error: "fips query param required" });
  }
  res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=604800");
  try {
    const { status, body } = await countyCore(fips, process.env);
    return res.status(status).json(body);
  } catch (err: any) {
    return res.status(502).json({ error: `county failed: ${err?.message}` });
  }
}
