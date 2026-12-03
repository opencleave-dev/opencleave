// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
// The "Tonight's sky" section: a stargazing score from the real forecast, meteor showers, space-station passes,
// the Panchang and the coming sky events. Everything is computed in the browser for the chosen place and moment.
import * as A from 'astronomy-engine';
import { panchang, vara } from './sky/panchang.js';
import { activeShowers, almanac, toICS } from './sky/events.js';
import { loadSatellites, look, passes, ageDays } from './sky/sats.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const DIRS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const dir = (az) => DIRS[Math.round(az / 45) % 8];
const store = { get: (k, d) => { try { const v = localStorage.getItem('oc.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem('oc.' + k, JSON.stringify(v)); } catch { /* private mode */ } } };

export function initTonight({ getScene, getPlace, getTime, getWeather, getAir, isTimeTravel, notify }) {
  let sats = [], satsMeta = null, passList = [], passKey = '', almanacKey = '', events = [], showAll = false;
  let watch = false, remindTimer = 0;
  const fmtTime = (tz) => new Intl.DateTimeFormat('en-IN', { timeZone: tz || undefined, hour: '2-digit', minute: '2-digit', hour12: false });
  const fmtDay = (tz) => new Intl.DateTimeFormat('en-IN', { timeZone: tz || undefined, weekday: 'short', day: 'numeric', month: 'short' });
  const when = (d, tz) => `${fmtDay(tz).format(d)}, ${fmtTime(tz).format(d)}`;

  // ---------- orbital elements (refreshed by the site build every few hours) ----------
  fetch(new URL('data/sats.json', document.baseURI)).then((r) => r.ok ? r.json() : Promise.reject(r.status)).then((d) => {
    satsMeta = d; sats = loadSatellites(d); passKey = ''; tick(true);
  }).catch(() => { $('tn-iss').textContent = 'Orbit data is not available right now, so space-station passes cannot be shown.'; });

  // ---------- tonight's score from the hourly forecast ----------
  function score(now, place, w, pm25) {
    if (!w || !w.hourly || isTimeTravel()) return null;
    const obs = new A.Observer(place.lat, place.lon, 120);
    const offset = (w.utcOffset || 0) * 1000;
    const air = 1 - Math.min(0.4, Math.max(0, (pm25 ?? 20) - 15) / 250);
    const hours = [];
    for (let i = 0; i < w.hourly.time.length; i++) {
      const t = new Date(Date.parse(w.hourly.time[i] + 'Z') - offset);
      if (t < now - 3600000 || t > now.getTime() + 24 * 3600000) continue;
      const sunEq = A.Equator(A.Body.Sun, t, obs, true, true), sun = A.Horizon(t, obs, sunEq.ra, sunEq.dec, 'normal').altitude;
      if (sun > -12) continue;
      const mEq = A.Equator(A.Body.Moon, t, obs, true, true), moonAlt = A.Horizon(t, obs, mEq.ra, mEq.dec, 'normal').altitude;
      const frac = A.Illumination(A.Body.Moon, t).phase_fraction;
      const moon = moonAlt > 0 ? frac * Math.min(1, (moonAlt + 5) / 30) : 0;
      const cloud = (w.hourly.cloud_cover?.[i] ?? 50) / 100;
      hours.push({ t, cloud, moonAlt, frac, s: 100 * Math.pow(1 - cloud, 1.3) * (1 - 0.55 * moon) * air });
    }
    if (!hours.length) return null;
    // the best pair of consecutive hours
    let best = 0;
    for (let i = 0; i < hours.length; i++) {
      const v = (hours[i].s + (hours[i + 1]?.s ?? hours[i].s)) / 2;
      if (v > (hours[best].s + (hours[best + 1]?.s ?? hours[best].s)) / 2) best = i;
      hours[i].pair = v;
    }
    return { value: Math.round(hours[best].pair), best: hours[best], hours, air };
  }
  const WORD = [[80, 'Excellent'], [60, 'Good'], [40, 'Fair'], [20, 'Poor'], [-1, 'Not tonight']];

  function renderScore(sc, place, w, pm25) {
    const tz = place.tz;
    if (!sc) {
      $('tn-score').hidden = true;
      $('tn-verdict').textContent = isTimeTravel() ? 'The forecast only covers the coming week, so there is no cloud score for this moment.' : 'Waiting for the forecast…';
    } else {
      $('tn-score').hidden = false;
      $('tn-num').textContent = sc.value;
      const word = WORD.find(([m]) => sc.value >= m)[1];
      $('tn-word').textContent = word;
      $('tn-score').dataset.level = word.toLowerCase().replace(' ', '-');
      const b = sc.best;
      const moonBit = b.moonAlt > 0 ? `the Moon ${Math.round(b.frac * 100)}% lit and ${Math.round(b.moonAlt)}° up` : 'the Moon down';
      const airBit = pm25 > 55 ? ` Smoke and dust (PM2.5 ${Math.round(pm25)}) will hide the fainter stars.` : '';
      $('tn-verdict').textContent = sc.value < 20
        ? `Cloud is expected to cover the sky all night (${Math.round(b.cloud * 100)}% at best).${airBit}`
        : `Best around ${fmtTime(tz).format(b.t)}: ${Math.round(b.cloud * 100)}% cloud with ${moonBit}.${airBit}`;
    }
    const L = w && w.layers;
    $('tn-clouds').textContent = L && !isTimeTravel()
      ? `Cloud now: ${Math.round(L.low * 100)}% low, ${Math.round(L.mid * 100)}% middle, ${Math.round(L.high * 100)}% high. You can see them drifting in the sky above.`
      : '';
  }

  // ---------- meteors ----------
  function renderMeteors(now, place, skyNow, w, pm25) {
    const obs = new A.Observer(place.lat, place.lon, 120);
    const cloud = isTimeTravel() ? 0 : (w?.cloud ?? 0);
    const list = activeShowers(now, obs, { sunAlt: skyNow.sun.alt, moonAlt: skyNow.moon.alt, moonFraction: skyNow.moon.fraction, cloud, pm25: pm25 ?? 30 });
    const tz = place.tz, top = list[0];
    const dark = skyNow.sun.alt < -12;
    if (top && top.zhrNow >= 2) {
      const daysTo = (top.peak - now) / 86400000;
      const peakTxt = Math.abs(daysTo) < 1.5 ? `peaking ${when(top.peak, tz)}` : daysTo > 0 ? `peak on ${when(top.peak, tz)}` : `past its peak (${fmtDay(tz).format(top.peak)})`;
      const rate = !dark ? 'It is not dark enough to see meteors right now.'
        : top.radiant.alt <= 0 ? `Its radiant in the ${dir(top.radiant.az)} is below the horizon now; it rises later.`
          : `Expect about ${Math.max(1, Math.round(top.hourly))} an hour from a city sky like this, about ${Math.round(top.darkSite)} from a dark site.`;
      $('tn-meteors').textContent = `The ${top.name} are active, ${peakTxt}. ${rate} They come from ${top.parent}.`;
      $('tn-watch').hidden = false;
    } else {
      $('tn-meteors').textContent = `No major shower is active. ${dark ? 'A few random meteors still cross the sky each hour.' : ''} The next peaks are listed below.`;
      $('tn-watch').hidden = false;
    }
    // what the scene should show: the real rate, or a dark-site rate at 10× speed in meteor watch
    const scene = getScene();
    if (!scene) return;
    const sources = [];
    const vis = dark && !(cloud > 0.9);
    for (const s of list) {
      if (s.radiant.alt <= 0) continue;
      const perHour = watch ? s.darkSite * 10 : s.hourly;
      if (vis || watch) sources.push({ radiant: s.radiant, v: s.v, perSecond: perHour / 3600 * 0.5, bright: 1 });
    }
    const sporadic = watch ? 80 : vis ? 4 : 0;   // per hour
    if (sporadic) sources.push({ radiant: null, v: 40, perSecond: sporadic / 3600 * 0.5, bright: 0.7 });
    scene.setMeteors(sources);
    $('tn-watch').setAttribute('aria-pressed', String(watch));
    $('tn-watch').textContent = watch ? 'Meteor watch: dark-site rate at 10× speed (stop)' : 'Meteor watch';
  }
  $('tn-watch').addEventListener('click', () => {
    watch = !watch;
    if (watch) { const top = lastShowers(); getScene()?.burst(top ? top.radiant : null, top ? top.v : 40, 4); }
    tick(true);
  });
  let showersCache = [];
  const lastShowers = () => showersCache.find((s) => s.radiant.alt > 0);

  // ---------- space stations ----------
  function renderSats(now, place) {
    if (!sats.length) return;
    const obs = { lat: place.lat, lon: place.lon, h: 120 };
    // SGP4 drifts by kilometres per day away from the orbit's epoch; past three weeks the predictions are not worth showing
    const stale = sats.every((s) => Math.abs(ageDays(s, now)) > 21);
    if (stale) {
      getScene()?.setSats([]);
      $('tn-passes').replaceChildren(); $('tn-remind').hidden = true;
      $('tn-iss').textContent = isTimeTravel() ? 'Space-station passes are only predicted for the next few days, not for other dates.' : 'The stored orbits are too old to predict passes accurately. They refresh with the next site update.';
      return;
    }
    getScene()?.setSats(sats.map((s) => { const l = look(s, now, obs); return l && { name: s.name, ...l }; }).filter(Boolean));
    const key = `${place.lat.toFixed(2)},${place.lon.toFixed(2)},${Math.floor(now / 600000)}`;
    if (key === passKey) return;
    passKey = key;
    passList = [];
    for (const s of sats) for (const p of passes(s, now, obs, 72)) if (p.visible) passList.push({ sat: s, ...p });
    passList.sort((a, b) => a.visibleFrom - b.visibleFrom);
    const tz = place.tz, iss = sats.find((s) => s.name === 'ISS');
    const age = iss ? ageDays(iss, now) : 99;
    const ul = $('tn-passes'); ul.replaceChildren();
    const nowLook = iss && look(iss, now, obs);
    let head = '';
    if (nowLook && nowLook.alt > 0) head = `The ISS is above you right now, ${Math.round(nowLook.alt)}° up in the ${dir(nowLook.az)}${nowLook.sunlit && nowLook.sunAlt < -6 ? ', and you can see it' : ''}. `;
    if (!passList.length) {
      $('tn-iss').textContent = head + 'No visible passes of the ISS, Tiangong or Hubble in the next three days. They only show up in the dark while they are still in sunlight, which happens in runs of a week or two.';
    } else {
      const n = passList[0];
      $('tn-iss').textContent = head + `Next visible pass: ${n.sat.name}, ${when(n.visibleFrom, tz)}. It appears in the ${dir(n.startAz)}, climbs to ${Math.round(n.max.alt)}° and fades in the ${dir(n.endAz)}. Brightness about magnitude ${n.brightest.toFixed(1)}.`;
      for (const p of passList.slice(1, 5)) {
        ul.append(el('li', {}, el('b', { textContent: p.sat.name }), ` ${when(p.visibleFrom, tz)}, ${Math.round(p.max.alt)}° high, ${dir(p.startAz)} to ${dir(p.endAz)}, magnitude ${p.brightest.toFixed(1)}`));
      }
    }
    if (age > 7) $('tn-iss').textContent += ` These orbits are ${Math.round(age)} days old, so times may be a minute or two off.`;
    $('tn-remind').hidden = !passList.length || !('Notification' in window);
    scheduleReminder();
  }
  function scheduleReminder() {
    clearTimeout(remindTimer);
    if (!store.get('issRemind', false) || !passList.length) { $('tn-remind').textContent = 'Remind me 5 minutes before'; return; }
    $('tn-remind').textContent = 'Reminders on (while this page is open). Turn off';
    const n = passList.find((p) => p.visibleFrom - Date.now() > 4 * 60000);
    if (!n) return;
    const ms = n.visibleFrom - Date.now() - 5 * 60000;
    if (ms < 2 ** 31 - 1) remindTimer = setTimeout(() => notify(`${n.sat.name} in 5 minutes`, `Look ${dir(n.startAz)}. It climbs to ${Math.round(n.max.alt)}° and will be about magnitude ${n.brightest.toFixed(1)}.`), Math.max(0, ms));
  }
  $('tn-remind').addEventListener('click', async () => {
    const on = !store.get('issRemind', false);
    if (on && Notification.permission !== 'granted') { if ((await Notification.requestPermission()) !== 'granted') return; }
    store.set('issRemind', on);
    scheduleReminder();
  });

  // ---------- Panchang ----------
  let panKey = '';
  function renderPanchang(now, place, sunrise) {
    const key = Math.floor(now / 60000) + place.tz;
    if (key === panKey) return;
    panKey = key;
    const p = panchang(now, place.tz);
    const tz = place.tz, t = (d) => `until ${when(d, tz)}`;
    const dl = $('tn-panchang'); dl.replaceChildren();
    const row = (k, v, sub) => dl.append(el('div', {}, el('dt', { textContent: k }), el('dd', {}, v, sub ? el('small', { textContent: ' ' + sub }) : '')));
    row('Tithi', `${p.tithi.paksha} ${p.tithi.name}`, t(p.tithi.ends));
    row('Nakshatra', `${p.nakshatra.name} (pada ${p.nakshatra.pada})`, t(p.nakshatra.ends));
    row('Yoga', p.yoga.name, t(p.yoga.ends));
    row('Karana', p.karana.name, t(p.karana.ends));
    row('Vara', vara(now, sunrise, tz));
    row('Month', `${p.month.purnimanta} (purnimanta)`, `${p.month.amanta} (amanta)`);
    row('Samvat', `Vikram ${p.vikram}`, `Shaka ${p.shaka}`);
    row('Moon sign', p.moonRashi, `Sun in ${p.sunRashi}`);
    $('tn-pan-note').textContent = `Current values for ${place.name}, from the real Sun and Moon with the Lahiri ayanamsa (${p.ayanamsa.toFixed(2)}°). Printed panchangs list the tithi at sunrise, so they can differ for part of the day.`;
  }

  // ---------- almanac ----------
  function renderAlmanac(now, place) {
    const key = `${now.toDateString()}|${place.lat.toFixed(2)}|${place.lon.toFixed(2)}|${showAll}`;
    if (key === almanacKey) return;
    almanacKey = key;
    const run = () => {
      events = almanac(new Date(now.getTime() - 3600000), 366, new A.Observer(place.lat, place.lon, 120));
      const ul = $('tn-events'); ul.replaceChildren();
      const list = showAll ? events : events.filter((e) => e.kind !== 'moon' || /Full|New/.test(e.title)).slice(0, 7);
      for (const e of list) ul.append(el('li', { className: 'ev-' + e.kind }, el('time', { dateTime: e.date.toISOString(), textContent: when(e.date, place.tz) }), el('b', { textContent: e.title }), el('span', { textContent: e.detail })));
      $('tn-more').textContent = showAll ? 'Show fewer' : 'Show the next 12 months';
    };
    ('requestIdleCallback' in window) ? requestIdleCallback(run, { timeout: 1500 }) : setTimeout(run, 50);
  }
  $('tn-more').addEventListener('click', () => { showAll = !showAll; almanacKey = ''; tick(true); });
  $('tn-ics').addEventListener('click', () => {
    const place = getPlace();
    const blob = new Blob([toICS(events.filter((e) => e.kind !== 'moon' || /Full|New/.test(e.title)), place.name)], { type: 'text/calendar' });
    const a = el('a', { href: URL.createObjectURL(blob), download: 'opencleave-sky-events.ics' });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  // ---------- screen-reader summary, refreshed every 15 minutes ----------
  let srAt = 0;
  function summary(skyNow, sc, place) {
    if (Date.now() - srAt < 15 * 60000) return;
    srAt = Date.now();
    const m = skyNow.moon;
    const planets = skyNow.planets.filter((p) => p.alt > 5).map((p) => p.name);
    $('sky-sr').textContent = `Sky over ${place.name}: Sun ${skyNow.sun.alt > 0 ? `${Math.round(skyNow.sun.alt)}° up` : 'down'}. Moon ${Math.round(m.fraction * 100)}% lit, ${m.name.toLowerCase()}, ${m.alt > 0 ? `${Math.round(m.alt)}° up in the ${dir(m.az)}` : 'below the horizon'}.`
      + (planets.length ? ` Planets above the horizon: ${planets.join(', ')}.` : '') + (sc ? ` Tonight's stargazing score: ${sc.value} out of 100.` : '');
  }

  let lastFull = 0;
  function tick(force) {
    const now = getTime(), place = getPlace(), w = getWeather(), pm25 = getAir();
    const obs = new A.Observer(place.lat, place.lon, 120);
    const sky = (b) => { const e = A.Equator(b, now, obs, true, true); return A.Horizon(now, obs, e.ra, e.dec, 'normal'); };
    const sunH = sky(A.Body.Sun), moonH = sky(A.Body.Moon);
    const skyNow = { sun: { alt: sunH.altitude }, moon: { alt: moonH.altitude, az: moonH.azimuth, fraction: A.Illumination(A.Body.Moon, now).phase_fraction, name: '' },
      planets: ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].map((n) => ({ name: n, alt: sky(A.Body[n]).altitude })) };
    const ph = A.MoonPhase(now);
    skyNow.moon.name = ph < 7 || ph > 353 ? 'New moon' : ph < 83 ? 'Waxing crescent' : ph < 97 ? 'First quarter' : ph < 173 ? 'Waxing gibbous' : ph < 187 ? 'Full moon' : ph < 263 ? 'Waning gibbous' : ph < 277 ? 'Last quarter' : 'Waning crescent';
    renderSats(now, place);
    if (!force && Date.now() - lastFull < 30000) return;
    lastFull = Date.now();
    const sc = score(now, place, w, pm25);
    renderScore(sc, place, w, pm25);
    showersCache = activeShowers(now, obs, { sunAlt: sunH.altitude, moonAlt: moonH.altitude, moonFraction: skyNow.moon.fraction, cloud: w?.cloud ?? 0, pm25: pm25 ?? 30 });
    renderMeteors(now, place, skyNow, w, pm25);
    const rise = A.SearchRiseSet(A.Body.Sun, obs, +1, new Date(now.getTime() - 86400000), 1.2);
    renderPanchang(now, place, rise && rise.date < now ? rise.date : null);
    renderAlmanac(now, place);
    summary(skyNow, sc, place);
  }
  tick(true);
  setInterval(() => tick(false), 2000);
  return { refresh: () => { passKey = ''; almanacKey = ''; panKey = ''; srAt = 0; tick(true); }, get passes() { return passList; }, get satsMeta() { return satsMeta; } };
}
