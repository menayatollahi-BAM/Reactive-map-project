# Reactive Map Project — Claude Code handoff

## What this is
An interactive map where tapping a road, park, neighbourhood or landmark opens a short card explaining **why it's called that**: the history, the person it honours, or the idea behind it. It starts with Calgary and is designed to expand to other cities.

Each card has:
- **Title** and **kind** (Road, Park, Street, City name, Indigenous name, …)
- **Story**: 2–4 sentences on the name's origin
- **Why it matters**: one reflective line (the "philosophy" angle)
- **Sources**: at least one link

## Current state
- **App (milestone 1)**: Vite + vanilla JS + Leaflet in `index.html` / `src/`. It loads `data/<city>.json` (`?city=`, default `calgary`) plus an optional `data/<city>.geojson`, and draws roads and points on OSM tiles. Tapping opens the bottom-sheet card and highlights the feature. Chips, search and `#id` deep links are in. `npm run build` produces a static `dist/` (relative base; `data/` is copied in).
- **Road geometry**: `scripts/fetch-geometry.mjs` (`npm run fetch-geometry -- calgary`) queries Overpass once and writes `data/calgary.geojson`. **It hasn't been generated yet** because Overpass couldn't be reached from the build session. Until it is, roads fall back to the rough `approxPath`.
- **Points**: `location` values are real coordinates, checked against OSM tiles (Confluence Historic Site / Fort Calgary, the Bow–Elbow confluence, the centre of Nose Hill Park, and 8 Avenue SW between 1 and 2 Street).
- `prototype/calgary-names.html` is the first proof of concept (a hand-drawn SVG map). Use it as a reference for UX and tone.

## Next build (first milestone)
1. Scaffold a small web app (suggested: Vite + vanilla JS or React, **Leaflet** + OpenStreetMap tiles). Keep it static-hostable (GitHub Pages / Netlify).
2. Load stories from `data/<city>.json`, with one file per city.
3. Draw roads with their **real shapes**. Fetch geometry once with the Overpass API by `osmName` and save it as GeoJSON (for example, `data/calgary.geojson`). Don't call Overpass at runtime. Points use real coordinates.
4. Tapping a road or point opens the bottom-sheet card (match the prototype: mobile-first, title, story, italic "why it matters" line, source link). Highlight the selected feature.
5. Add search/chips to jump to an entry, and use a URL hash (`#barlow`) so a single story can be linked.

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
  "entries": [
    {
      "id": "barlow",
      "title": "Barlow Trail",
      "kind": "Road",
      "type": "road | point",
      "osmName": "Barlow Trail",
      "approxPath": [[lat, lon], ...],
      "location": [lat, lon],
      "story": "...",
      "whyItMatters": "...",
      "sources": ["https://..."]
    }
  ]
}
```
Roads use `osmName` and `approxPath`. Points use `location`.
