import type { VercelRequest, VercelResponse } from "@vercel/node";
import { countyCore } from "./countyCore";

/**
 * Vercel serverless wrapper: /api/county?fips=17113 -> county rental stats.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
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
