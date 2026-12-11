/**
 * Shared lookup core: address -> county demographics + rent benchmark.
 * Used by BOTH the Vercel serverless function (api/lookup.ts) and the
 * Vite dev middleware (vite.config.ts). Never duplicate this logic.
 *
 * Sources: US Census Geocoder (keyless), Census ACS 5-year API (optional
 * CENSUS_API_KEY), HUD Fair Market Rents API (optional HUD_API_KEY).
 */

const ACS_INCOME_VAR = "B19013_001E"; // median household income
const ACS_VACANCY_VAR = "B25004_002E"; // vacant "for rent" units
const ACS_RENTER_VAR = "B25003_003E"; // renter-occupied units

export interface LookupEnv {
  CENSUS_API_KEY?: string;
  HUD_API_KEY?: string;
}

export interface LookupResponse {
  status: number;
  body: unknown;
}

export async function lookupCore(
  address: string,
  env: LookupEnv
): Promise<LookupResponse> {
  try {
    // 1. Geocode the address with the free Census Geocoder (no key needed).
    const geoUrl =
      `https://geocoding.geo.census.gov/geocoder/geographies/onelineaddress` +
      `?address=${encodeURIComponent(address)}&benchmark=Public_AR_Current` +
      `&vintage=Census2020_Current&format=json`;
    const geoRes = await fetch(geoUrl, { signal: AbortSignal.timeout(6000) });
    const geo = (await geoRes.json()) as any;
    const match = geo?.result?.addressMatches?.[0];
    if (!match) return { status: 404, body: { error: "address not found" } };

    // Census geography fields are uppercase: STATE and COUNTY are the FIPS
    // codes needed for the ACS query, NAME is the human-readable county.
    const countyGeo = match.geographies?.Counties?.[0] ?? {};
    const state = countyGeo.STATE;
    const county = countyGeo.COUNTY;
    const countyName = countyGeo.NAME ?? "";
    const stateAbbr = match.addressComponents?.state;
    if (!state || !county) {
      return { status: 404, body: { error: "county not determined" } };
    }

    // 2. County demographics from the ACS 5-year API.
    const censusKey = env.CENSUS_API_KEY ? `&key=${env.CENSUS_API_KEY}` : "";
    const acsUrl =
      `https://api.census.gov/data/2023/acs/acs5?get=${ACS_INCOME_VAR},${ACS_VACANCY_VAR},${ACS_RENTER_VAR}` +
      `&for=county:${county}&in=state:${state}${censusKey}`;
    const acsRes = await fetch(acsUrl, { signal: AbortSignal.timeout(6000) });
    if (!acsRes.ok) throw new Error(`census: ${acsRes.status}`);
    const acsText = await acsRes.text();
    // Without a valid key the Census API redirects to an HTML error page.
    if (acsText.trimStart().startsWith("<")) {
      throw new Error("census: API key missing or invalid");
    }
    const acsRows = JSON.parse(acsText) as any[];
    const [income, vacantForRent, renterOccupied] = acsRows[1];
    const vacancyRate =
      Number(renterOccupied) + Number(vacantForRent) > 0
        ? Number(vacantForRent) / (Number(renterOccupied) + Number(vacantForRent))
        : 0.05;

    // 3. Rent benchmark from the HUD Fair Market Rents API. The county
    // endpoint takes the 10-digit entity id: state FIPS + county FIPS + 99999.
    const entityId = `${state}${county}99999`;
    const hudRes = await fetch(
      `https://www.huduser.gov/hudapi/public/fmr/data/${entityId}`,
      {
        headers: env.HUD_API_KEY
          ? { Authorization: `Bearer ${env.HUD_API_KEY}` }
          : {},
        signal: AbortSignal.timeout(6000),
      }
    );
    let fmrRent = 0;
    if (hudRes.ok) {
      const hud = (await hudRes.json()) as any;
      const bd = hud?.data?.basicdata;
      if (bd) fmrRent = Number(bd["Two-Bedroom"] ?? 0);
    }

    // Population growth needs two ACS years, so approximate with a
    // conservative default; the UI discloses the estimate.
    return {
      status: 200,
      body: {
        county: countyName,
        state: stateAbbr ?? "",
        medianIncome: Number(income),
        vacancyRate: Math.max(0, Math.min(0.25, vacancyRate)),
        populationGrowthPct: 0.8,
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
