# Reactive-map-project

An interactive map that tells you **why places are called what they're called**. Tap a road, park or landmark to get a short history of its name. It starts with Calgary.

## The beta

- `index.html` + `app/` — the map app (Leaflet on a real OpenStreetMap base map). Works on phones.
- `data/calgary.json` — the stories, one JSON file per city.
- `data/calgary-roads.geojson` — real road shapes from OpenStreetMap, made by `npm run roads` (or at publish time, see below).
- `scripts/build-roads.mjs` — fetches those road shapes once from the Overpass API. The app never calls Overpass itself.
- `tests/smoke.mjs` — quick checks of the data and the app (`npm test`).
- `prototype/` — the first hand-drawn proof of concept, kept for reference.
- `CLAUDE.md` — project brief and next steps for Claude Code.

Beta scope: downtown places (Stephen Avenue, Prince's Island Park, Eau Claire, Fort Calgary, Mohkínstsis) and the main roads (Memorial Drive, Macleod, Deerfoot, Crowchild, Shaganappi, Barlow, Glenmore), plus Nose Hill.

Link straight to one story with its id, for example `…/#barlow`.

## Run it on your computer

```
npm install
npm run roads   # optional: saves real road shapes to data/calgary-roads.geojson
npm start       # then open the address it prints
```

Without the road file, roads show as dashed approximate lines.

## Publish it (GitHub Pages)

1. In the repo's **Settings > Pages**, set **Source** to **GitHub Actions** (one time only).
2. Every change to the `main` branch then runs `.github/workflows/pages.yml`, which checks the stories, fetches the road shapes if they aren't saved yet, and publishes the site at `https://<owner>.github.io/Reactive-map-project/`.

## Add a story

Add an entry to `data/calgary.json` (see the schema in `CLAUDE.md`). Every story needs a source. Roads need `osmName` (the name in OpenStreetMap, without the NE/NW/SE/SW ending); after adding a road, run `npm run roads` again or delete `data/calgary-roads.geojson` so it's rebuilt on publish.
