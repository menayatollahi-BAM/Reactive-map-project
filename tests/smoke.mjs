// Quick checks without a real browser: the story data follows the content
// rules, the road-shape builder works, and the app wires stories to the map.
// Run with: npm test
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { toGeoJSON, buildQuery } from '../scripts/build-roads.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFile(path.join(root, p), 'utf8');
let passed = 0;
const ok = (name) => { passed++; console.log('ok -', name); };

// 1. Data rules (see CLAUDE.md, "Content rules")
const data = JSON.parse(await read('data/calgary.json'));
const ids = new Set();
for (const e of data.entries) {
  assert.ok(!ids.has(e.id), `duplicate id ${e.id}`);
  ids.add(e.id);
  assert.match(e.id, /^[a-z0-9-]+$/, `id ${e.id} must be lower-case letters, digits and hyphens`);
  for (const k of ['title', 'kind', 'story', 'whyItMatters']) assert.ok(e[k], `${e.id} is missing ${k}`);
  assert.ok(e.sources?.length, `${e.id} needs a source`);
  for (const s of e.sources) assert.match(s, /^https:\/\//, `${e.id} source must be https`);
  assert.ok(e.story.split(/\s+/).length <= 75, `${e.id} story is over ~70 words`);
  if (e.type === 'road') {
    assert.ok(e.osmName && e.approxPath?.length >= 2, `${e.id} road needs osmName and approxPath`);
  } else {
    assert.equal(e.type, 'point', `${e.id} type`);
    const [lat, lon] = e.location;
    const [s, w, n, east] = data.bbox;
    assert.ok(lat > s && lat < n && lon > w && lon < east, `${e.id} location is outside the city`);
  }
}
ok(`${data.entries.length} stories follow the content rules`);

// 2. Road-shape builder
const roads = data.entries.filter((e) => e.type === 'road');
const q = buildQuery(roads.map((e) => e.osmName), data.bbox);
assert.match(q, /Deerfoot Trail\|/);
const fake = {
  elements: [
    { type: 'way', tags: { name: 'Deerfoot Trail NE', highway: 'motorway' }, geometry: [{ lat: 51.1, lon: -114.03 }, { lat: 51.0500001, lon: -114.0400001 }, { lat: 51.0, lon: -114.05 }] },
    { type: 'way', tags: { name: 'Deerfoot Trail SE', highway: 'motorway' }, geometry: [{ lat: 51.0, lon: -114.05 }, { lat: 50.9, lon: -114.0 }] },
    { type: 'way', tags: { name: 'Some Other Road', highway: 'primary' }, geometry: [{ lat: 51, lon: -114 }, { lat: 51.1, lon: -114 }] },
  ],
};
const gj = toGeoJSON(fake, roads);
assert.equal(gj.features.length, 1);
assert.equal(gj.features[0].properties.id, 'deerfoot');
assert.equal(gj.features[0].geometry.coordinates.length, 2);
assert.equal(gj.features[0].geometry.coordinates[0].length, 2, 'straight segment simplified to its ends');
ok('road-shape builder groups OSM ways by story and simplifies them');

// 3. The app in a simulated browser
const html = (await read('index.html'))
  .replace(/<script src="https:\/\/unpkg[^>]*><\/script>/, '')
  .replace('<script src="app/app.js"></script>', '');
const dom = new JSDOM(html, { url: 'https://example.test/#eau-claire', pretendToBeVisual: true, runScripts: 'outside-only' });
const { window } = dom;
window.fetch = async (url) => {
  try {
    const body = await read(String(url));
    return { ok: true, json: async () => JSON.parse(body) };
  } catch {
    return { ok: false, json: async () => null };
  }
};
window.Element.prototype.scrollIntoView = () => {};
// jsdom has no SVG layout; give Leaflet the one method it checks for.
window.SVGSVGElement.prototype.createSVGRect = () => ({});
window.SVGElement.prototype.getBBox = () => ({ x: 0, y: 0, width: 0, height: 0 });
window.eval(await readFile(path.join(root, 'node_modules/leaflet/dist/leaflet-src.js'), 'utf8'));
window.eval(await read('app/app.js'));
for (let i = 0; i < 50 && !window.__app.state.map; i++) await new Promise((r) => setTimeout(r, 20));
await new Promise((r) => setTimeout(r, 50));
const { state } = window.__app;
const doc = window.document;
assert.ok(state.map, 'map was created');
assert.equal(state.layers.size, data.entries.length, 'every story is on the map');
assert.equal(doc.querySelectorAll('#chips button').length, data.entries.length, 'a chip for every story');
assert.ok(doc.getElementById('loading').hidden, 'loading message hidden');
ok('app puts every story on the map and in the chips');

assert.equal(state.selected, 'eau-claire', 'a #link opens that story');
assert.equal(doc.getElementById('s-title').textContent, 'Eau Claire');
assert.ok(!doc.getElementById('sheet').hidden, 'story sheet open');
ok('a shared #link opens its story');

doc.querySelector('#chips button[data-id="deerfoot"]').click();
assert.equal(state.selected, 'deerfoot');
assert.equal(window.location.hash, '#deerfoot');
assert.ok(doc.querySelector('#chips button[data-id="deerfoot"]').classList.contains('on'));
assert.match(doc.getElementById('s-sources').textContent, /dailyhive\.com/);
ok('tapping a chip opens the story and updates the link');

doc.getElementById('next').click();
const iDeer = data.entries.findIndex((e) => e.id === 'deerfoot');
assert.equal(state.selected, data.entries[iDeer + 1].id);
ok('"Next story" moves to the next story');

doc.getElementById('close').click();
assert.equal(state.selected, null);
assert.ok(doc.getElementById('sheet').hidden);
assert.equal(window.location.hash, '');
ok('closing the sheet clears the selection');

console.log(`\n${passed} checks passed`);
window.close();
