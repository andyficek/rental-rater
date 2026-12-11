import { suggestCore } from "./suggestCore.js";

/**
 * Vercel serverless wrapper around the shared Nominatim autocomplete core.
 * Cached at the edge since identical queries repeat often.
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
