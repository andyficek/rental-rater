import { lookupCore } from "./lookupCore.js";

/**
 * Vercel serverless wrapper around the shared lookup core. Keys come from
 * Vercel env vars, never from the client bundle.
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
  const address = String(req.query.address ?? "").trim();
  if (!address) {
    return res.status(400).json({ error: "address query param required" });
  }
  try {
    const { status, body } = await lookupCore(address, process.env);
    return res.status(status).json(body);
  } catch (err: any) {
    return res.status(502).json({ error: `lookup failed: ${err?.message}` });
  }
}
