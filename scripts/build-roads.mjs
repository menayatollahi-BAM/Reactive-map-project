// Fetches the real shapes of the roads in data/<city>.json from OpenStreetMap
// (Overpass API) once, and saves them as data/<city>-roads.geojson.
// The app never calls Overpass itself; it only reads the saved file.
//
// Usage: node scripts/build-roads.mjs [city]   (default: calgary)

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
// Main road classes only, so side streets with the same name are left out.
const HIGHWAY = '^(motorway|trunk|primary|secondary|tertiary)$';

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function buildQuery(osmNames, bbox) {
  const names = osmNames.map(escapeRe).join('|');
  // Calgary names carry a quadrant suffix in OSM, e.g. "Deerfoot Trail NE".
  return `[out:json][timeout:120];
way["highway"~"${HIGHWAY}"]["name"~"^(${names})( (NE|NW|SE|SW))?$"](${bbox.join(',')});
out geom;`;
}

// Douglas-Peucker simplification on [lon, lat] points.
export function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  let max = 0, idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = segDist(pts[i], a, b);
    if (d > max) { max = d; idx = i; }
  }
  if (max <= tol) return [a, b];
  return [...simplify(pts.slice(0, idx + 1), tol).slice(0, -1), ...simplify(pts.slice(idx), tol)];
}
function segDist(p, a, b) {
  const [x, y] = p, [x1, y1] = a, [x2, y2] = b;
  const dx = x2 - x1, dy = y2 - y1;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / len)) : 0;
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
}

// Turns an Overpass "out geom" response into one MultiLineString per entry.
export function toGeoJSON(overpass, roadEntries) {
  const byName = new Map(roadEntries.map((e) => [e.osmName, e.id]));
  const lines = new Map(roadEntries.map((e) => [e.id, []]));
  for (const el of overpass.elements || []) {
    if (el.type !== 'way' || !el.geometry || !el.tags?.name) continue;
    const base = el.tags.name.replace(/ (NE|NW|SE|SW)$/, '');
    const id = byName.get(base);
    if (!id) continue;
    const coords = el.geometry.map((g) => [+g.lon.toFixed(5), +g.lat.toFixed(5)]);
    const simple = simplify(coords, 0.00004);
    if (simple.length >= 2) lines.get(id).push(simple);
  }
  const features = [];
  for (const [id, segs] of lines) {
    if (!segs.length) continue;
    features.push({ type: 'Feature', properties: { id }, geometry: { type: 'MultiLineString', coordinates: segs } });
  }
  return { type: 'FeatureCollection', features };
}

async function fetchOverpass(query) {
  let lastErr;
  for (const url of ENDPOINTS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'reactive-map-project/road-builder' },
          body: new URLSearchParams({ data: query }),
        });
        if (!res.ok) throw new Error(`${url} answered ${res.status}`);
        return await res.json();
      } catch (err) {
        lastErr = err;
        console.warn(`Overpass attempt failed: ${err.message}`);
        await new Promise((r) => setTimeout(r, 5000 * attempt));
      }
    }
  }
  throw lastErr;
}

async function main() {
  const city = process.argv[2] || 'calgary';
  const data = JSON.parse(await readFile(path.join(root, 'data', `${city}.json`), 'utf8'));
  const roads = data.entries.filter((e) => e.type === 'road' && e.osmName);
  if (!data.bbox) throw new Error(`data/${city}.json needs a "bbox": [south, west, north, east]`);
  const result = toGeoJSON(await fetchOverpass(buildQuery(roads.map((e) => e.osmName), data.bbox)), roads);
  const found = new Set(result.features.map((f) => f.properties.id));
  for (const e of roads) if (!found.has(e.id)) console.warn(`No road shape found for "${e.osmName}"`);
  const out = path.join(root, 'data', `${city}-roads.geojson`);
  await writeFile(out, JSON.stringify(result) + '\n');
  console.log(`Saved ${result.features.length} of ${roads.length} roads to ${path.relative(root, out)}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => { console.error(err.message); process.exit(1); });
}
