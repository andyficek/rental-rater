import { useEffect, useMemo, useState } from "react";

/**
 * County choropleth map. Joins the county boundary GeoJSON
 * (public/us-counties.json, keyed by STATE+COUNTY FIPS) with the prebuilt
 * metrics dataset (public/county-metrics.json, built by
 * scripts/buildCountyHeatmapData.ts), colors each county on the selected
 * metric, and fetches live per-county detail from /api/county on click.
 */

interface CountyMetric {
  income: number;
  vacancyRate: number;
  homeValue: number;
  grossRent: number;
  fmr?: number;
}

interface CountyMetricsFile {
  year: number;
  metrics: Record<string, CountyMetric>;
}

interface CountyFeature {
  type: "Feature";
  properties: { STATE: string; COUNTY: string; NAME: string };
  geometry: {
    type: "Polygon" | "MultiPolygon";
    coordinates: number[][][] | number[][][][];
  };
}

interface CountyDetail {
  fips: string;
  county: string;
  state: string;
  medianIncome: number;
  vacancyRate: number;
  homeValue: number;
  grossRent: number;
  fmrRent: number;
}

interface MetricDef {
  key: string;
  label: string;
  /** Higher is better for investors on this metric. */
  higherIsBetter: boolean;
  format: (v: number) => string;
  value: (m: CountyMetric) => number | null;
}

const METRICS: MetricDef[] = [
  {
    key: "yield",
    label: "Gross rent yield",
    higherIsBetter: true,
    format: (v) => `${(v * 100).toFixed(1)}%`,
    value: (m) =>
      m.homeValue > 0 && m.grossRent > 0 ? (m.grossRent * 12) / m.homeValue : null,
  },
  {
    key: "vacancy",
    label: "Rental vacancy (low = good)",
    higherIsBetter: false,
    format: (v) => `${(v * 100).toFixed(1)}%`,
    value: (m) => m.vacancyRate,
  },
  {
    key: "rent",
    label: "Median gross rent",
    higherIsBetter: true,
    format: (v) => `$${Math.round(v).toLocaleString()}`,
    value: (m) => (m.grossRent > 0 ? m.grossRent : null),
  },
  {
    key: "fmr",
    label: "HUD FMR (2-bedroom)",
    higherIsBetter: true,
    format: (v) => `$${Math.round(v).toLocaleString()}`,
    value: (m) => (m.fmr && m.fmr > 0 ? m.fmr : null),
  },
  {
    key: "income",
    label: "Median household income",
    higherIsBetter: true,
    format: (v) => `$${Math.round(v).toLocaleString()}`,
    value: (m) => (m.income > 0 ? m.income : null),
  },
];

// ---- Minimal Albers USA-style projection ---------------------------------
// Conic equal-area conic per region, then each region's bounding box is
// fitted into its own rectangle of the viewBox (lower 48 full frame,
// Alaska and Hawaii inset at the bottom left, as on typical US maps).

interface RegionParams {
  lon0: number;
  lat0: number;
  p1: number;
  p2: number;
  // target rect in viewBox units
  rect: [number, number, number, number];
}

const DEG = Math.PI / 180;

const REGIONS: Record<string, RegionParams> = {
  lower48: { lon0: -96, lat0: 37.5, p1: 29.5, p2: 45.5, rect: [10, 10, 940, 570] },
  AK: { lon0: -154, lat0: 60, p1: 55, p2: 65, rect: [20, 420, 220, 160] },
  HI: { lon0: -157, lat0: 20, p1: 8, p2: 18, rect: [260, 500, 150, 80] },
};

function regionFor(stateFips: string): RegionParams {
  if (stateFips === "02") return REGIONS.AK;
  if (stateFips === "15") return REGIONS.HI;
  return REGIONS.lower48;
}

/** Raw conic equal-area projection (unnormalized). */
function conicProject(
  lon: number,
  lat: number,
  p: RegionParams
): [number, number] {
  const phi1 = p.p1 * DEG;
  const phi2 = p.p2 * DEG;
  const phi0 = p.lat0 * DEG;
  const lambda0 = p.lon0 * DEG;
  const n = 0.5 * (Math.sin(phi1) + Math.sin(phi2));
  const C = Math.cos(phi1) ** 2 + 2 * n * Math.sin(phi1);
  const rho0 = Math.sqrt(Math.max(0, C - 2 * n * Math.sin(phi0))) / n;
  const theta = n * (lon * DEG - lambda0);
  const rho = Math.sqrt(Math.max(0, C - 2 * n * Math.sin(lat * DEG))) / n;
  return [rho * Math.sin(theta), rho0 - rho * Math.cos(theta)];
}

// ---- Color scale ------------------------------------------------------------

/** bad (red) -> warn (amber) -> good (green), t in [0,1]. */
function heatColor(t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const stops: Array<[number, [number, number, number]]> = [
    [0, [220, 38, 38]],
    [0.5, [217, 119, 6]],
    [1, [22, 163, 74]],
  ];
  for (let i = 1; i < stops.length; i++) {
    if (clamped <= stops[i][0]) {
      const [t0, c0] = stops[i - 1];
      const [t1, c1] = stops[i];
      const f = (clamped - t0) / (t1 - t0);
      const c = c0.map((v, j) => Math.round(v + (c1[j] - v) * f));
      return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
    }
  }
  return "rgb(22, 163, 74)";
}

export default function CountyMap() {
  const [geo, setGeo] = useState<CountyFeature[] | null>(null);
  const [data, setData] = useState<CountyMetricsFile | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [metricKey, setMetricKey] = useState("yield");
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<CountyDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/us-counties.json").then((r) => {
        if (!r.ok) throw new Error("us-counties.json");
        return r.json();
      }),
      fetch("/county-metrics.json").then((r) => {
        if (!r.ok) throw new Error("county-metrics.json");
        return r.json();
      }),
    ])
      .then(([g, m]: [any, CountyMetricsFile]) => {
        if (cancelled) return;
        setGeo(g.features as CountyFeature[]);
        setData(m);
      })
      .catch(() =>
        setLoadError(
          "Map data missing. Build it with: node --experimental-strip-types scripts/buildCountyHeatmapData.ts"
        )
      );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selected) {
      setDetail(null);
      return;
    }
    setDetail(null);
    setDetailError(null);
    fetch(`/api/county?fips=${selected}`)
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d: CountyDetail) => setDetail(d))
      .catch(() => setDetailError("Could not load live county data."));
  }, [selected]);

  const metric = METRICS.find((m) => m.key === metricKey) ?? METRICS[0];

  // Project every county polygon once, fit each region into its rect, and
  // build one SVG path per county, colored by the selected metric.
  const counties = useMemo(() => {
    if (!geo || !data) return [];
    const f = filter.trim().toLowerCase();

    // Pass 1: raw-project all rings per region to find bounding boxes.
    const bboxes: Record<string, { x0: number; y0: number; x1: number; y1: number }> = {};
    for (const feat of geo) {
      const st = feat.properties.STATE;
      const region = regionFor(st);
      const key = st === "02" ? "AK" : st === "15" ? "HI" : "lower48";
      const bb = (bboxes[key] ??= { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
      const polys =
        feat.geometry.type === "Polygon"
          ? [feat.geometry.coordinates as number[][][]]
          : (feat.geometry.coordinates as number[][][][]);
      for (const poly of polys)
        for (const ring of poly)
          for (const [lon, lat] of ring) {
            const [x, y] = conicProject(lon, lat, region);
            if (x < bb.x0) bb.x0 = x;
            if (y < bb.y0) bb.y0 = y;
            if (x > bb.x1) bb.x1 = x;
            if (y > bb.y1) bb.y1 = y;
          }
    }

    // Pass 2: affine-fit each region bbox into its target rect.
    const out: Array<{
      fips: string;
      name: string;
      d: string;
      value: number | null;
    }> = [];
    for (const feat of geo) {
      const st = feat.properties.STATE;
      const fips = st + feat.properties.COUNTY;
      const name = feat.properties.NAME;
      if (f && !name.toLowerCase().includes(f) && !fips.startsWith(f)) continue;
      const region = regionFor(st);
      const key = st === "02" ? "AK" : st === "15" ? "HI" : "lower48";
      const bb = bboxes[key];
      const [rx, ry, rw, rh] = region.rect;
      const sx = rw / (bb.x1 - bb.x0 || 1);
      const sy = rh / (bb.y1 - bb.y0 || 1);
      const s = Math.min(sx, sy);
      const ox = rx + (rw - s * (bb.x1 - bb.x0)) / 2;
      const oy = ry + (rh - s * (bb.y1 - bb.y0)) / 2;
      const project = (lon: number, lat: number): [number, number] => {
        const [x, y] = conicProject(lon, lat, region);
        // SVG y grows downward; the projection's y grows northward, so flip.
        return [ox + s * (x - bb.x0), oy + s * (bb.y1 - y)];
      };

      const polys =
        feat.geometry.type === "Polygon"
          ? [feat.geometry.coordinates as number[][][]]
          : (feat.geometry.coordinates as number[][][][]);
      let d = "";
      for (const poly of polys)
        for (const ring of poly) {
          d += ring
            .map(([lon, lat], i) => {
              const [x, y] = project(lon, lat);
              return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join("") + "Z";
        }
      out.push({ fips, name, d, value: metric.value(data.metrics[fips] ?? ({} as CountyMetric)) });
    }
    return out;
  }, [geo, data, metric, filter]);

  const values = counties
    .map((c) => c.value)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const min = values.length > 0 ? Math.min(...values) : 0;
  const max = values.length > 0 ? Math.max(...values) : 1;
  const span = max - min || 1;

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-lg border border-slate-200 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-sm uppercase tracking-wide text-slate-400">
              County map {data ? `(${data.year} ACS 5-year)` : ""}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {counties.length.toLocaleString()} counties colored by {metric.label.toLowerCase()}.
              Click a county for live Census + HUD detail.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm"
              value={metricKey}
              onChange={(e) => setMetricKey(e.target.value)}
            >
              {METRICS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
            <input
              className="rounded-lg border border-slate-200 px-2 py-1.5 text-sm w-44"
              placeholder="Filter county or FIPS"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </div>
        </div>

        {loadError && <p className="mt-3 text-sm text-bad">{loadError}</p>}

        {geo && data && (
          <>
            <svg
              viewBox="0 0 960 600"
              className="mt-4 w-full h-auto rounded-lg border border-slate-100"
              role="img"
              aria-label="US county heatmap"
            >
              {counties.map((c) => {
                const t =
                  c.value === null
                    ? null
                    : metric.higherIsBetter
                      ? (c.value - min) / span
                      : (max - c.value) / span;
                return (
                  <path
                    key={c.fips}
                    d={c.d}
                    fill={t === null ? "#e2e8f0" : heatColor(t)}
                    stroke={selected === c.fips ? "#0f172a" : "#ffffff"}
                    strokeWidth={selected === c.fips ? 2 : 0.4}
                    className="cursor-pointer hover:opacity-80"
                    onClick={() => setSelected(c.fips === selected ? null : c.fips)}
                  >
                    <title>
                      {c.name} County ({c.fips})
                      {c.value !== null ? ` — ${metric.format(c.value)}` : " — no data"}
                    </title>
                  </path>
                );
              })}
            </svg>
            <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
              <span>{metric.format(min)}</span>
              <div
                className="h-2 flex-1 rounded-full"
                style={{
                  background:
                    "linear-gradient(to right, rgb(220,38,38), rgb(217,119,6), rgb(22,163,74))",
                }}
              />
              <span>{metric.format(max)}</span>
            </div>
          </>
        )}
      </div>

      {(detail || detailError) && (
        <div className="bg-white rounded-lg border border-slate-200 p-5">
          <h3 className="font-semibold text-sm uppercase tracking-wide text-slate-400">
            County detail
          </h3>
          {detailError && <p className="mt-2 text-sm text-bad">{detailError}</p>}
          {detail && (
            <dl className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
              <div>
                <dt className="text-xs text-slate-500">County</dt>
                <dd className="font-medium">
                  {detail.county || "Unknown"} ({detail.fips}), {detail.state}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Median income</dt>
                <dd className="font-medium">${detail.medianIncome.toLocaleString()}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Rental vacancy</dt>
                <dd className="font-medium">{(detail.vacancyRate * 100).toFixed(1)}%</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Median home value</dt>
                <dd className="font-medium">${detail.homeValue.toLocaleString()}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Median gross rent</dt>
                <dd className="font-medium">${detail.grossRent.toLocaleString()}/mo</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">HUD FMR (2-bed)</dt>
                <dd className="font-medium">${detail.fmrRent.toLocaleString()}/mo</dd>
              </div>
            </dl>
          )}
        </div>
      )}
    </div>
  );
}
