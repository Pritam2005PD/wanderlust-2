# Wanderlust

Your original single-page design (`public/index.html`), now backed by a real
Express server serving destination and package data as a JSON API.

## Newest additions

- **Expanded destination details** — the notice panel now also shows popular hotels, restaurants, nearby excursions, a live weather readout, and a travel advisory badge for every destination.
- **Live weather** — pulled from [Open-Meteo](https://open-meteo.com/), a free service that needs no API key or signup. Called directly from the browser.
- **Travel advisory badges** — a `status` field per destination (`server/data.js`) shown as a green/amber/red badge. This is **manually maintained data**, not a live news feed — see "Why the advisory isn't live news" below.
- **AI Trip Planner** (new nav button) — enter where you're travelling from, your destination, group size, days, and budget style. It generates: train vs. bus options (with prices, you choose), a recommended hotel, a day-by-day itinerary, a local-cab cost note, and a running total that updates as you switch transport modes.
- **Chatbot** (bottom-right widget) — a real conversational flow, not just keyword matching:
  1. Mention a destination (e.g. "tell me about Goa").
  2. If you haven't said how many days and how many people, it asks — and remembers the destination across turns, so you can just reply "4 days, 2 people" without repeating the name.
  3. Once it has both, it gives one comprehensive answer: live weather + whether your timing fits the destination's best season, the current travel advisory, hotels sorted by price (with sample ratings), a total-cost estimate at all three budget tiers, and a short day-by-day itinerary.
  Works instantly with no setup (rule-based, using `server/data.js` + live Open-Meteo weather). Set `ANTHROPIC_API_KEY` to upgrade the same flow to real AI-generated answers — see below.

### Enabling real AI chat replies

By default the chatbot uses a rule-based responder (see `server/ai.js` → `ruleBasedReply`) so it works with zero configuration. To make it use a real LLM instead:

```bash
export ANTHROPIC_API_KEY=your-key-here
npm start
```

With the key set, `/api/chat` automatically calls the Anthropic API and falls back to the rule-based responder if the call fails for any reason.

### Why transport fares aren't live ticket prices

Real-time IRCTC/bus-operator ticket pricing needs a paid partner API, which this project doesn't have. Rather than fake realistic-looking numbers with nothing behind them, `estimateTransport()` in `server/ai.js`:

1. Geocodes the origin city for free via Open-Meteo's geocoding API (no key needed)
2. Calculates the **real** distance between origin and destination (haversine formula, padded ~15% for actual road/rail routing vs. straight-line)
3. Multiplies by realistic public per-km rates for AC sleeper bus (~₹2.2/km) and AC 3-tier train (~₹1.6/km + reservation fee)

So the numbers are grounded in real geography and real-world rate ranges — but they're still an estimate, and the UI says so explicitly next to every fare shown. If the origin city can't be geocoded, it falls back to a flagged mid-range distance assumption instead of failing silently.

Hotel prices/ratings are still sample/illustrative data (`server/data.js`); a "Check current real prices" link next to each hotel opens a real Google search for it, since there's no live hotel-pricing API wired in either.

### Why the advisory isn't live news

We intentionally did **not** wire the advisory badge to a live news/disaster feed. Hardcoding or auto-scraping "is X currently safe" claims risks being flat-out wrong or stale — which is worse than no claim at all for something safety-related. Instead, `status` in `server/data.js` is meant to be updated by whoever runs the site, using official sources (state tourism boards, government travel advisories) before publishing a change. If you want to automate this later, the safest approach is pulling from an official government advisory API/RSS feed (not general news search) and having a human review changes before they go live.

## What changed from the static mockup

- `server/index.js` — Express app. Serves the frontend AND a JSON API:
  - `GET /api/destinations` — summary list (name, image, region, tagline, budget range)
  - `GET /api/destinations/:id` — full detail (attractions, season, sample package)
  - `GET /api/packages` — every destination's sample package, flattened
  - `POST /api/contact` — accepts `{ name, email, message }`, logs it server-side
- `server/data.js` — the 12 destinations from your mockup, now with real
  attractions, budget ranges and a sample package each (sample/demo data, not
  live pricing — see note in the file).
- `public/index.html` — same design, but:
  - Destination cards are fetched from `/api/destinations` instead of hardcoded
  - Clicking a card opens the notice panel with real attractions/budget/package info
  - The **PACKAGE** nav button shows real packages instead of "No packages found"
  - The contact section now has a working form that POSTs to `/api/contact`

## Running it locally

```bash
npm install
npm start
```

Then open **http://localhost:3000** — the frontend and API are served from the
same Express app, so there's no separate frontend server or CORS setup needed.

## Project structure

```
wanderlust-app/
├── server/
│   ├── index.js       # Express app + API routes
│   └── data.js         # Destination + package sample data
├── public/
│   └── index.html      # Frontend (your original design, now API-driven)
├── package.json
└── .gitignore
```

## Pushing to GitHub

```bash
git init
git add -A
git commit -m "Wanderlust: HTML frontend + Express backend"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

## Deploying

Any Node host works (Render, Railway, Fly.io, a VPS). Vercel can also run this,
but it's built as a small long-running Express server rather than serverless
functions, so Render or Railway's free tiers are the simplest fit — connect
the GitHub repo, set the start command to `npm start`, and it'll pick up
`PORT` automatically.

## Notes on the data

Destination attractions, budgets and package prices in `server/data.js` are
hand-written sample data for the demo — not pulled from a live pricing API.
Swapping in real data later just means replacing the contents of that file
(or pointing the routes in `server/index.js` at a real database/API instead).
