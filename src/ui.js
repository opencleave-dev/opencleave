// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
// Everything a visitor saves (links, tasks, notes, city, clocks) lives in their own browser's localStorage.

const store = {
  get(k, d) { try { const v = localStorage.getItem('oc.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('oc.' + k, JSON.stringify(v)); } catch { /* storage full or blocked */ } },
};
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  for (const k of kids) n.append(k);
  return n;
};

const DEFAULT_LINKS = [
  { name: 'Gmail', url: 'https://mail.google.com' },
  { name: 'Outlook', url: 'https://outlook.live.com' },
  { name: 'YouTube', url: 'https://www.youtube.com' },
  { name: 'GitHub', url: 'https://github.com' },
  { name: 'Claude', url: 'https://claude.ai' },
  { name: 'WhatsApp', url: 'https://web.whatsapp.com' },
  { name: 'LinkedIn', url: 'https://www.linkedin.com' },
  { name: 'Drive', url: 'https://drive.google.com' },
];
const DEFAULT_ZONES = ['Asia/Kolkata', 'Asia/Dubai', 'Europe/London', 'America/New_York', 'America/Los_Angeles', 'Asia/Tokyo'];
const DEFAULT_CITY = { name: 'Lucknow', country: 'India', lat: 26.8467, lon: 80.9462 };

// WMO weather codes → words, plus how they should change the hall
const WMO = {
  0: ['Clear sky', 0, 0], 1: ['Mostly clear', 0, 0.15], 2: ['Partly cloudy', 0, 0.4], 3: ['Overcast', 0, 0.9],
  45: ['Fog', 0, 0.8], 48: ['Freezing fog', 0, 0.8],
  51: ['Light drizzle', 0.35, 0.8], 53: ['Drizzle', 0.5, 0.85], 55: ['Heavy drizzle', 0.7, 0.9],
  56: ['Freezing drizzle', 0.5, 0.9], 57: ['Freezing drizzle', 0.7, 0.9],
  61: ['Light rain', 0.55, 0.85], 63: ['Rain', 0.8, 0.9], 65: ['Heavy rain', 1, 1],
  66: ['Freezing rain', 0.7, 0.9], 67: ['Freezing rain', 1, 1],
  71: ['Light snow', 0.3, 0.85], 73: ['Snow', 0.5, 0.9], 75: ['Heavy snow', 0.7, 1], 77: ['Snow grains', 0.3, 0.85],
  80: ['Light showers', 0.55, 0.7], 81: ['Showers', 0.8, 0.8], 82: ['Violent showers', 1, 1],
  85: ['Snow showers', 0.5, 0.85], 86: ['Heavy snow showers', 0.8, 1],
  95: ['Thunderstorm', 1, 1], 96: ['Thunderstorm with hail', 1, 1], 99: ['Thunderstorm with hail', 1, 1],
};

export function initUI({ onWeather, onCity, onQuality, onAir, onScrub }) {
  let nextSun = null;
  let lastWeather = null;
  let zonesReady = false;
  let lastAir = null;
  let city = store.get('city', DEFAULT_CITY);

  // ---------- clock, greeting, date ----------
  const fmtDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  function tick() {
    const d = new Date();
    const h = d.getHours();
    $('hh').textContent = String(h).padStart(2, '0');
    $('mm').textContent = String(d.getMinutes()).padStart(2, '0');
    $('ss').textContent = String(d.getSeconds()).padStart(2, '0');
    $('greeting').textContent = h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 22 ? 'Good evening' : 'Good night';
    $('date').textContent = fmtDate.format(d);
    if (zonesReady) renderZoneTimes(d);
  }
  tick();
  setTimeout(() => { tick(); setInterval(tick, 1000); }, 1000 - (Date.now() % 1000));

  // ---------- search ----------
  const engines = {
    google: 'https://www.google.com/search?q=',
    ddg: 'https://duckduckgo.com/?q=',
    bing: 'https://www.bing.com/search?q=',
    youtube: 'https://www.youtube.com/results?search_query=',
  };
  $('engine').value = store.get('engine', 'google');
  $('engine').addEventListener('change', (e) => store.set('engine', e.target.value));
  $('search').addEventListener('submit', (e) => {
    e.preventDefault();
    const q = $('q').value.trim();
    if (!q) return;
    if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(q) && !q.includes(' ')) { location.href = 'https://' + q; return; }
    location.href = engines[$('engine').value] + encodeURIComponent(q);
  });

  // ---------- weather ----------
  async function loadWeather() {
    $('wx-city').textContent = city.name;
    onCity(city.lat, city.lon);
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}`
      + '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,precipitation'
      + '&hourly=temperature_2m,precipitation_probability,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high&daily=weather_code,temperature_2m_max,temperature_2m_min'
      + '&timezone=auto&forecast_days=7';
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(r.status);
      const w = await r.json();
      if (w.timezone && city.tz !== w.timezone) { city.tz = w.timezone; store.set('city', city); }
      renderWeather(w);
    } catch {
      $('wx-cond').textContent = 'Forecast unavailable';
      $('wx-meta').textContent = 'Open-Meteo did not answer. It retries every 15 minutes.';
    }
  }
  function renderWeather(w) {
    const c = w.current;
    const [label, rain, cloud] = WMO[c.weather_code] || ['Unknown conditions', 0, 0.5];
    $('wx-temp').textContent = Math.round(c.temperature_2m) + '°';
    $('wx-cond').textContent = label;
    $('wx-meta').textContent = `Feels like ${Math.round(c.apparent_temperature)}°, humidity ${c.relative_humidity_2m}%, wind ${Math.round(c.wind_speed_10m)} km/h`;
    lastWeather = {
      rain, cloud: Math.max(cloud, (c.cloud_cover ?? 0) / 100 * 0.9),
      layers: { low: (c.cloud_cover_low ?? 0) / 100, mid: (c.cloud_cover_mid ?? 0) / 100, high: (c.cloud_cover_high ?? 0) / 100 },
      windKmh: c.wind_speed_10m, windFrom: c.wind_direction_10m, temp: c.temperature_2m, hourly: w.hourly, nowIso: c.time, utcOffset: w.utc_offset_seconds,
    };
    onWeather(lastWeather);

    // next 12 hours from the city's current hour
    const nowIdx = Math.max(0, w.hourly.time.findIndex((t) => t >= c.time.slice(0, 13)));
    const temps = w.hourly.temperature_2m.slice(nowIdx, nowIdx + 12);
    const probs = w.hourly.precipitation_probability.slice(nowIdx, nowIdx + 12);
    const lo = Math.min(...temps), hi = Math.max(...temps);
    const hours = $('wx-hours'); hours.replaceChildren();
    temps.forEach((t, i) => {
      const h = new Date(w.hourly.time[nowIdx + i]).getHours();
      const bar = el('span', { className: 'bar' });
      bar.style.height = (18 + ((t - lo) / Math.max(1, hi - lo)) * 62) + '%';
      const rainMark = el('span', { className: 'rain', title: `${probs[i]}% chance of rain` });
      rainMark.style.opacity = Math.min(1, (probs[i] || 0) / 60);
      hours.append(el('li', { title: `${Math.round(t)}° at ${h}:00, ${probs[i] ?? 0}% rain` },
        el('span', { className: 't', textContent: Math.round(t) + '°' }), bar, rainMark, el('span', { textContent: String(h).padStart(2, '0') })));
    });

    const days = $('wx-days'); days.replaceChildren();
    const wd = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
    w.daily.time.forEach((d, i) => {
      const name = i === 0 ? 'Today' : wd.format(new Date(d + 'T12:00'));
      const range = el('span', { className: 'range' });
      range.append(el('b', { textContent: Math.round(w.daily.temperature_2m_max[i]) + '°' }), ' / ' + Math.round(w.daily.temperature_2m_min[i]) + '°');
      days.append(el('li', {}, el('span', { textContent: name }), el('span', { textContent: (WMO[w.daily.weather_code[i]] || ['—'])[0] }), range));
    });
  }
  // ---------- air quality ----------
  const AQ = [[50, 'Good', 'good'], [100, 'Moderate', 'moderate'], [150, 'Unhealthy for sensitive groups', 'usg'],
    [200, 'Unhealthy', 'bad'], [300, 'Very unhealthy', 'vbad'], [Infinity, 'Hazardous', 'haz']];
  async function loadAir() {
    try {
      const r = await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${city.lat}&longitude=${city.lon}&current=us_aqi,pm2_5,pm10&timezone=auto`);
      if (!r.ok) throw new Error(r.status);
      const c = (await r.json()).current;
      if (c?.us_aqi == null) throw new Error('no data');
      const [, label, cls] = AQ.find(([max]) => c.us_aqi <= max);
      const badge = $('aq-badge');
      badge.textContent = Math.round(c.us_aqi);
      badge.className = 'aq-badge ' + cls;
      $('aq-text').textContent = `${label} air. PM2.5 ${Math.round(c.pm2_5)} µg/m³, PM10 ${Math.round(c.pm10)} µg/m³ (US AQI scale).`;
      $('aq').hidden = false;
      lastAir = c.pm2_5;
      onAir && onAir(c.pm2_5);
    } catch { $('aq').hidden = true; }
  }
  const refresh = () => { loadWeather(); loadAir(); };
  refresh();
  setInterval(refresh, 15 * 60 * 1000);

  // change city
  const wxForm = $('wx-form'), wxQ = $('wx-q'), results = $('wx-results');
  $('wx-city').addEventListener('click', () => { wxForm.hidden = !wxForm.hidden; if (!wxForm.hidden) wxQ.focus(); });
  wxForm.addEventListener('submit', (e) => e.preventDefault());
  let geoTimer;
  wxQ.addEventListener('input', () => {
    clearTimeout(geoTimer);
    const q = wxQ.value.trim();
    if (q.length < 2) { results.replaceChildren(); return; }
    geoTimer = setTimeout(async () => {
      try {
        const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`);
        const j = await r.json();
        results.replaceChildren();
        if (!j.results?.length) { results.append(el('li', { className: 'muted', textContent: `No city called “${q}”. Check the spelling or try a larger nearby city.` })); return; }
        for (const c of j.results) {
          const b = el('button', { type: 'button' }, c.name, el('small', { textContent: [c.admin1, c.country].filter(Boolean).join(', ') }));
          b.addEventListener('click', () => setCity({ name: c.name, country: c.country, lat: c.latitude, lon: c.longitude }));
          results.append(el('li', {}, b));
        }
      } catch { results.replaceChildren(el('li', { className: 'err', textContent: 'City search is offline. Try again in a minute.' })); }
    }, 250);
  });
  $('wx-geo').addEventListener('click', () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (p) => setCity({ name: 'your location', lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3) }),
      () => results.replaceChildren(el('li', { className: 'err', textContent: 'Location was blocked. Type a city instead.' })),
    );
  });
  function setCity(c) {
    city = c; store.set('city', c);
    wxForm.hidden = true; wxQ.value = ''; results.replaceChildren();
    refresh();
  }

  // ---------- links ----------
  let links = store.get('links', DEFAULT_LINKS);
  const grid = $('link-grid');
  function renderLinks() {
    grid.replaceChildren();
    links.forEach((l, i) => {
      const a = el('a', { href: l.url, rel: 'noopener' }, el('span', { className: 'mono', textContent: l.name.slice(0, 1).toUpperCase(), ariaHidden: 'true' }), l.name);
      const x = el('button', { className: 'remove', type: 'button', textContent: '×', ariaLabel: `Remove ${l.name}` });
      x.addEventListener('click', () => { links.splice(i, 1); store.set('links', links); renderLinks(); });
      grid.append(el('li', {}, a, x));
    });
  }
  renderLinks();
  $('links-edit').addEventListener('click', (e) => {
    const on = grid.classList.toggle('editing');
    e.currentTarget.setAttribute('aria-pressed', on);
    e.currentTarget.textContent = on ? 'Done' : 'Edit';
    $('link-form').hidden = !on;
  });
  $('link-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('link-name').value.trim();
    let url = $('link-url').value.trim();
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    try { new URL(url); } catch { $('link-err').textContent = 'That address is not a valid web address. Try something like example.com.'; return; }
    if (!name) { $('link-err').textContent = 'Give the link a name.'; return; }
    $('link-err').textContent = '';
    links.push({ name, url }); store.set('links', links); renderLinks();
    e.target.reset();
  });
  for (const id of ['link-name', 'link-url']) $(id).addEventListener('input', () => { $('link-err').textContent = ''; });

  // ---------- tasks and scratchpad ----------
  let tasks = store.get('tasks', []);
  const list = $('tasks');
  function renderTasks() {
    list.replaceChildren();
    tasks.forEach((t, i) => {
      const cb = el('input', { type: 'checkbox', checked: t.done, ariaLabel: `Mark “${t.text}” done` });
      cb.addEventListener('change', () => { t.done = cb.checked; store.set('tasks', tasks); renderTasks(); });
      const del = el('button', { className: 'del', type: 'button', textContent: 'Delete', ariaLabel: `Delete “${t.text}”` });
      del.addEventListener('click', () => { tasks.splice(i, 1); store.set('tasks', tasks); renderTasks(); });
      list.append(el('li', { className: t.done ? 'done' : '' }, cb, el('span', { className: 'txt', textContent: t.text }), del));
    });
    $('tasks-empty').hidden = tasks.length > 0;
    const clr = document.getElementById('tasks-clear'); if (clr) clr.hidden = !tasks.some((t) => t.done);
  }
  renderTasks();
  $('task-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('task-in').value.trim();
    if (!v) return;
    tasks.unshift({ text: v, done: false }); store.set('tasks', tasks); renderTasks();
    $('task-in').value = '';
  });
  const pad = $('pad');
  pad.value = store.get('pad', '');
  let padTimer;
  pad.addEventListener('input', () => { clearTimeout(padTimer); padTimer = setTimeout(() => store.set('pad', pad.value), 300); });

  // ---------- world clocks ----------
  let zones = store.get('zones', DEFAULT_ZONES);
  const zoneList = $('zones');
  const zoneFmt = new Map();
  const fmtFor = (z) => {
    if (!zoneFmt.has(z)) zoneFmt.set(z, new Intl.DateTimeFormat(undefined, { timeZone: z, hour: '2-digit', minute: '2-digit', hour12: false }));
    return zoneFmt.get(z);
  };
  function offsetLabel(z, d) {
    const local = new Date(d.toLocaleString('en-US'));
    const there = new Date(d.toLocaleString('en-US', { timeZone: z }));
    const diff = Math.round((there - local) / 60000);
    if (diff === 0) return 'same time';
    const h = Math.trunc(diff / 60), m = Math.abs(diff % 60);
    return `${diff > 0 ? '+' : '−'}${Math.abs(h)}${m ? ':' + String(m).padStart(2, '0') : ''}h`;
  }
  function renderZones() {
    zoneList.replaceChildren();
    zones.forEach((z, i) => {
      const parts = z.split('/');
      const cityName = parts[parts.length - 1].replace(/_/g, ' ');
      const x = el('button', { className: 'x', type: 'button', textContent: 'Remove', ariaLabel: `Remove ${cityName}` });
      x.addEventListener('click', () => { zones.splice(i, 1); store.set('zones', zones); renderZones(); });
      const li = el('li', {},
        el('span', { className: 'city' }, cityName, el('small', { textContent: parts[0] })),
        el('span', { className: 'time' }), el('span', { className: 'off' }), x);
      li.dataset.z = z;
      zoneList.append(li);
    });
    renderZoneTimes(new Date());
  }
  function renderZoneTimes(d) {
    for (const li of zoneList.children) {
      const z = li.dataset.z;
      li.querySelector('.time').textContent = fmtFor(z).format(d);
      if (d.getSeconds() === 0 || !li.querySelector('.off').textContent) li.querySelector('.off').textContent = offsetLabel(z, d);
    }
  }
  renderZones();
  zonesReady = true;
  const allZones = (Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : []);
  $('tz-list').append(...allZones.map((z) => el('option', { value: z })));
  $('tz-edit').addEventListener('click', (e) => {
    const on = zoneList.classList.toggle('editing');
    e.currentTarget.setAttribute('aria-pressed', on);
    e.currentTarget.textContent = on ? 'Done' : 'Edit';
    $('tz-form').hidden = !on;
  });
  $('tz-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = $('tz-in').value.trim();
    const match = allZones.find((z) => z.toLowerCase() === raw.toLowerCase())
      || allZones.find((z) => z.toLowerCase().endsWith('/' + raw.toLowerCase().replace(/ /g, '_')));
    if (!match) { $('tz-err').textContent = `No time zone matches “${raw}”. Pick one from the list, like Europe/Paris.`; return; }
    if (zones.includes(match)) { $('tz-err').textContent = `${match} is already on the list.`; return; }
    $('tz-err').textContent = '';
    zones.push(match); store.set('zones', zones); renderZones();
    $('tz-in').value = '';
  });
  $('tz-in').addEventListener('input', () => { $('tz-err').textContent = ''; });

  // ---------- graphics quality ----------
  const q = store.get('quality', 'auto');
  $('quality').value = q;
  $('quality').addEventListener('change', (e) => { store.set('quality', e.target.value); onQuality(e.target.value); });

  // ---------- sky readout and time slider ----------
  const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  const dir = (az) => COMPASS[Math.round(az / 45) % 8];
  const timeFmt = () => new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: city.tz || undefined });
  const dayFmt = () => new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', timeZone: city.tz || undefined });
  let scrubMin = 0;
  function showDay(info) {
    const f = timeFmt();
    $('sky-rise').textContent = info.sunrise ? f.format(info.sunrise) : 'none';
    $('sky-set').textContent = info.sunset ? f.format(info.sunset) : 'none';
    if (info.sunrise && info.sunset && info.sunset > info.sunrise) {
      const mins = Math.round((info.sunset - info.sunrise) / 60000);
      $('sky-len').textContent = `${Math.floor(mins / 60)} h ${mins % 60} min`;
    } else $('sky-len').textContent = '--';
    const next = info.nextFull && (!info.nextNew || info.nextFull < info.nextNew) ? ['Full moon', info.nextFull] : ['New moon', info.nextNew];
    $('sky-moon').dataset.next = next[1] ? `${next[0]} on ${dayFmt().format(next[1])}` : '';
  }
  function showNow(sky) {
    const m = sky.moon, s = sky.sun;
    $('sky-moon-name').textContent = m.name;
    $('sky-moon').textContent = `${Math.round(m.fraction * 100)}% lit` + ($('sky-moon').dataset.next ? `, ${$('sky-moon').dataset.next.charAt(0).toLowerCase() + $('sky-moon').dataset.next.slice(1)}` : '');
    const body = (name, b) => b.alt > 0 ? `The ${name} is ${Math.round(b.alt)}° up in the ${dir(b.az)}.` : `The ${name} is below the horizon.`;
    const when = scrubMin ? `At ${timeFmt().format(sky.date)}: ` : '';
    let count = '';
    if (nextSun) {
      const up = s.alt > -0.83;
      const target = up ? nextSun.set : nextSun.rise;
      if (target) {
        const mins = Math.max(0, Math.round((target - sky.date) / 60000));
        count = ` ${up ? 'Sunset' : 'Sunrise'} in ${mins >= 60 ? `${Math.floor(mins / 60)}\u00a0h ` : ''}${mins % 60}\u00a0min.`;
      }
    }
    const seen = (sky.planets || []).filter((p) => p.alt > 3 && s.alt < (p.name === 'Venus' ? -3 : p.mag < -1.5 ? -5 : -8)).map((p) => p.name);
    const planets = seen.length ? ` Visible now: ${seen.join(', ')}.` : '';
    $('sky-now').textContent = when + body('Sun', s) + ' ' + body('Moon', m) + count + planets;
  }
  const scrub = $('scrub');
  scrub.addEventListener('input', () => {
    scrubMin = Number(scrub.value);
    $('scrub-live').hidden = scrubMin === 0;
    onScrub && onScrub(scrubMin);
  });
  $('scrub-live').addEventListener('click', () => { scrub.value = 0; scrub.dispatchEvent(new Event('input')); });

  // ---------- backup and restore ----------
  $('backup-save').addEventListener('click', () => {
    const data = {};
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('oc.')) data[k] = localStorage.getItem(k); } } catch { /* blocked */ }
    const blob = new Blob([JSON.stringify({ app: 'opencleave', version: 1, saved: new Date().toISOString(), data }, null, 2)], { type: 'application/json' });
    const a = el('a', { href: URL.createObjectURL(blob), download: `opencleave-backup-${new Date().toISOString().slice(0, 10)}.json` });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    $('backup-msg').textContent = 'Backup downloaded. Keep it somewhere safe; it holds your links, tasks, notes, city and clocks.';
  });
  $('backup-load').addEventListener('click', () => $('backup-file').click());
  $('backup-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const j = JSON.parse(await file.text());
      if (j.app !== 'opencleave' || typeof j.data !== 'object') throw new Error('not ours');
      const keys = Object.keys(j.data).filter((k) => k.startsWith('oc.'));
      for (const k of keys) localStorage.setItem(k, j.data[k]);
      $('backup-msg').textContent = `Restored ${keys.length} items. Reloading…`;
      setTimeout(() => location.reload(), 800);
    } catch {
      $('backup-msg').textContent = 'That file is not an opencleave backup. Choose a file named opencleave-backup-….json.';
    }
    e.target.value = '';
  });

  // ---------- focus timer ----------
  const chime = () => {
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      [523.25, 659.25, 783.99].forEach((f, i) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, ac.currentTime + i * 0.18);
        g.gain.exponentialRampToValueAtTime(0.18, ac.currentTime + i * 0.18 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + i * 0.18 + 1.6);
        o.connect(g).connect(ac.destination); o.start(ac.currentTime + i * 0.18); o.stop(ac.currentTime + i * 0.18 + 1.7);
      });
    } catch { /* audio blocked */ }
  };
  const today = () => new Date().toDateString();
  function focusCount() {
    const c = store.get('focusDone', { day: today(), n: 0 });
    return c.day === today() ? c.n : 0;
  }
  function renderFocus() {
    const f = store.get('focus', null);
    const n = focusCount();
    $('focus-count').textContent = n ? `${n} focus session${n > 1 ? 's' : ''} today` : '';
    if (!f) { $('focus-start').hidden = false; $('focus-stop').hidden = true; $('focus-state').textContent = ''; return; }
    const left = Math.max(0, Math.round((f.end - Date.now()) / 1000));
    if (left === 0) {
      store.set('focus', null);
      store.set('focusDone', { day: today(), n: focusCount() + 1 });
      chime();
      try { if (Notification.permission === 'granted') new Notification('Focus session complete', { body: `${f.minutes} minutes done. Take a short break.`, icon: '/icon-192.png' }); } catch { /* no notifications */ }
      $('focus-state').textContent = 'Session complete. Take a short break.';
      $('focus-start').hidden = false; $('focus-stop').hidden = true;
      setTimeout(() => { if (!store.get('focus', null)) $('focus-state').textContent = ''; }, 60000);
      $('focus-count').textContent = `${focusCount()} focus session${focusCount() > 1 ? 's' : ''} today`;
      return;
    }
    $('focus-start').hidden = true; $('focus-stop').hidden = false;
    $('focus-state').textContent = `Focus: ${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')} left`;
  }
  function startFocus(minutes = 25) {
    minutes = Math.max(1, Math.min(180, Math.round(minutes)));
    store.set('focus', { end: Date.now() + minutes * 60000, minutes });
    try { if (Notification.permission === 'default') Notification.requestPermission(); } catch { /* unsupported */ }
    renderFocus();
  }
  function stopFocus() { store.set('focus', null); renderFocus(); }
  $('focus-start').addEventListener('click', () => startFocus(25));
  $('focus-stop').addEventListener('click', stopFocus);
  renderFocus();
  setInterval(renderFocus, 1000);

  // ---------- clear completed tasks ----------
  $('tasks-clear').addEventListener('click', () => { tasks = tasks.filter((t) => !t.done); store.set('tasks', tasks); renderTasks(); });

  return {
    startFocus, stopFocus,
    setNextSun(ev) { nextSun = ev; },
    clearDone() { $('tasks-clear').click(); },
    getCity: () => city,
    getLinks: () => links,
    getTasks: () => tasks,
    getZones: () => zones,
    addTask(text) { tasks.unshift({ text, done: false }); store.set('tasks', tasks); renderTasks(); },
    showDay, showNow,
    showTier(t) { $('tier').textContent = t === 'auto' ? '' : `running at ${t}`; },
    replay() {
      onCity(city.lat, city.lon);
      if (lastAir != null) onAir && onAir(lastAir);
      if (lastWeather) onWeather(lastWeather);
      if (q !== 'auto') onQuality(q);
    },
  };
}
