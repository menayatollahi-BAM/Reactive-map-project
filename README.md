# Reactive-map-project

An interactive map that tells you **why places are called what they're called**. Tap a road, park or landmark to get a short history of its name. It starts with Calgary.

## Run it

```sh
npm install
npm run dev        # http://localhost:5173  (add ?city=<slug> for another city)
npm run build      # static site in dist/ — host on GitHub Pages, Netlify, etc.
```

Link to a single story with a hash, e.g. `/#barlow`.

## Data

- `data/<city>.json`: the stories (schema in `CLAUDE.md`). Adding a city means adding this file. No code changes are needed.
- `data/<city>.geojson`: real road shapes from OpenStreetMap, generated **once** (the app never calls Overpass):

  ```sh
  npm run fetch-geometry -- calgary
  ```

  Roads are matched by `osmName`, plus an optional quadrant suffix (`Barlow Trail NE`). If the GeoJSON or a road in it is missing, the app falls back to that entry's rough `approxPath`.

## Layout

- `index.html`, `src/`: the app (Vite + vanilla JS + Leaflet, OSM tiles)
- `scripts/fetch-geometry.mjs`: the one-off Overpass → GeoJSON fetch
- `prototype/`: the first proof of concept (hand-drawn SVG map)
- `CLAUDE.md`: project brief and next steps
