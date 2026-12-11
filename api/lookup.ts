import type { VercelRequest, VercelResponse } from "@vercel/node";
import { lookupCore } from "./lookupCore";

/**
 * Vercel serverless wrapper around the shared lookup core. Keys come from
 * Vercel env vars, never from the client bundle.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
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
