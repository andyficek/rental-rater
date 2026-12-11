/**
 * Shared county-metrics core: 5-digit county FIPS -> demographics + rent
 * benchmarks. Used by BOTH the Vercel serverless function (api/county.ts)
 * and the Vite dev middleware (vite.config.ts). Never duplicate this logic.
 *
 * Sources: Census ACS 5-year API (optional CENSUS_API_KEY) and the HUD Fair
 * Market Rents API (optional HUD_API_KEY), same as the address lookup.
 */

const ACS_VARS =
  "B19013_001E,B25004_002E,B25003_003E,B25077_001E,B25064_001E";
// B19013_001E median household income, B25004_002E vacant "for rent",
// B25003_003E renter-occupied, B25077_001E median home value,
// B25064_001E median gross rent.

export interface LookupEnv {
  CENSUS_API_KEY?: string;
  HUD_API_KEY?: string;
}

export interface CountyResponse {
  status: number;
  body: unknown;
}

/** State FIPS prefix (first two digits) -> USPS abbreviation. */
export const STATE_FIPS_TO_ABBR: Record<string, string> = {
  "01": "AL", "02": "AK", "04": "AZ", "05": "AR", "06": "CA", "08": "CO",
  "09": "CT", "10": "DE", "11": "DC", "12": "FL", "13": "GA", "15": "HI",
  "16": "ID", "17": "IL", "18": "IN", "19": "IA", "20": "KS", "21": "KY",
  "22": "LA", "23": "ME", "24": "MD", "25": "MA", "26": "MI", "27": "MN",
  "28": "MS", "29": "MO", "30": "MT", "31": "NE", "32": "NV", "33": "NH",
  "34": "NJ", "35": "NM", "36": "NY", "37": "NC", "38": "ND", "39": "OH",
  "40": "OK", "41": "OR", "42": "PA", "44": "RI", "45": "SC", "46": "SD",
  "47": "TN", "48": "TX", "49": "UT", "50": "VT", "51": "VA", "53": "WA",
  "54": "WV", "55": "WI", "56": "WY", "72": "PR",
};

export async function countyCore(
  fips: string,
  env: LookupEnv
): Promise<CountyResponse> {
  const code = fips.trim();
  if (!/^\d{5}$/.test(code)) {
    return { status: 400, body: { error: "5-digit county FIPS required" } };
  }
  const stateFips = code.slice(0, 2);
  const countyFips = code.slice(2);
  const stateAbbr = STATE_FIPS_TO_ABBR[stateFips];
  if (!stateAbbr) {
    return { status: 404, body: { error: "unknown state FIPS" } };
  }

  try {
    // 1. County demographics from the ACS 5-year API.
    const censusKey = env.CENSUS_API_KEY ? `&key=${env.CENSUS_API_KEY}` : "";
    const acsUrl =
      `https://api.census.gov/data/2023/acs/acs5?get=${ACS_VARS}` +
      `&for=county:${countyFips}&in=state:${stateFips}${censusKey}`;
    const acsRes = await fetch(acsUrl, { signal: AbortSignal.timeout(6000) });
    if (!acsRes.ok) throw new Error(`census: ${acsRes.status}`);
    const acsText = await acsRes.text();
    // Without a valid key the Census API redirects to an HTML error page.
    if (acsText.trimStart().startsWith("<")) {
      throw new Error("census: API key missing or invalid");
    }
    const acsRows = JSON.parse(acsText) as any[];
    const [income, vacantForRent, renterOccupied, homeValue, grossRent] =
      acsRows[1];
    const vacancyRate =
      Number(renterOccupied) + Number(vacantForRent) > 0
        ? Number(vacantForRent) / (Number(renterOccupied) + Number(vacantForRent))
        : 0.05;

    // 2. HUD FMR two-bedroom for the county (10-digit entity id).
    const entityId = `${code}99999`;
    const headers: Record<string, string> = env.HUD_API_KEY
      ? { Authorization: `Bearer ${env.HUD_API_KEY}` }
      : {};
    const hudRes = await fetch(
      `https://www.huduser.gov/hudapi/public/fmr/data/${entityId}`,
      { headers, signal: AbortSignal.timeout(6000) }
    );
    let fmrRent = 0;
    if (hudRes.ok) {
      const hud = (await hudRes.json()) as any;
      const bd = hud?.data?.basicdata;
      if (bd) fmrRent = Number(bd["Two-Bedroom"] ?? 0);
    }

    // 3. Human-readable county name from the HUD county list for the state.
    let countyName = "";
    try {
      const listRes = await fetch(
        `https://www.huduser.gov/hudapi/public/fmr/listCounties/${stateAbbr}?updated=2025`,
        { headers, signal: AbortSignal.timeout(6000) }
      );
      if (listRes.ok) {
        const list = (await listRes.json()) as Array<{
          fips_code: string;
          cntyname?: string;
        }>;
        countyName =
          list.find((c) => c.fips_code.slice(0, 5) === code)?.cntyname ?? "";
      }
    } catch {
      // Name is cosmetic; metrics still returned without it.
    }

    return {
      status: 200,
      body: {
        fips: code,
        county: countyName,
        state: stateAbbr,
        medianIncome: Number(income),
        vacancyRate: Math.max(0, Math.min(0.25, vacancyRate)),
        homeValue: Number(homeValue),
        grossRent: Number(grossRent),
        fmrRent,
        source: "census-hud",
      },
    };
  } catch (err: any) {
    return {
      status: 502,
      body: { error: `upstream failure: ${err?.message}` },
    };
  }
}
