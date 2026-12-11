/**
 * Shared autocomplete core: query string -> US address suggestions from
 * Nominatim (OpenStreetMap). Used by BOTH api/suggest.ts (Vercel) and the
 * Vite dev middleware. Never call Nominatim from the browser: the usage
 * policy requires an identifiable User-Agent and max 1 request/second, so
 * all calls go through a server-side proxy.
 */
export async function suggestCore(q: string): Promise<string[]> {
  const query = q.trim();
  if (query.length < 3) return [];
  // Nominatim rate-limits by client IP (max 1 req/s) and Vercel functions
  // share egress IPs, so 429/403 are expected under load. Back off and
  // retry a couple of times, honoring Retry-After when present.
  let lastStatus = 0;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
    try {
      const url =
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5` +
        `&addressdetails=1&countrycodes=us&q=${encodeURIComponent(query)}`;
      const r = await fetch(url, {
        headers: {
          // Nominatim blocks generic/default agents. Identify the app honestly.
          "User-Agent": "rental-rater/0.1 (university class project)",
          Referer: "https://rental-rater.vercel.app",
        },
        signal: AbortSignal.timeout(6000),
      });
      if (r.status === 429 || r.status === 403) {
        lastStatus = r.status;
        const retryAfter = Number(r.headers.get("Retry-After"));
        if (attempt < 2 && Number.isFinite(retryAfter) && retryAfter > 0) {
          await new Promise((res) =>
            setTimeout(res, Math.min(retryAfter, 3) * 1000)
          );
        }
        continue;
      }
      if (!r.ok) throw new Error(`nominatim: ${r.status}`);
      const rows = (await r.json()) as Array<{
        display_name?: string;
        address?: Record<string, string>;
      }>;
      return rows
        .map((row) => compactAddress(row.address, row.display_name))
        .filter((name): name is string => typeof name === "string" && name.length > 0);
    } catch {
      // Best-effort autocomplete. Presets and free-typed addresses still work.
      return [];
    }
  }
  // Rate-limited through all retries; degrade silently rather than erroring.
  void lastStatus;
  return [];
}

/**
 * Build a short, plain address like "703 N Washington St, Hudson, IL 61748"
 * from Nominatim's structured address fields, falling back to display_name.
 */
function compactAddress(
  address: Record<string, string> | undefined,
  displayName: string | undefined
): string | undefined {
  if (!address) return displayName;
  const street = [address.house_number, address.road]
    .filter(Boolean)
    .join(" ");
  const city =
    address.city || address.town || address.village || address.hamlet || "";
  const parts = [street, city, address.state, address.postcode]
    .map((p) => (p ?? "").trim())
    .filter(Boolean);
  if (parts.length < 2) return displayName;
  return parts.join(", ");
}
