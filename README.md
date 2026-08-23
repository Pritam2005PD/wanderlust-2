# Wanderlust

Your original single-page design (`public/index.html`), now backed by a real
Express server serving destination and package data as a JSON API.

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
