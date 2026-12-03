#!/usr/bin/env node
// Fetch real road geometry for one city from the Overpass API, once, and save
// it as data/<city>.geojson. The app never calls Overpass at runtime.
//
//   npm run fetch-geometry -- calgary
//
// Each road entry in data/<city>.json is matched by its `osmName`, allowing a
// trailing quadrant/direction suffix (Calgary tags "Barlow Trail NE", etc.).
// Ways are merged end-to-end into as few lines as possible and coordinates are
// rounded to 5 decimals (~1 m) to keep the file small.

import { readFile, writeFile } from 'node:fs/promises';

const OVERPASS_URL = process.env.OVERPASS_URL || 'https://overpass-api.de/api/interpreter';
const city = (process.argv[2] || 'calgary').toLowerCase();
const jsonPath = new URL(`../data/${city}.json`, import.meta.url);
const outPath = new URL(`../data/${city}.geojson`, import.meta.url);

// Highway values that are not the road itself (paths beside it, closed sections…).
const EXCLUDE_HIGHWAY = 'footway|cycleway|path|pedestrian|steps|service|track|bridleway|construction|proposed|abandoned|razed';
const SUFFIX = '( (N|S|E|W|NE|NW|SE|SW))?';

const data = JSON.parse(await readFile(jsonPath, 'utf8'));
const bbox = data.bbox ?? [data.center[0] - 0.3, data.center[1] - 0.45, data.center[0] + 0.3, data.center[1] + 0.45];
const roads = data.entries.filter((e) => e.type === 'road' && e.osmName);
if (!roads.length) {
  console.error(`No road entries with osmName in ${jsonPath.pathname}`);
  process.exit(1);
}

const reEscape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pattern = (name) => `^${reEscape(name)}${SUFFIX}$`;

const query = `[out:json][timeout:120];
(
${roads.map((r) => `  way["highway"]["highway"!~"^(${EXCLUDE_HIGHWAY})$"]["name"~"${pattern(r.osmName).replace(/"/g, '\\"')}"](${bbox.join(',')});`).join('\n')}
);
out geom;`;

console.log(`Querying Overpass for ${roads.length} roads in ${data.city}…`);
const res = await fetch(OVERPASS_URL, {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'reactive-map-project/geometry-fetch' },
  body: new URLSearchParams({ data: query }),
});
if (!res.ok) {
  console.error(`Overpass returned ${res.status}: ${(await res.text()).slice(0, 500)}`);
  process.exit(1);
}
const { elements } = await res.json();

const round = (n) => Math.round(n * 1e5) / 1e5;
const features = [];
for (const road of roads) {
  const re = new RegExp(pattern(road.osmName));
  const ways = elements.filter((el) => el.type === 'way' && re.test(el.tags?.name ?? ''));
  if (!ways.length) {
    console.warn(`  ! ${road.id}: no ways named "${road.osmName}" found — app will use approxPath`);
    continue;
  }
  const lines = mergeLines(ways.map((w) => w.geometry.map((p) => [round(p.lon), round(p.lat)])));
  const points = lines.reduce((n, l) => n + l.length, 0);
  console.log(`  ✓ ${road.id}: ${ways.length} ways → ${lines.length} lines, ${points} points`);
  features.push({
    type: 'Feature',
    properties: { id: road.id, osmName: road.osmName, wayIds: ways.map((w) => w.id).sort((a, b) => a - b) },
    geometry: { type: 'MultiLineString', coordinates: lines },
  });
}

const geojson = {
  type: 'FeatureCollection',
  attribution: '© OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright)',
  generated: new Date().toISOString(),
  features,
};
await writeFile(outPath, JSON.stringify(geojson) + '\n');
console.log(`Wrote ${outPath.pathname} (${features.length} features)`);

/** Greedily join lines that share an endpoint (reversing where needed). */
function mergeLines(lines) {
  const key = ([x, y]) => `${x},${y}`;
  const pool = lines.filter((l) => l.length > 1).map((l) => l.slice());
  const out = [];
  while (pool.length) {
    let line = pool.pop();
    let grew = true;
    while (grew) {
      grew = false;
      for (let i = 0; i < pool.length; i++) {
        const other = pool[i];
        const [hs, he] = [key(line[0]), key(line.at(-1))];
        const [os, oe] = [key(other[0]), key(other.at(-1))];
        if (he === os) line = line.concat(other.slice(1));
        else if (he === oe) line = line.concat(other.slice(0, -1).reverse());
        else if (hs === oe) line = other.concat(line.slice(1));
        else if (hs === os) line = other.slice().reverse().concat(line.slice(1));
        else continue;
        pool.splice(i, 1);
        grew = true;
        break;
      }
    }
    out.push(line);
  }
  return out;
}
