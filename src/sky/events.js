// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
// Meteor showers and the sky-events almanac, computed for an observer with astronomy-engine.
import * as A from 'astronomy-engine';

const DAY = 86400000;
const wrap = (x) => ((x % 360) + 360) % 360;

// IMO Working List of Visual Meteor Showers (2026 calendar): peak solar longitude (J2000), radiant, entry speed, ZHR,
// activity window as solar-longitude offsets from the peak. Population index r is the IMO value or 2.5 where not listed.
export const SHOWERS = [
  { id: 'QUA', name: 'Quadrantids', sl: 283.15, ra: 230, dec: 49, v: 41, zhr: 80, r: 2.1, from: -6, to: 8, parent: 'asteroid 2003 EH1' },
  { id: 'LYR', name: 'Lyrids', sl: 32.32, ra: 271, dec: 34, v: 49, zhr: 18, r: 2.1, from: -8, to: 8, parent: 'comet Thatcher' },
  { id: 'ETA', name: 'Eta Aquariids', sl: 45.5, ra: 338, dec: -1, v: 66, zhr: 50, r: 2.4, from: -16, to: 21, parent: 'comet Halley' },
  { id: 'SDA', name: 'Southern Delta Aquariids', sl: 128, ra: 340, dec: -16, v: 41, zhr: 25, r: 2.5, from: -18, to: 22, parent: 'comet 96P/Machholz' },
  { id: 'PER', name: 'Perseids', sl: 140.0, ra: 48, dec: 58, v: 59, zhr: 100, r: 2.2, from: -24, to: 11, parent: 'comet Swift-Tuttle' },
  { id: 'DRA', name: 'Draconids', sl: 195.4, ra: 262, dec: 54, v: 20, zhr: 5, r: 2.6, from: -3, to: 1, parent: 'comet Giacobini-Zinner' },
  { id: 'ORI', name: 'Orionids', sl: 208, ra: 95, dec: 16, v: 66, zhr: 20, r: 2.5, from: -19, to: 17, parent: 'comet Halley' },
  { id: 'STA', name: 'Southern Taurids', sl: 223, ra: 52, dec: 15, v: 27, zhr: 7, r: 2.3, from: -46, to: 15, parent: 'comet Encke' },
  { id: 'NTA', name: 'Northern Taurids', sl: 230, ra: 58, dec: 22, v: 29, zhr: 5, r: 2.3, from: -23, to: 28, parent: 'comet Encke' },
  { id: 'LEO', name: 'Leonids', sl: 235.27, ra: 152, dec: 22, v: 71, zhr: 15, r: 2.5, from: -11, to: 13, parent: 'comet Tempel-Tuttle' },
  { id: 'GEM', name: 'Geminids', sl: 262.2, ra: 112, dec: 33, v: 35, zhr: 150, r: 2.6, from: -10, to: 6, parent: 'asteroid Phaethon' },
  { id: 'URS', name: 'Ursids', sl: 270.7, ra: 217, dec: 76, v: 33, zhr: 10, r: 3.0, from: -5, to: 4, parent: 'comet Tuttle' },
];

// Solar longitude, J2000 equinox (what the IMO tables use).
export function solarLongitude(date) {
  return A.Ecliptic(A.GeoVector(A.Body.Sun, date, true)).elon;
}
function whenSolarLongitude(sl, after) {
  let t = after.getTime() + wrap(sl - solarLongitude(after)) / 0.9856 * DAY;
  for (let i = 0; i < 5; i++) {
    let d = sl - solarLongitude(new Date(t)); if (d > 180) d -= 360; if (d < -180) d += 360;
    t += d / 0.9856 * DAY;
  }
  return new Date(t);
}

// Activity profile: ZHR falls off exponentially from the peak (B ≈ 0.4 per degree of solar longitude near the core).
function zhrAt(s, sl) {
  let d = sl - s.sl; if (d > 180) d -= 360; if (d < -180) d += 360;
  if (d < s.from || d > s.to) return 0;
  const B = s.zhr >= 80 ? 0.4 : 0.2;
  return Math.max(s.zhr * Math.pow(10, -B * Math.abs(d)), Math.min(2, s.zhr * 0.05));
}

// Limiting magnitude of the sky: a city sky (about 4.5) made worse by moonlight, twilight and cloud.
export function limitingMagnitude({ sunAlt, moonAlt, moonFraction, cloud = 0, pm25 = 30, base = 4.6 }) {
  let lm = base;
  if (moonAlt > 0) lm -= 1.2 * moonFraction * Math.min(1, moonAlt / 25 + 0.3);
  if (sunAlt > -18) lm -= Math.min(3, (sunAlt + 18) / 4);
  lm -= Math.min(1, Math.max(0, pm25 - 20) / 120);
  lm -= 2.5 * cloud;
  return Math.max(0, lm);
}

function radiantAlt(s, date, obs) {
  const h = A.Horizon(date, obs, s.ra / 15, s.dec, 'normal');
  return { alt: h.altitude, az: h.azimuth };
}

// Showers active at `date`, with the rate an observer under this sky could expect.
export function activeShowers(date, obs, sky) {
  const sl = solarLongitude(date);
  const out = [];
  for (const s of SHOWERS) {
    const zhr = zhrAt(s, sl);
    if (!zhr) continue;
    const rad = radiantAlt(s, date, obs);
    const lm = limitingMagnitude(sky);
    const hr = rad.alt > 0 ? zhr * Math.sin(rad.alt * Math.PI / 180) * Math.pow(s.r, lm - 6.5) : 0;
    const peak = whenSolarLongitude(s.sl, new Date(date.getTime() - 40 * DAY));
    out.push({ ...s, zhrNow: zhr, radiant: rad, hourly: hr, darkSite: rad.alt > 0 ? zhr * Math.sin(rad.alt * Math.PI / 180) : 0, peak });
  }
  return out.sort((a, b) => b.zhrNow - a.zhrNow);
}

export function nextShowerPeaks(after, n = 12) {
  return SHOWERS.map((s) => ({ ...s, peak: whenSolarLongitude(s.sl, after) })).sort((a, b) => a.peak - b.peak).slice(0, n);
}

// ---------- almanac ----------
const PL = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
function sep(b1, b2, d) { return A.AngleBetween(A.GeoVector(b1, d, true), A.GeoVector(b2, d, true)); }

export function almanac(start, days, obs) {
  const end = new Date(start.getTime() + days * DAY);
  const ev = [];
  const push = (date, kind, title, detail) => { if (date >= start && date <= end) ev.push({ date, kind, title, detail }); };

  // Moon phases
  let mq = A.SearchMoonQuarter(start);
  for (let i = 0; i < Math.ceil(days / 7) + 2; i++) {
    const name = ['New moon', 'First quarter', 'Full moon', 'Last quarter'][mq.quarter];
    if (mq.quarter === 0 || mq.quarter === 2) {
      const dist = A.GeoMoon(mq.time).Length() * A.KM_PER_AU;
      const note = mq.quarter === 2 && dist < 362000 ? `A supermoon: ${Math.round(dist).toLocaleString('en-IN')} km away.` : '';
      push(mq.time.date, 'moon', name, note);
    }
    mq = A.NextMoonQuarter(mq);
  }
  // Lunar eclipses with how they look from here
  let le = A.SearchLunarEclipse(start);
  while (le.peak.date <= end) {
    const eq = A.Equator(A.Body.Moon, le.peak, obs, true, true);
    const alt = A.Horizon(le.peak, obs, eq.ra, eq.dec, 'normal').altitude;
    const kind = { penumbral: 'Penumbral', partial: 'Partial', total: 'Total' }[le.kind];
    const vis = alt > 0 ? `Visible from here: the Moon is ${Math.round(alt)}° up at mid-eclipse.` : 'Not visible from here: the Moon is below the horizon at mid-eclipse.';
    const faint = le.kind === 'penumbral' ? ' A penumbral eclipse only dims the Moon slightly; most people will not notice it.' : '';
    push(le.peak.date, 'eclipse', `${kind} lunar eclipse`, vis + faint);
    le = A.NextLunarEclipse(le.peak);
  }
  // Solar eclipses seen from this place
  let se = A.SearchLocalSolarEclipse(start, obs);
  while (se.peak.time.date <= end) {
    if (se.peak.altitude > 0) push(se.peak.time.date, 'eclipse', `Partial solar eclipse from here`, `${Math.round(se.obscuration * 100)}% of the Sun covered at most. Never look at the Sun without certified eclipse glasses.`);
    se = A.NextLocalSolarEclipse(se.peak.time, obs);
  }
  // Oppositions of the outer planets, greatest elongations of the inner ones
  for (const p of ['Mars', 'Jupiter', 'Saturn']) {
    const t = A.SearchRelativeLongitude(A.Body[p], 0, start);
    if (t) push(t.date, 'planet', `${p} at opposition`, `${p} is opposite the Sun: up all night and at its brightest (magnitude ${A.Illumination(A.Body[p], t).mag.toFixed(1)}).`);
  }
  for (const p of ['Mercury', 'Venus']) {
    let t = start;
    for (let k = 0; k < 4; k++) {
      const e = A.SearchMaxElongation(A.Body[p], t);
      if (!e || e.time.date > end) break;
      push(e.time.date, 'planet', `${p} at greatest ${e.visibility} elongation`, `${p} is ${e.elongation.toFixed(0)}° from the Sun, best seen in the ${e.visibility === 'morning' ? 'east before sunrise' : 'west after sunset'}.`);
      t = new Date(e.time.date.getTime() + 10 * DAY);
    }
  }
  // Close pairings of bright planets (under 1.5°), checked daily then refined to the hour
  for (let i = 0; i < PL.length; i++) for (let j = i + 1; j < PL.length; j++) {
    let prev = Infinity, falling = false;
    for (let t = start.getTime(); t <= end.getTime(); t += DAY) {
      const s = sep(A.Body[PL[i]], A.Body[PL[j]], new Date(t));
      if (s > prev && falling && prev < 1.5) {
        let best = t - DAY, bs = prev;
        for (let h = t - 2 * DAY; h <= t; h += 3600000) { const v = sep(A.Body[PL[i]], A.Body[PL[j]], new Date(h)); if (v < bs) { bs = v; best = h; } }
        const elong = A.AngleBetween(A.GeoVector(A.Body.Sun, new Date(best), true), A.GeoVector(A.Body[PL[i]], new Date(best), true));
        if (elong > 15) push(new Date(best), 'planet', `${PL[i]} and ${PL[j]} meet`, `Only ${bs.toFixed(1)}° apart, ${elong.toFixed(0)}° from the Sun.`);
      }
      falling = s < prev; prev = s;
    }
  }
  // Seasons
  for (const y of [start.getUTCFullYear(), start.getUTCFullYear() + 1]) {
    const s = A.Seasons(y);
    push(s.mar_equinox.date, 'season', 'March equinox', 'Day and night are close to equal everywhere.');
    push(s.jun_solstice.date, 'season', 'June solstice', 'Longest day of the year in the northern hemisphere.');
    push(s.sep_equinox.date, 'season', 'September equinox', 'Day and night are close to equal everywhere.');
    push(s.dec_solstice.date, 'season', 'December solstice', 'Shortest day of the year in the northern hemisphere.');
  }
  // Meteor shower peaks, with how much the Moon gets in the way
  for (const s of nextShowerPeaks(new Date(start.getTime() - DAY), SHOWERS.length)) {
    const moon = A.Illumination(A.Body.Moon, s.peak).phase_fraction;
    const moonWord = moon < 0.25 ? 'a dark sky with little moonlight' : moon < 0.6 ? 'some moonlight' : 'bright moonlight that will wash out fainter meteors';
    push(s.peak, 'meteor', `${s.name} peak`, `Up to ${s.zhr} an hour from a dark site; ${Math.round(moon * 100)}% Moon, so ${moonWord}. Radiant in ${A.Constellation(s.ra / 15, s.dec).name}.`);
  }
  return ev.sort((a, b) => a.date - b.date);
}

// Calendar file (RFC 5545) for the events, so they can be added to Google Calendar, Outlook or Apple Calendar.
export function toICS(events, place) {
  const stamp = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const fold = (line) => line.length <= 74 ? line : line.match(/.{1,73}/g).join('\r\n ');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//OpenCleave//Sky almanac//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:OpenCleave sky events'];
  const now = stamp(new Date());
  events.forEach((e, i) => {
    const endT = new Date(e.date.getTime() + 3600000);
    lines.push('BEGIN:VEVENT', `UID:${stamp(e.date)}-${i}-${e.kind}@opencleave.com`, `DTSTAMP:${now}`, `DTSTART:${stamp(e.date)}`, `DTEND:${stamp(endT)}`,
      fold(`SUMMARY:${esc(e.title)}`), fold(`DESCRIPTION:${esc(e.detail + (place ? `\nComputed for ${place} by opencleave.com` : ''))}`), 'END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
