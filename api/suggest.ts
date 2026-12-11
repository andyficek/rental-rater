import type { VercelRequest, VercelResponse } from "@vercel/node";
import { suggestCore } from "./suggestCore.ts";

/**
 * Vercel serverless wrapper around the shared Nominatim autocomplete core.
 * Cached at the edge since identical queries repeat often.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const q = String(req.query.q ?? "").trim();
  res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=604800");
  try {
    const suggestions = await suggestCore(q);
    return res.status(200).json({ suggestions });
  } catch {
    // Autocomplete is best-effort: never 500 the client, just return none.
    return res.status(200).json({ suggestions: [] });
  }
}
