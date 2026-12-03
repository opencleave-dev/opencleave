// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
import './style.css';
import { initUI } from './ui.js';
import { initCommandBar } from './cmd.js';

document.documentElement.classList.add('intro');

let scene = null;
let lat = 26.8467, lon = 80.9462, scrubMin = 0;
let astro = null, dayKey = '';
let pendingNamed = null, nextSunAt = 0;

const ui = initUI({
  onWeather: (w) => scene && scene.setWeather(w),
  onCity: (la, lo) => { lat = la; lon = lo; scene && scene.setCity(la, lo); refreshDay(true); },
  onQuality: (q) => scene && scene.setQuality(q),
  onAir: (pm) => scene && scene.setAir(pm),
  onScrub: (m) => { scrubMin = m; nextSunAt = 0; tickSky(); refreshDay(); },
});

// ---------- the real sky: computed for the chosen city, fed to the page and the scene ----------
// ?sky=2026-12-24T20:00 previews the sky at another moment (for checking phases); normal visits use the real time.
const skyParam = Date.parse(new URLSearchParams(location.search).get('sky') || '');
const skyBase = Number.isNaN(skyParam) ? 0 : skyParam - Date.now();
const skyTime = () => new Date(Date.now() + skyBase + scrubMin * 60000);
function refreshDay(force) {
  if (!astro) return;
  const t = skyTime();
  const key = `${t.toDateString()}|${lat}|${lon}`;
  if (!force && key === dayKey) return;
  dayKey = key;
  const info = astro.dayInfo(t, lat, lon);
  ui.showDay(info);
  scene && scene.setPaths(info);
}
function tickSky() {
  if (!astro) return;
  const t = skyTime();
  if (Math.abs(t - nextSunAt) > 60000) { nextSunAt = t.getTime(); ui.setNextSun(astro.nextSunEvents(t, lat, lon)); }
  const sky = astro.skyAt(t, lat, lon);
  ui.showNow(sky);
  scene && scene.setSky(sky);
}
import('./astro.js').then((m) => {
  astro = m;
  if (pendingNamed) astro.setNamedStars(pendingNamed);
  const c = ui.getCity(); lat = c.lat; lon = c.lon;
  refreshDay(true); tickSky();
  setInterval(() => { refreshDay(); tickSky(); }, 1000);
});

function webglAvailable() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

if (webglAvailable()) {
  import('./scene/scene.js').then(({ createScene }) => {
    scene = createScene(document.getElementById('stage'), {
      onTier: (t) => ui.showTier(t),
      onNamedStars: (list) => { pendingNamed = list; astro && astro.setNamedStars(list); },
    });
    ui.replay();
    refreshDay(true); tickSky();
    onScroll();
    requestAnimationFrame(() => document.documentElement.classList.add('ready'));
  });
} else {
  document.documentElement.classList.add('ready');
  ui.showTier('off (WebGL2 not available)');
}

// ---------- scroll → camera progress and active section ----------
const sections = [...document.querySelectorAll('main .panel')];
const railLinks = [...document.querySelectorAll('.rail a')];
function onScroll() {
  const max = document.documentElement.scrollHeight - innerHeight;
  const p = max > 0 ? scrollY / max : 0;
  scene && scene.setProgress(p);
  const i = Math.round(p * (sections.length - 1));
  railLinks.forEach((a, k) => a.classList.toggle('on', k === i));
}
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);
onScroll();

// ---------- keyboard: "/" focuses search, 1–5 jump between sections ----------
addEventListener('keydown', (e) => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
  if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === '/') { e.preventDefault(); document.getElementById('home').scrollIntoView(); document.getElementById('q').focus({ preventScroll: true }); }
  const n = Number(e.key);
  if (n >= 1 && n <= sections.length) sections[n - 1].scrollIntoView();
});

// ---------- Ctrl+K ----------
const goSection = (i) => sections[i].scrollIntoView();
initCommandBar({
  startFocus: (m) => ui.startFocus(m),
  getLinks: ui.getLinks, getTasks: ui.getTasks, zones: ui.getZones,
  addTask: (t) => { ui.addTask(t); goSection(3); },
  goSection,
  actions: [
    { label: 'Change weather city', hint: 'Weather', run: () => { goSection(1); setTimeout(() => document.getElementById('wx-city').click(), 400); } },
    { label: 'Download backup', hint: 'World', run: () => document.getElementById('backup-save').click() },
    { label: 'Restore from backup', hint: 'World', run: () => document.getElementById('backup-load').click() },
    { label: 'Start a 25-minute focus', hint: 'Focus', run: () => ui.startFocus(25) },
    { label: 'Start a 50-minute focus', hint: 'Focus', run: () => ui.startFocus(50) },
    { label: 'Stop focus', hint: 'Focus', run: () => ui.stopFocus() },
    { label: 'Clear completed tasks', hint: 'Notes', run: () => ui.clearDone() },
    { label: 'Graphics: Auto', hint: 'Quality', run: () => setQuality('auto') },
    { label: 'Graphics: Ultra', hint: 'Quality', run: () => setQuality('ultra') },
    { label: 'Graphics: High', hint: 'Quality', run: () => setQuality('high') },
    { label: 'Graphics: Medium', hint: 'Quality', run: () => setQuality('medium') },
    { label: 'Graphics: Low', hint: 'Quality', run: () => setQuality('low') },
    { label: 'Sky: back to now', hint: 'Now', run: () => document.getElementById('scrub-live').click() },
  ],
});
function setQuality(q) { const s = document.getElementById('quality'); s.value = q; s.dispatchEvent(new Event('change')); }

// ---------- installable app: offline cache (only on the real site) ----------
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
