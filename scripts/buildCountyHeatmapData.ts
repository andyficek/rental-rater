/**
 * One-time (or on-demand) builder for the county heatmap dataset.
 *
 * Pulls, for every US county:
 *   - Census ACS 5-year: median income, rental vacancy rate, median home
 *     value, median gross rent (single all-county query: for=county:*)
 *   - HUD FMR two-bedroom rent (per-county via fmr/data/{fips}99999)
 *
 * Writes public/county-metrics.json keyed by 5-digit county FIPS.
 * Resumable: counties that already have an FMR in the output file are skipped.
 *
 * Run: node --experimental-strip-types scripts/buildCountyHeatmapData.ts
 * Needs CENSUS_API_KEY and HUD_API_KEY in .env.local.
 */
import { config } from "node:process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

interface CountyMetricsFile {
  year: number;
  metrics: Record<
    string,
    { income: number; vacancyRate: number; homeValue: number; grossRent: number; fmr?: number }
  >;
}

// Minimal .env.local loader so the script runs without extra deps.
function loadEnvLocal(): Record<string, string> {
  const p = join(dirname(fileURLToPath(import.meta.url)), "..", ".env.local");
  const out: Record<string, string> = {};
  try {
    for (const line of readFileSync(p, "utf8").split("\n")) {
      const m = line.match(/^([A-Z_]+)=(.*)$/);
      if (m) out[m[1]] = m[2].trim();
    }
  } catch {}
  return out;
}
const env = { ...loadEnvLocal(), ...config.env } as Record<string, string>;

const ACS_VARS = "B19013_001E,B25004_002E,B25003_003E,B25077_001E,B25064_001E";
const STATES = [
  "AL","AK","AZ","AR","CA","CO","CT","DE","DC","FL","GA","HI","ID","IL","IN","IA",
  "KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM",
  "NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA",
  "WV","WI","WY","PR",
];

async function main() {
  const censusKey = env.CENSUS_API_KEY;
  const hudKey = env.HUD_API_KEY;
  if (!censusKey || !hudKey) throw new Error("CENSUS_API_KEY and HUD_API_KEY required");

  // 1. One ACS call for all counties.
  console.log("Fetching ACS all-county data...");
  const acsUrl =
    `https://api.census.gov/data/2023/acs/acs5?get=${ACS_VARS}` +
    `&for=county:*&in=state:*&key=${censusKey}`;
  const acsRes = await fetch(acsUrl);
  const acsText = await acsRes.text();
  if (acsText.trimStart().startsWith("<")) throw new Error("ACS key invalid");
  const rows = JSON.parse(acsText) as string[][];
  const metrics: CountyMetricsFile["metrics"] = {};
  for (const row of rows.slice(1)) {
    const [income, vacantForRent, renterOccupied, homeValue, grossRent, state, county] = row;
    const fips = state + county;
    const denom = Number(renterOccupied) + Number(vacantForRent);
    metrics[fips] = {
      income: Number(income),
      vacancyRate: denom > 0 ? Number(vacantForRent) / denom : 0,
      homeValue: Number(homeValue),
      grossRent: Number(grossRent),
    };
  }
  console.log(`ACS rows: ${Object.keys(metrics).length}`);

  // 2. HUD FMR two-bedroom per county, via per-state county lists.
  // Resumable: keeps FMR values already present in the output file.
  // HUD rate-limits aggressively (429 above ~10 concurrent), so stay low.
  const outPath = join(
    dirname(fileURLToPath(import.meta.url)),
    "..",
    "public",
    "county-metrics.json"
  );
  try {
    const prev = JSON.parse(readFileSync(outPath, "utf8")) as CountyMetricsFile;
    for (const [fips, m] of Object.entries(prev.metrics)) {
      if (m.fmr && metrics[fips]) metrics[fips].fmr = m.fmr;
    }
    console.log("Resuming from existing file.");
  } catch {}

  console.log("Fetching HUD FMR lists...");
  const H = { Authorization: `Bearer ${hudKey}` };
  const entityIds: string[] = [];
  for (const st of STATES) {
    const r = await fetch(
      `https://www.huduser.gov/hudapi/public/fmr/listCounties/${st}?updated=2025`,
      { headers: H, signal: AbortSignal.timeout(10000) }
    );
    if (!r.ok) {
      console.log(`skip ${st}: ${r.status}`);
      continue;
    }
    const list = (await r.json()) as Array<{ fips_code: string; category: string }>;
    for (const c of list) if (c.category === "County") entityIds.push(c.fips_code);
    await new Promise((r) => setTimeout(r, 400));
  }
  const todo = entityIds.filter((eid) => {
    const fips = eid.slice(0, 5);
    return metrics[fips] && !metrics[fips].fmr;
  });
  console.log(`County entities: ${entityIds.length}, still need FMR: ${todo.length}`);

  let done = 0;
  const CONC = 6;
  for (let i = 0; i < todo.length; i += CONC) {
    const batch = todo.slice(i, i + CONC);
    await Promise.all(
      batch.map(async (eid) => {
        try {
          const r = await fetch(
            `https://www.huduser.gov/hudapi/public/fmr/data/${eid}`,
            { headers: H, signal: AbortSignal.timeout(10000) }
          );
          if (!r.ok) return;
          const j = (await r.json()) as any;
          const fips = eid.slice(0, 5);
          const twoBr = Number(j?.data?.basicdata?.["Two-Bedroom"] ?? 0);
          if (twoBr > 0 && metrics[fips]) metrics[fips].fmr = twoBr;
        } catch {}
      })
    );
    done += batch.length;
    if (done % 300 < CONC) console.log(`  ${done}/${todo.length}`);
    await new Promise((r) => setTimeout(r, 400));
  }

  writeFileSync(outPath, JSON.stringify({ year: 2023, metrics }));
  const withFmr = Object.values(metrics).filter((m) => m.fmr && m.fmr > 0).length;
  console.log(
    `Wrote ${outPath}: ${Object.keys(metrics).length} counties, ${withFmr} with FMR`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
