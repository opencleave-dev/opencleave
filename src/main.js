// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
import './style.css';
import { initUI } from './ui.js';
import { initCommandBar } from './cmd.js';
import { createSound } from './sound.js';

document.documentElement.classList.add('intro');
const $ = (id) => document.getElementById(id);

let scene = null, tonight = null;
let lat = 26.8467, lon = 80.9462, scrubMin = 0;
let astro = null, dayKey = '', lastSky = null, lastWeather = null, lastAir = null;
let pendingNamed = null, nextSunAt = 0;

const sound = createSound();

// ---------- time machine: any moment, any place, as a shareable link ----------
// ?t=2023-08-23T12:33:00Z&lat=..&lon=..&place=..&tz=..   (?sky=… from older links still works)
const tt = { at: null, started: 0, place: null };
const params = new URLSearchParams(location.search);
{
  const t = Date.parse(params.get('t') || params.get('sky') || '');
  if (!Number.isNaN(t)) {
    tt.at = t; tt.started = Date.now();
    const la = parseFloat(params.get('lat')), lo = parseFloat(params.get('lon'));
    if (Number.isFinite(la) && Number.isFinite(lo)) tt.place = { lat: la, lon: lo, name: params.get('place') || 'this place', tz: params.get('tz') || undefined };
  }
}
const ui = initUI({
  onWeather: (w) => { lastWeather = w; scene && scene.setWeather(w); sound.set({ wind: w.windKmh ?? 8, rain: w.rain, temp: w.temp ?? 20 }); },
  onCity: (la, lo) => { if (!tt.place) { lat = la; lon = lo; } scene && scene.setCity(la, lo); refreshDay(true); tonight && tonight.refresh(); },
  onQuality: (q) => scene && scene.setQuality(q),
  onAir: (pm) => { lastAir = pm; scene && scene.setAir(pm); },
  onScrub: (m) => { scrubMin = m; nextSunAt = 0; tickSky(); refreshDay(); },
});
const skyTime = () => new Date((tt.at ? tt.at + (Date.now() - tt.started) : Date.now()) + scrubMin * 60000);
const place = () => tt.place || { ...ui.getCity(), tz: ui.getCity().tz };
function applyPlace() { const p = place(); lat = p.lat; lon = p.lon; }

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
  lastSky = sky;
  ui.showNow(sky);
  scene && scene.setSky(sky);
  sound.set({ sunAlt: sky.sun.alt });
}
import('./astro.js').then((m) => {
  astro = m;
  if (pendingNamed) astro.setNamedStars(pendingNamed);
  applyPlace();
  refreshDay(true); tickSky();
  setInterval(() => { refreshDay(); tickSky(); }, 1000);
});

function notify(title, body) {
  try { if (Notification.permission === 'granted') new Notification(title, { body, icon: '/icon-192.png' }); } catch { /* not supported */ }
}
import('./tonight.js').then(({ initTonight }) => {
  tonight = initTonight({
    getScene: () => scene, getPlace: place, getTime: skyTime, getWeather: () => lastWeather, getAir: () => lastAir,
    isTimeTravel: () => !!tt.at, notify,
  });
});

function webglAvailable() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

if (webglAvailable()) {
  import('./scene/scene.js').then(({ createScene }) => {
    scene = createScene($('stage'), {
      onTier: (t) => ui.showTier(t),
      onNamedStars: (list) => { pendingNamed = list; astro && astro.setNamedStars(list); },
      onIdentify: identify,
    });
    ui.replay();
    if (tt.at) scene.setTimeTravel(true);
    refreshDay(true); tickSky();
    onScroll();
    requestAnimationFrame(() => document.documentElement.classList.add('ready'));
  });
} else {
  document.documentElement.classList.add('ready');
  ui.showTier('off (WebGL2 not available)');
  for (const id of ['tool-look', 'tool-card']) $(id).hidden = true;
}

// ---------- scroll → camera progress and active section ----------
const sections = [...document.querySelectorAll('main .panel')];
const railLinks = [...document.querySelectorAll('.rail a')];
// Sections can be taller than the screen (the sky section is), so the camera holds still while you read one
// and moves to the next view during the last screen-height of scrolling before the next section.
function onScroll() {
  const y = scrollY, h = innerHeight;
  let sec = 0;
  for (let i = 0; i < sections.length; i++) {
    const top = sections[i].offsetTop, next = sections[i + 1] ? sections[i + 1].offsetTop : Infinity;
    if (y < next || i === sections.length - 1) {
      sec = i + (sections[i + 1] ? Math.max(0, Math.min(1, (y - (next - h)) / h)) : 0);
      break;
    }
  }
  scene && scene.setProgress(sec / (sections.length - 1));
  const i = Math.round(sec);
  railLinks.forEach((a, k) => a.classList.toggle('on', k === i));
}
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);
onScroll();

// ---------- keyboard: "/" focuses search, 1–6 jump between sections ----------
addEventListener('keydown', (e) => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
  if (e.key === 'Escape' && looking) { exitLook(); return; }
  if (typing || e.metaKey || e.ctrlKey || e.altKey || looking || document.querySelector('dialog[open]')) return;
  if (e.key === '/') { e.preventDefault(); $('home').scrollIntoView(); $('q').focus({ preventScroll: true }); }
  const n = Number(e.key);
  if (n >= 1 && n <= sections.length) sections[n - 1].scrollIntoView();
});
const goSection = (i) => sections[i].scrollIntoView();

// ---------- dialogs ----------
for (const d of document.querySelectorAll('dialog')) {
  d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
}

// ---------- look around: stand in the open under the real sky ----------
let looking = false, orientOn = false;
const DIRS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const dirOf = (az) => DIRS[Math.round(az / 45) % 8];
function enterLook() {
  if (!scene) return;
  looking = true;
  document.body.classList.add('looking');
  $('look-ui').hidden = false;
  scene.setSkyMode(true);
  const touch = matchMedia('(pointer: coarse)').matches && 'DeviceOrientationEvent' in window;
  $('look-phone').hidden = !touch;
  if (matchMedia('(pointer: coarse)').matches) $('look-help').textContent = 'Drag to look around. Tap a label to learn about it.';
  $('look-card').hidden = true;
  $('look-exit').focus();
}
function exitLook() {
  looking = false;
  document.body.classList.remove('looking');
  $('look-ui').hidden = true;
  stopOrientation();
  scene && scene.setSkyMode(false);
}
function onOrient(e) {
  let alpha = e.alpha;
  if (e.webkitCompassHeading != null) alpha = 360 - e.webkitCompassHeading;
  if (alpha == null || e.beta == null) return;
  scene.setDeviceOrientation({ alpha, beta: e.beta, gamma: e.gamma, screen: screen.orientation?.angle || window.orientation || 0 });
}
async function startOrientation() {
  try {
    if (typeof DeviceOrientationEvent.requestPermission === 'function' && (await DeviceOrientationEvent.requestPermission()) !== 'granted') return;
  } catch { return; }
  orientOn = true;
  addEventListener('ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation', onOrient);
  $('look-phone').textContent = 'Stop phone motion';
  $('look-align').hidden = false;
  $('look-help').textContent = 'Hold your phone up to the sky. Compasses drift, so point at the Moon and tap Align to the Moon to correct it.';
}
function stopOrientation() {
  if (!orientOn) return;
  orientOn = false;
  removeEventListener('deviceorientationabsolute', onOrient); removeEventListener('deviceorientation', onOrient);
  scene && scene.setDeviceOrientation(null);
  $('look-phone').textContent = 'Use phone motion';
  $('look-align').hidden = true;
}
$('tool-look').addEventListener('click', enterLook);
$('look-exit').addEventListener('click', exitLook);
$('look-phone').addEventListener('click', () => (orientOn ? stopOrientation() : startOrientation()));
$('look-align').addEventListener('click', () => {
  const m = lastSky && lastSky.moon;
  if (!m || m.alt < 0) { $('look-help').textContent = 'The Moon is below the horizon, so there is nothing to align to right now.'; return; }
  scene.alignTo(m.alt, m.az);
  $('look-help').textContent = 'Aligned. The labels should now sit on the real sky.';
});
function identify(label) {
  const card = $('look-card');
  if (!label || !lastSky) { card.hidden = true; return; }
  const sky = lastSky;
  let text = label.name, extra = null;
  const pl = sky.planets.find((p) => p.name === label.name);
  const st = sky.stars.find((s) => s.name === label.name);
  if (label.name === 'Moon') {
    text = `The Moon: ${Math.round(sky.moon.fraction * 100)}% lit (${sky.moon.name.toLowerCase()}), ${Math.round(sky.moon.alt)}° up in the ${dirOf(sky.moon.az)}, ${Math.round(sky.moon.distKm).toLocaleString('en-IN')} km away.`;
    extra = Object.assign(document.createElement('button'), { className: 'ghost', type: 'button', textContent: 'Explore the Moon' });
    extra.addEventListener('click', openMoon);
  } else if (label.name === 'Sun') text = `The Sun, ${Math.round(sky.sun.alt)}° up in the ${dirOf(sky.sun.az)}. Never look straight at it.`;
  else if (pl) text = `${pl.name}, a planet: magnitude ${pl.mag.toFixed(1)}, ${Math.round(pl.alt)}° up in the ${dirOf(pl.az)}.`;
  else if (st) text = `${st.name}, a star: magnitude ${st.mag.toFixed(1)}, ${Math.round(st.alt)}° up in the ${dirOf(st.az)}.`;
  else if (label.kind === 'sat') text = `${label.name}, a space station moving fast across the sky. It shines by reflected sunlight.`;
  card.replaceChildren(document.createTextNode(text), ...(extra ? [' ', extra] : []));
  card.hidden = false;
}

// ---------- Moon explorer ----------
let moonView = null;
async function openMoon() {
  const dlg = $('moon-dlg');
  dlg.showModal();
  if (!moonView) {
    const { createMoonView } = await import('./moonview.js');
    moonView = createMoonView($('moon-canvas'), $('moon-labels'));
    const wrap = $('moon-sites');
    const home = Object.assign(document.createElement('button'), { className: 'ghost', type: 'button', textContent: 'As seen from Earth now' });
    home.addEventListener('click', () => { const g = moonView.setMoment(skyTime()).geo; moonView.flyTo(g.earth.lat, g.earth.lon, 4.2); });
    wrap.append(home);
    for (const s of moonView.sites.filter((x) => !x.feature)) {
      const b = Object.assign(document.createElement('button'), { className: 'ghost', type: 'button', textContent: s.name, title: s.note });
      b.addEventListener('click', () => { moonView.flyTo(s.lat, s.lon, 2.2); $('moon-facts').textContent = `${s.name}: ${s.note}`; });
      wrap.append(b);
    }
    addEventListener('resize', () => dlg.open && moonView.resize());
  }
  const { geo, illum } = moonView.setMoment(skyTime());
  const m = lastSky ? lastSky.moon : null;
  $('moon-facts').textContent = `${Math.round(illum.phase_fraction * 100)}% lit${m ? `, ${m.name.toLowerCase()}, ${Math.round(m.distKm).toLocaleString('en-IN')} km away` : ''}. `
    + `Libration turns ${Math.abs(geo.earth.lon).toFixed(1)}° of extra ${geo.earth.lon > 0 ? 'eastern' : 'western'} and ${Math.abs(geo.earth.lat).toFixed(1)}° of ${geo.earth.lat > 0 ? 'northern' : 'southern'} surface towards us. Drag to turn it; scroll to zoom.`;
  moonView.start();
}
$('moon-dlg').addEventListener('close', () => moonView && moonView.stop());
$('tool-moon').addEventListener('click', openMoon);

// ---------- time machine ----------
const fmtWhen = (d, tz) => new Intl.DateTimeFormat('en-IN', { timeZone: tz || undefined, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
function tzOffsetMin(date, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz || undefined, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(date).map((x) => [x.type, x.value]));
  return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - date.getTime()) / 60000;
}
const localToUtc = (str, tz) => { const guess = Date.parse(str + 'Z'); return guess - tzOffsetMin(new Date(guess), tz) * 60000; };
const utcToLocalInput = (ms, tz) => new Date(ms + tzOffsetMin(new Date(ms), tz) * 60000).toISOString().slice(0, 16);
let ttPick = null;
function setTimeTravel(at, where) {
  tt.at = at; tt.started = Date.now(); tt.place = where;
  scrubMin = 0; $('scrub').value = 0; $('scrub-live').hidden = true;
  applyPlace();
  if (scene) { scene.setTimeTravel(!!at); scene.setCity(lat, lon); }
  const url = new URL(location.href);
  for (const k of ['t', 'sky', 'lat', 'lon', 'place', 'tz']) url.searchParams.delete(k);
  if (at) {
    url.searchParams.set('t', new Date(at).toISOString());
    if (where) { url.searchParams.set('lat', where.lat.toFixed(4)); url.searchParams.set('lon', where.lon.toFixed(4)); url.searchParams.set('place', where.name); if (where.tz) url.searchParams.set('tz', where.tz); }
  }
  history.replaceState(null, '', url);
  nextSunAt = 0; refreshDay(true); tickSky(); tonight && tonight.refresh();
  if (!at && lastWeather && scene) scene.setWeather(lastWeather);
  showBanner();
}
function showBanner() {
  const b = $('tt-banner');
  b.hidden = !tt.at;
  if (tt.at) { const p = place(); $('tt-text').textContent = `Showing the sky on ${fmtWhen(new Date(tt.at), p.tz)} from ${p.name}.`; }
}
showBanner();
$('tt-exit').addEventListener('click', () => setTimeTravel(null, null));
$('tt-copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(location.href); $('tt-copy').textContent = 'Copied'; setTimeout(() => { $('tt-copy').textContent = 'Copy link'; }, 1600); } catch { /* clipboard blocked */ }
});
function openTimeMachine() {
  const p = place();
  ttPick = tt.place || null;
  $('tt-place').value = tt.place ? tt.place.name : '';
  $('tt-place').placeholder = `${ui.getCity().name} (your city); type another`;
  $('tt-when').value = utcToLocalInput(tt.at ? skyTime().getTime() : Date.now(), p.tz);
  $('tt-results').replaceChildren();
  $('tt-dlg').showModal();
}
$('tool-time').addEventListener('click', openTimeMachine);
let ttSearch = 0;
$('tt-place').addEventListener('input', () => {
  clearTimeout(ttSearch);
  const q = $('tt-place').value.trim();
  if (q.length < 2) { $('tt-results').replaceChildren(); ttPick = null; return; }
  ttSearch = setTimeout(async () => {
    try {
      const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=en&format=json`);
      const res = (await r.json()).results || [];
      $('tt-results').replaceChildren(...res.map((c) => {
        const b = Object.assign(document.createElement('button'), { type: 'button' });
        b.append(c.name, Object.assign(document.createElement('small'), { textContent: [c.admin1, c.country].filter(Boolean).join(', ') }));
        b.addEventListener('click', () => { ttPick = { lat: c.latitude, lon: c.longitude, name: c.name, tz: c.timezone }; $('tt-place').value = c.name; $('tt-results').replaceChildren(); });
        return Object.assign(document.createElement('li'), {}).appendChild(b).parentNode;
      }));
    } catch { /* offline */ }
  }, 300);
});
$('tt-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const where = ttPick || null;
  const tz = (where || ui.getCity()).tz;
  const at = localToUtc($('tt-when').value, tz);
  if (Number.isNaN(at)) return;
  $('tt-dlg').close();
  setTimeTravel(at, where);
  goSection(0);
});
for (const b of document.querySelectorAll('[data-preset]')) b.addEventListener('click', async () => {
  const tz = (ttPick || ui.getCity()).tz;
  const A = await import('astronomy-engine');
  const p = ttPick || ui.getCity();
  let at;
  switch (b.dataset.preset) {
    case 'chandrayaan': at = Date.parse('2023-08-23T18:03:00+05:30'); break;
    case 'geminids': at = localToUtc('2026-12-14T02:00', tz); break;
    case 'newyear': { const y = new Date().getUTCFullYear() + 1; at = localToUtc(`${y}-01-01T00:00`, tz); break; }
    case 'eclipse': {
      const obs = new A.Observer(p.lat, p.lon, 120), start = new Date();
      let le = A.SearchLunarEclipse(start);
      for (let i = 0; i < 12; i++) { const eq = A.Equator(A.Body.Moon, le.peak, obs, true, true); if (A.Horizon(le.peak, obs, eq.ra, eq.dec, 'normal').altitude > 5) break; le = A.NextLunarEclipse(le.peak); }
      let se = A.SearchLocalSolarEclipse(start, obs);
      for (let i = 0; i < 12 && se.peak.altitude < 5; i++) se = A.NextLocalSolarEclipse(se.peak.time, obs);
      at = Math.min(le.peak.date.getTime(), se.peak.time.date.getTime());
      break;
    }
  }
  $('tt-when').value = utcToLocalInput(at, tz);
});

// ---------- sky postcard ----------
$('tool-card').addEventListener('click', async () => {
  if (!scene || !lastSky) return;
  const { makePostcard } = await import('./postcard.js');
  $('tool-card').disabled = true;
  const { url: frame, labels } = await scene.captureSky();
  $('tool-card').disabled = false;
  const p = place(), s = lastSky, m = s.moon;
  const seen = s.planets.filter((x) => x.alt > 3 && s.sun.alt < -6).map((x) => x.name);
  const lines = [`Moon ${Math.round(m.fraction * 100)}% lit, ${m.name.toLowerCase()}${seen.length ? `. Planets in view: ${seen.join(', ')}` : ''}.`];
  const tithi = document.querySelector('#tn-panchang dd');
  if (tithi) lines.push(`Tithi: ${tithi.firstChild.textContent}. Sun ${Math.abs(Math.round(s.sun.alt))}° ${s.sun.alt >= 0 ? "up" : "below the horizon"}.`);
  const card = await makePostcard(frame, { place: `The sky over ${p.name}`, when: fmtWhen(skyTime(), p.tz), lines, labels });
  $('card-img').src = card.url;
  $('card-img').alt = `Postcard of the sky over ${p.name}`;
  $('card-save').href = card.url;
  const file = new File([card.blob], 'opencleave-sky.png', { type: 'image/png' });
  const canShare = navigator.canShare && navigator.canShare({ files: [file] });
  $('card-share').hidden = !canShare;
  $('card-share').onclick = () => navigator.share({ files: [file], title: `The sky over ${p.name}`, text: 'Made with opencleave.com' }).catch(() => {});
  $('card-dlg').showModal();
});

// ---------- ambient sound ----------
function soundLabel(on) { $('tool-sound').textContent = on ? 'Sound on' : 'Sound off'; $('tool-sound').setAttribute('aria-pressed', String(on)); }
$('tool-sound').addEventListener('click', async () => {
  const on = await sound.toggle();
  soundLabel(on);
  try { localStorage.setItem('oc.sound', JSON.stringify(on)); } catch { /* private mode */ }
});
try {
  if (JSON.parse(localStorage.getItem('oc.sound'))) {
    // browsers need a click before sound can start, so resume on the first one
    addEventListener('pointerdown', async () => soundLabel(await sound.toggle(true)), { once: true });
  }
} catch { /* ignore */ }

// ---------- Ctrl+K ----------
initCommandBar({
  startFocus: (m) => ui.startFocus(m),
  getLinks: ui.getLinks, getTasks: ui.getTasks, zones: ui.getZones,
  addTask: (t) => { ui.addTask(t); goSection(4); },
  goSection,
  // plain-language sky requests: "sky on 23 aug 2023", "next iss", "meteors", "moon", "panchang"
  understand(raw) {
    const q = raw.toLowerCase(), out = [];
    const on = q.match(/^(?:sky|stars)\s+(?:on|at|for)\s+(.+)$/);
    if (on) {
      const t = Date.parse(on[1].replace(/(\d)(st|nd|rd|th)\b/g, '$1'));
      if (!Number.isNaN(t)) {
        const d = new Date(t), ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        out.push({ label: `Show the sky on ${d.toDateString()} at 9 pm`, hint: 'Time machine', run: () => setTimeTravel(localToUtc(`${ymd}T21:00`, ui.getCity().tz), null) });
      }
    }
    if (/\b(iss|space station|tiangong|hubble|satellite)/.test(q)) out.push({ label: 'Next space-station passes', hint: 'Sky', run: () => { goSection(1); $('tn-iss').focus?.(); } });
    if (/meteor|shooting star|geminid|perseid/.test(q)) out.push({ label: 'Meteor watch', hint: 'Sky', run: () => { goSection(1); if ($('tn-watch').getAttribute('aria-pressed') !== 'true') $('tn-watch').click(); } });
    if (/\bmoon\b|chandrayaan|apollo/.test(q)) out.push({ label: 'Explore the Moon', hint: 'Sky', run: openMoon });
    if (/panchang|tithi|nakshatra/.test(q)) out.push({ label: 'Panchang for today', hint: 'Sky', run: () => goSection(1) });
    if (/eclipse|almanac|events|calendar/.test(q)) out.push({ label: 'Coming sky events', hint: 'Sky', run: () => { goSection(1); setTimeout(() => $('tn-events').scrollIntoView({ block: 'center' }), 500); } });
    if (/look|planetarium|360|around/.test(q)) out.push({ label: 'Look around the sky', hint: 'Sky', run: enterLook });
    return out;
  },
  actions: [
    { label: 'Look around the sky', hint: 'Sky', run: enterLook },
    { label: 'Explore the Moon', hint: 'Sky', run: openMoon },
    { label: 'Time machine', hint: 'Sky', run: openTimeMachine },
    { label: 'Sky postcard', hint: 'Sky', run: () => $('tool-card').click() },
    { label: 'Meteor watch', hint: 'Sky', run: () => { goSection(1); $('tn-watch').click(); } },
    { label: 'Ambient sound on or off', hint: 'Sky', run: () => $('tool-sound').click() },
    { label: 'Add sky events to my calendar', hint: 'Sky', run: () => $('tn-ics').click() },
    { label: 'Change weather city', hint: 'Weather', run: () => { goSection(2); setTimeout(() => $('wx-city').click(), 400); } },
    { label: 'Download backup', hint: 'World', run: () => $('backup-save').click() },
    { label: 'Restore from backup', hint: 'World', run: () => $('backup-load').click() },
    { label: 'Start a 25-minute focus', hint: 'Focus', run: () => ui.startFocus(25) },
    { label: 'Start a 50-minute focus', hint: 'Focus', run: () => ui.startFocus(50) },
    { label: 'Stop focus', hint: 'Focus', run: () => ui.stopFocus() },
    { label: 'Clear completed tasks', hint: 'Notes', run: () => ui.clearDone() },
    { label: 'Graphics: Auto', hint: 'Quality', run: () => setQuality('auto') },
    { label: 'Graphics: Ultra', hint: 'Quality', run: () => setQuality('ultra') },
    { label: 'Graphics: High', hint: 'Quality', run: () => setQuality('high') },
    { label: 'Graphics: Medium', hint: 'Quality', run: () => setQuality('medium') },
    { label: 'Graphics: Low', hint: 'Quality', run: () => setQuality('low') },
    { label: 'Sky: back to now', hint: 'Now', run: () => (tt.at ? setTimeTravel(null, null) : $('scrub-live').click()) },
  ],
});
function setQuality(q) { const s = $('quality'); s.value = q; s.dispatchEvent(new Event('change')); }

// ---------- installable app: offline cache (only on the real site) ----------
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
