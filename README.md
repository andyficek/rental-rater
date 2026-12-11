# Rental Rater

Type in an address, get a 0-100 rental investment score for a U.S. property,
residential or commercial, with the reasoning shown for every sub-metric.

## Quick start

```bash
npm install
npm run dev
```

Open http://localhost:5173 and try one of the sample addresses shown on the
home screen. The app works fully offline against the bundled sample dataset
(25 properties) and shows a disclosure banner whenever it does.

## Quick sanity check (no install needed)

```bash
npm run smoke
```

Runs the scoring, cash flow, and red flag engine over all 25 sample
properties with Node's native TypeScript support.

## Tests

```bash
npm test
```

Vitest suites for the scoring model, cash flow math (including a
break-even identity check), red flag rules, and dataset sanity.

## Live data (optional but recommended)

The app calls a thin serverless proxy (`api/lookup.ts`) that hits:

1. **US Census Geocoder** (free, no key) - address to county
2. **Census ACS 5-year API** (free key) - median income, rental vacancy
3. **HUD Fair Market Rents API** (free key) - county rent benchmarks

Get free keys at:
- Census: https://api.census.gov/data/key_signup.html
- HUD: https://www.huduser.gov/hudapi/public/register

Add them to `.env.local` for local dev:

```
CENSUS_API_KEY=your_key
HUD_API_KEY=your_key
```

No keys? No problem. The app falls back to the sample dataset automatically
and tells the user it did.

## Deploy

Push to GitHub and import into Vercel. Set `CENSUS_API_KEY` and
`HUD_API_KEY` in the project environment variables. The `api/` folder
deploys as serverless functions automatically.

## How scoring works

Every number that shapes a score lives in `src/engine/weights.ts`:
per-type weights (residential vs commercial) and the normalization
thresholds. `scoreProperty()` is deterministic and returns a one-sentence
plain-English explanation per metric, so the model is never a black box.
All property facts are prefilled but user-correctable in the UI, keeping a
human in charge of every input.

Not investment advice.
