# Reactive Map Project — Claude Code handoff

## What this is
An interactive map where tapping a road, park, neighbourhood or landmark opens a short card explaining **why it's called that**: the history, the person it honours, or the idea behind it. It starts with Calgary and is designed to expand to other cities.

Each card has:
- **Title** and **kind** (Road, Park, Street, City name, Indigenous name, …)
- **Story**: 2–4 sentences on the name's origin
- **Why it matters**: one reflective line (the "philosophy" angle)
- **Sources**: at least one link

## Current state (beta, Dec 2026)
- The beta app is `index.html` + `app/app.js` + `app/style.css`: Leaflet 1.9.4 from unpkg (pinned, with SRI) on CARTO light/dark tiles, no build step, static-hostable.
- Stories: `data/calgary.json` (13 entries: downtown points with real coordinates, main roads). Points use `location`; roads use `osmName` and keep `approxPath` as a fallback.
- Road shapes: `scripts/build-roads.mjs` fetches them once from Overpass into `data/calgary-roads.geojson`. If that file is missing, the app draws `approxPath` as dashed lines and says so in the card. The publish workflow fetches the file when it is missing.
- UX: chips grouped Downtown / Main roads / More, bottom-sheet card (kind, title, story, why it matters, sources), Share (native share or copy link), Next story, `#id` links, About sheet with the Beta note.
- Tests: `npm test` checks the content rules, the road builder and the app in jsdom.
- Publishing: `.github/workflows/pages.yml` deploys to GitHub Pages on push to `main` (Pages source must be set to GitHub Actions once).
- `prototype/calgary-names.html` is the original hand-drawn proof of concept, kept for reference.

## Next steps
1. Save `data/calgary-roads.geojson` in the repo once it has been fetched, so publishing doesn't depend on Overpass.
2. More downtown and neighbourhood stories (each with a source).
3. "Stories near me" using geolocation.

## Later ideas (not yet scheduled)
- "Stories near me" using geolocation
- Indigenous-names layer (e.g. Mohkínstsis) and themed walking tours
- More cities: add `data/<city>.json` only, with no code changes
- Simple contribution flow for new entries

## Content rules
- Every entry needs a source. Where accounts disagree or the origin is unknown (e.g. Nose Hill), say so. Don't invent an origin.
- Keep stories short (≤ ~70 words) and plain. The "why it matters" line is one sentence.
- Use names and spellings that the relevant Nations use for Indigenous names, and cite a source.

## Data schema (`data/<city>.json`)
```json
{
  "city": "Calgary",
  "region": "Alberta, Canada",
  "center": [51.045, -114.07],
  "bbox": [south, west, north, east],
  "start": { "center": [lat, lon], "zoom": 14 },
  "entries": [
    {
      "id": "barlow",
      "title": "Barlow Trail",
      "kind": "Road",
      "type": "road | point",
      "osmName": "Barlow Trail",
      "approxPath": [[lat, lon], ...],
      "location": [lat, lon],
      "area": "downtown (optional, groups the chips)",
      "story": "...",
      "whyItMatters": "...",
      "sources": ["https://..."]
    }
  ]
}
```
Roads use `osmName` and `approxPath` (fallback line). Points use `location` (real coordinates). `bbox` limits the Overpass road search; `start` is the first view.
