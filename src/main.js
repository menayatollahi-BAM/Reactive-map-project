import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './style.css';

// ---- City selection ---------------------------------------------------------
// One JSON (stories) + one optional GeoJSON (real geometry) per city in /data.
// ?city=<slug> picks the city; adding a city means adding data files only.
const params = new URLSearchParams(location.search);
const city = (params.get('city') || 'calgary').toLowerCase().replace(/[^a-z0-9-]/g, '');
const dataUrl = (ext) => new URL(`data/${city}.${ext}`, document.baseURI).href;

// Zoom levels below which labels are hidden to avoid clutter.
const ROAD_LABEL_MIN_ZOOM = 11;
const PIN_LABEL_MIN_ZOOM = 13;

const $ = (id) => document.getElementById(id);
const sheet = $('sheet');
const chips = $('chips');
const search = $('search');

const map = L.map('map', { zoomSnap: 0.5, zoomControl: true, attributionControl: true });
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
}).addTo(map);

/** @type {Map<string, {entry: object, shapes: L.Layer[], hit: L.Layer, bounds: L.LatLngBounds, chip: HTMLButtonElement}>} */
const features = new Map();
let selectedId = null;

init().catch((err) => {
  console.error(err);
  $('heading').textContent = 'Could not load this city';
  document.querySelector('.top p').textContent = String(err.message || err);
});

async function init() {
  const [data, geo] = await Promise.all([
    fetchJson(dataUrl('json')),
    fetchJson(dataUrl('geojson')).catch(() => null), // geometry is optional: fall back to approxPath
  ]);

  document.title = `${data.city}: What's in a Name`;
  $('heading').textContent = `${data.city}: What's in a Name`;
  map.setView(data.center, 11);

  const geomById = new Map();
  for (const f of geo?.features ?? []) geomById.set(f.properties.id, f);

  const all = L.featureGroup();
  for (const entry of data.entries) {
    const f = entry.type === 'road' ? addRoad(entry, geomById.get(entry.id)) : addPoint(entry, geomById.get(entry.id));
    if (!f) continue;
    f.chip = addChip(entry);
    features.set(entry.id, f);
    all.addLayer(L.rectangle(f.bounds));
  }
  if (all.getLayers().length) map.fitBounds(all.getBounds(), { padding: [20, 20] });

  updateLabelVisibility();
  map.on('zoomend', updateLabelVisibility);
  window.addEventListener('hashchange', () => selectFromHash(true));
  selectFromHash(true);
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} loading ${url}`);
  return res.json();
}

// ---- Drawing ----------------------------------------------------------------

function addRoad(entry, feature) {
  // Prefer real OSM geometry; fall back to the rough sketch path.
  const geometry = feature?.geometry ?? {
    type: 'LineString',
    coordinates: (entry.approxPath ?? []).map(([lat, lon]) => [lon, lat]),
  };
  if (!geometry.coordinates?.length) return null;

  const casing = L.geoJSON(geometry, { style: { className: 'road-casing', weight: 8, interactive: false } });
  const line = L.geoJSON(geometry, { style: { className: 'road', weight: 4, interactive: false } });
  // Wide invisible stroke on top so the road is easy to tap.
  const hit = L.geoJSON(geometry, { style: { className: 'hit', weight: 22, opacity: 0 } });

  [casing, line, hit].forEach((l) => l.addTo(map));
  hit.on('click', () => select(entry.id));

  const label = L.tooltip({ permanent: true, direction: 'center', className: 'lbl road-lbl', interactive: false })
    .setLatLng(labelPoint(geometry))
    .setContent(escapeHtml(entry.title.replace(/ Trail$/, '')));
  label.addTo(map);

  return { entry, shapes: [casing, line], hit, bounds: hit.getBounds() };
}

function addPoint(entry, feature) {
  const latlng = feature ? L.GeoJSON.coordsToLatLng(feature.geometry.coordinates) : entry.location && L.latLng(entry.location);
  if (!latlng) return null;

  const pin = L.circleMarker(latlng, { className: 'pin', radius: 8, weight: 2.5, fillOpacity: 1, interactive: false }).addTo(map);
  const hit = L.circleMarker(latlng, { className: 'hit', radius: 20, opacity: 0, fillOpacity: 0 }).addTo(map);
  hit.on('click', () => select(entry.id));
  hit.bindTooltip(escapeHtml(entry.title), { permanent: true, direction: 'right', offset: [12, 0], className: 'lbl pin-lbl' });

  return { entry, shapes: [pin], hit, bounds: L.latLngBounds(latlng, latlng) };
}

/** Middle vertex of the longest line, so the label sits on the road itself. */
function labelPoint(geometry) {
  const lines = geometry.type === 'MultiLineString' ? geometry.coordinates : [geometry.coordinates];
  const longest = lines.reduce((a, b) => (b.length > a.length ? b : a));
  return L.GeoJSON.coordsToLatLng(longest[Math.floor(longest.length / 2)]);
}

function updateLabelVisibility() {
  const z = map.getZoom();
  const el = map.getContainer();
  el.classList.toggle('hide-road-labels', z < ROAD_LABEL_MIN_ZOOM);
  el.classList.toggle('hide-pin-labels', z < PIN_LABEL_MIN_ZOOM);
}

// ---- Chips & search ---------------------------------------------------------

function addChip(entry) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = entry.title;
  b.dataset.id = entry.id;
  b.addEventListener('click', () => select(entry.id));
  chips.appendChild(b);
  return b;
}

const normalize = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

search.addEventListener('input', () => {
  const q = normalize(search.value.trim());
  let shown = 0;
  for (const { entry, chip } of features.values()) {
    const hay = normalize(`${entry.title} ${entry.kind} ${entry.osmName ?? ''} ${entry.story}`);
    chip.hidden = Boolean(q) && !hay.includes(q);
    if (!chip.hidden) shown++;
  }
  chips.querySelector('.empty')?.remove();
  if (!shown) {
    const p = document.createElement('span');
    p.className = 'empty';
    p.textContent = 'No matching names yet.';
    chips.appendChild(p);
  }
});

search.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const first = [...features.values()].find((f) => !f.chip.hidden);
  if (first) {
    select(first.entry.id);
    search.blur();
  }
});

// ---- Selection, card & URL hash --------------------------------------------

/** Select via the URL so every story has a shareable link (#barlow). */
function select(id) {
  if (location.hash.slice(1) === id) selectFromHash(true);
  else location.hash = id;
}

function selectFromHash(fly) {
  const id = decodeURIComponent(location.hash.slice(1));
  if (features.has(id)) show(id, fly);
  else if (selectedId) hide();
}

function show(id, fly) {
  const f = features.get(id);
  setHighlight(selectedId, false);
  selectedId = id;
  setHighlight(id, true);

  const { entry } = f;
  $('sheet-kind').textContent = entry.kind;
  $('sheet-title').textContent = entry.title;
  $('sheet-story').textContent = entry.story;
  $('sheet-why').textContent = entry.whyItMatters;
  const list = $('sheet-sources');
  list.replaceChildren(
    ...(entry.sources ?? []).map((url) => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = `Source: ${hostname(url)}`;
      li.appendChild(a);
      return li;
    }),
  );
  sheet.classList.add('open');
  sheet.setAttribute('aria-hidden', 'false');

  f.chip.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  if (fly) fitToFeature(f);
}

function hide() {
  setHighlight(selectedId, false);
  selectedId = null;
  sheet.classList.remove('open');
  sheet.setAttribute('aria-hidden', 'true');
  if (location.hash) history.pushState(null, '', location.pathname + location.search);
}

function setHighlight(id, on) {
  const f = id && features.get(id);
  if (!f) return;
  f.chip.classList.toggle('on', on);
  for (const layer of f.shapes) {
    forEachPath(layer, (el) => el.classList.toggle('sel', on));
    if (on) layer.bringToFront();
  }
  if (on) f.hit.bringToFront();
}

function forEachPath(layer, fn) {
  if (layer.eachLayer) layer.eachLayer((l) => forEachPath(l, fn));
  else if (layer.getElement?.()) fn(layer.getElement());
}

/** Fit the feature into the part of the map the card doesn't cover. */
function fitToFeature(f) {
  const wide = window.matchMedia('(min-width: 720px)').matches;
  const pad = wide
    ? { paddingTopLeft: [sheet.offsetWidth + 40, 30], paddingBottomRight: [30, 30] }
    : { paddingTopLeft: [20, 20], paddingBottomRight: [20, sheet.offsetHeight + 20] };
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) map.fitBounds(f.bounds, { ...pad, maxZoom: 15, animate: false });
  else map.flyToBounds(f.bounds, { ...pad, maxZoom: 15, duration: 0.6 });
}

$('close').addEventListener('click', hide);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && selectedId) hide();
});

// ---- Utils ------------------------------------------------------------------

function hostname(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
