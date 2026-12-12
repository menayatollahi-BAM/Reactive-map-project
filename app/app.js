// Calgary: What's in a Name (beta)
// Loads stories from data/<city>.json and real road shapes from
// data/<city>-roads.geojson (made once by scripts/build-roads.mjs).
(function () {
  'use strict';

  const CITY = 'calgary';
  const $ = (id) => document.getElementById(id);
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  const state = { entries: [], byId: new Map(), layers: new Map(), selected: null, map: null };

  async function load() {
    const res = await fetch(`data/${CITY}.json`);
    if (!res.ok) throw new Error('Could not load the stories.');
    const data = await res.json();
    let roads = null;
    try {
      const r = await fetch(`data/${CITY}-roads.geojson`);
      if (r.ok) roads = await r.json();
    } catch (_) { /* fall back to approximate lines */ }
    return { data, roads };
  }

  function makeMap(data) {
    const start = data.start || { center: data.center, zoom: 13 };
    const map = L.map('map', { zoomControl: false }).setView(start.center, start.zoom);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    const dark = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches;
    L.tileLayer(`https://{s}.basemaps.cartocdn.com/${dark ? 'dark_all' : 'light_all'}/{z}/{x}/{y}{r}.png`, {
      subdomains: 'abcd',
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
    }).addTo(map);
    const syncZoom = () => map.getContainer().classList.toggle('far', map.getZoom() < 14);
    map.on('zoomend', syncZoom);
    syncZoom();
    return map;
  }

  function roadStyle(on) {
    return { color: on ? css('--sel') : css('--road'), weight: on ? 8 : 5, opacity: on ? 1 : 0.85, lineCap: 'round', lineJoin: 'round' };
  }

  function addRoad(entry, feature) {
    let latlngs, approx = false;
    if (feature) {
      latlngs = feature.geometry.coordinates.map((line) => line.map(([lon, lat]) => [lat, lon]));
    } else {
      latlngs = [entry.approxPath];
      approx = true;
    }
    const line = L.polyline(latlngs, { ...roadStyle(false), dashArray: approx ? '8 10' : null, interactive: false });
    // A wide invisible line on top makes the road easy to tap on a phone.
    const hit = L.polyline(latlngs, { weight: 26, opacity: 0, color: '#000' });
    hit.on('click', () => select(entry.id));
    const group = L.layerGroup([line, hit]).addTo(state.map);
    state.layers.set(entry.id, { kind: 'road', line, hit, group, approx, bounds: line.getBounds() });
  }

  function pinIcon(entry, on) {
    const el = document.createElement('div');
    el.className = 'pin' + (on ? ' on' : '');
    const dot = document.createElement('span');
    dot.className = 'dot';
    const lbl = document.createElement('span');
    lbl.className = 'lbl';
    lbl.textContent = entry.title;
    el.append(dot, lbl);
    return L.divIcon({ className: '', html: el, iconSize: null, iconAnchor: [10, 10] });
  }

  function addPoint(entry) {
    const marker = L.marker(entry.location, { icon: pinIcon(entry, false), title: entry.title, keyboard: true, riseOnHover: true });
    marker.on('click', () => select(entry.id));
    marker.addTo(state.map);
    state.layers.set(entry.id, { kind: 'point', marker });
  }

  function highlight(id, on) {
    const l = state.layers.get(id);
    if (!l) return;
    if (l.kind === 'road') {
      l.line.setStyle(roadStyle(on));
      if (on) l.line.bringToFront(), l.hit.bringToFront();
    } else {
      l.marker.setIcon(pinIcon(state.byId.get(id), on));
      l.marker.setZIndexOffset(on ? 1000 : 0);
    }
  }

  function renderChips() {
    const nav = $('chips');
    const groups = [
      ['Downtown', state.entries.filter((e) => e.area === 'downtown' && e.type === 'point')],
      ['Main roads', state.entries.filter((e) => e.type === 'road')],
      ['More', state.entries.filter((e) => e.area !== 'downtown' && e.type === 'point')],
    ];
    for (const [label, list] of groups) {
      if (!list.length) continue;
      const sep = document.createElement('span');
      sep.className = 'sep';
      sep.textContent = label;
      nav.append(sep);
      for (const e of list) {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.id = e.id;
        b.textContent = e.title;
        b.addEventListener('click', () => select(e.id, { fly: true }));
        nav.append(b);
      }
    }
  }

  function showSheet(el, show) {
    el.hidden = !show;
  }

  function fillSheet(entry) {
    const layer = state.layers.get(entry.id);
    $('s-kind').textContent = entry.kind;
    $('s-title').textContent = entry.title;
    $('s-story').textContent = entry.story;
    $('s-why').textContent = entry.whyItMatters;
    $('s-note').hidden = !(layer && layer.approx);
    const src = $('s-sources');
    src.textContent = entry.sources.length > 1 ? 'Sources: ' : 'Source: ';
    entry.sources.forEach((url, i) => {
      if (i) src.append(', ');
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener';
      try { a.textContent = new URL(url).hostname.replace(/^www\./, ''); } catch (_) { a.textContent = url; }
      src.append(a);
    });
    $('toast').textContent = '';
  }

  function select(id, opts = {}) {
    const entry = state.byId.get(id);
    if (!entry) return;
    if (state.selected && state.selected !== id) highlight(state.selected, false);
    state.selected = id;
    highlight(id, true);
    for (const b of document.querySelectorAll('#chips button')) {
      const on = b.dataset.id === id;
      b.classList.toggle('on', on);
      if (on) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    }
    fillSheet(entry);
    showSheet($('about'), false);
    showSheet($('sheet'), true);
    if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
    if (opts.fly !== false) focusOn(id);
  }

  function focusOn(id) {
    const l = state.layers.get(id);
    const map = state.map;
    // Leave room for the story sheet at the bottom of a phone screen.
    const sheetH = window.innerWidth < 720 ? Math.min(window.innerHeight * 0.45, 340) : 0;
    if (l.kind === 'road') {
      map.flyToBounds(l.bounds, { paddingTopLeft: [24, 24], paddingBottomRight: [24, sheetH + 24], maxZoom: 15, duration: 0.8 });
    } else {
      const z = Math.max(map.getZoom(), 15);
      const pt = map.project(l.marker.getLatLng(), z).add([0, sheetH / 2]);
      map.flyTo(map.unproject(pt, z), z, { duration: 0.8 });
    }
  }

  function clear() {
    if (state.selected) highlight(state.selected, false);
    state.selected = null;
    for (const b of document.querySelectorAll('#chips button')) b.classList.remove('on');
    showSheet($('sheet'), false);
    history.replaceState(null, '', location.pathname + location.search);
  }

  function next() {
    const i = state.entries.findIndex((e) => e.id === state.selected);
    select(state.entries[(i + 1) % state.entries.length].id);
  }

  async function share() {
    const entry = state.byId.get(state.selected);
    if (!entry) return;
    const url = location.origin + location.pathname + '#' + entry.id;
    const toast = $('toast');
    try {
      if (navigator.share) {
        await navigator.share({ title: entry.title, text: `Why is it called ${entry.title}?`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.textContent = 'Link copied.';
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      toast.textContent = url;
    }
  }

  function fromHash() {
    const id = decodeURIComponent(location.hash.slice(1));
    if (id && state.byId.has(id) && id !== state.selected) select(id);
  }

  async function start() {
    try {
      const { data, roads } = await load();
      state.entries = data.entries;
      state.byId = new Map(data.entries.map((e) => [e.id, e]));
      document.title = `${data.city}: What's in a Name`;
      state.map = makeMap(data);
      const shapes = new Map((roads?.features || []).map((f) => [f.properties.id, f]));
      // Roads first, so the pins sit on top of them.
      for (const e of data.entries) if (e.type === 'road') addRoad(e, shapes.get(e.id));
      for (const e of data.entries) if (e.type === 'point') addPoint(e);
      renderChips();
      $('loading').hidden = true;
      fromHash();
    } catch (err) {
      $('loading').textContent = 'Sorry, the map could not load. Please try again.';
      console.error(err);
    }
  }

  $('close').addEventListener('click', clear);
  $('next').addEventListener('click', next);
  $('share').addEventListener('click', share);
  $('about-btn').addEventListener('click', () => { showSheet($('sheet'), false); showSheet($('about'), true); });
  $('about-close').addEventListener('click', () => showSheet($('about'), false));
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('about').hidden) showSheet($('about'), false);
    else if (state.selected) clear();
  });
  window.addEventListener('hashchange', fromHash);

  window.__app = { state, select, clear, next };
  start();
})();
