import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { lookupCore } from "./api/lookupCore.ts";
import { suggestCore } from "./api/suggestCore.ts";
import { countyCore } from "./api/countyCore.ts";

/**
 * Local stand-in for the Vercel serverless functions so `npm run dev` hits
 * real APIs. Both routes delegate to the same cores the production
 * functions use, so behavior matches prod exactly.
 */
function apiDevMiddleware(): Plugin {
  return {
    name: "api-dev-middleware",
    configureServer(server) {
      const env = { ...process.env, ...loadEnv(server.config.mode, process.cwd(), "") };
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        const send = (status: number, body: unknown) => {
          res.statusCode = status;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify(body));
        };
        try {
          if (url.pathname === "/api/lookup") {
            const address = String(url.searchParams.get("address") ?? "").trim();
            if (!address) return send(400, { error: "address query param required" });
            const { status, body } = await lookupCore(address, env);
            return send(status, body);
          }
          if (url.pathname === "/api/suggest") {
            const q = String(url.searchParams.get("q") ?? "").trim();
            const suggestions = await suggestCore(q);
            return send(200, { suggestions });
          }
          if (url.pathname === "/api/county") {
            const fips = String(url.searchParams.get("fips") ?? "").trim();
            if (!fips) return send(400, { error: "fips query param required" });
            const { status, body } = await countyCore(fips, env);
            return send(status, body);
          }
        } catch (err: any) {
          return send(502, { error: `upstream failure: ${err?.message}` });
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), apiDevMiddleware()],
});
