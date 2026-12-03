// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
// Space stations and Hubble: where they are now and when they next pass over, from CelesTrak orbital elements (SGP4).
// The elements are fetched by the site's build every few hours, so visitors never call CelesTrak themselves.
import { json2satrec, twoline2satrec, propagate, gstime, eciToEcf, ecfToLookAngles, degreesToRadians } from 'satellite.js';
import * as A from 'astronomy-engine';

const R_EARTH = 6371;
// Brightness at 1000 km range and half phase (approximate standard magnitudes).
const STD_MAG = { 25544: -1.8, 48274: -0.8, 20580: 2.2 };
const SHORT = { 25544: 'ISS', 48274: 'Tiangong', 20580: 'Hubble' };

export function loadSatellites(data) {
  return (data.sats || []).map((o) => {
    const rec = o.TLE_LINE1 ? twoline2satrec(o.TLE_LINE1, o.TLE_LINE2) : json2satrec(o);
    const id = o.NORAD_CAT_ID ?? +o.TLE_LINE1.slice(2, 7);
    return { id, name: SHORT[id] || o.OBJECT_NAME, rec, epoch: new Date(o.EPOCH ? o.EPOCH + 'Z' : Date.now()), std: STD_MAG[id] ?? 3 };
  }).filter((s) => !s.rec.error);
}

function sunUnitKm(date) {
  const v = A.GeoVector(A.Body.Sun, date, true);
  const l = Math.hypot(v.x, v.y, v.z);
  return [v.x / l, v.y / l, v.z / l];
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// One satellite as seen from one place at one moment.
export function look(sat, date, obs, quick = false) {
  const pv = propagate(sat.rec, date);
  if (!pv || !pv.position) return null;
  const p = pv.position, r = [p.x, p.y, p.z];
  const gd = { latitude: degreesToRadians(obs.lat), longitude: degreesToRadians(obs.lon), height: (obs.h || 120) / 1000 };
  const la = ecfToLookAngles(gd, eciToEcf(p, gstime(date)));
  if (quick && la.elevation < 0) return { alt: la.elevation * 180 / Math.PI };
  const s = sunUnitKm(date);
  const along = dot(r, s);
  const perp = Math.hypot(r[0] - along * s[0], r[1] - along * s[1], r[2] - along * s[2]);
  const sunlit = along > 0 || perp > R_EARTH;
  // phase angle at the satellite between the Sun and the observer, for a diffusely reflecting sphere
  const o = new A.Observer(obs.lat, obs.lon, obs.h || 120);
  const se = A.Equator(A.Body.Sun, date, o, true, true);
  const sh = A.Horizon(date, o, se.ra, se.dec, 'normal');
  const enu = (alt, az) => [Math.cos(alt) * Math.sin(az), Math.cos(alt) * Math.cos(az), Math.sin(alt)];
  const u = enu(la.elevation, la.azimuth), sv = enu(sh.altitude * Math.PI / 180, sh.azimuth * Math.PI / 180);
  const beta = Math.acos(Math.max(-1, Math.min(1, -dot(u, sv))));
  const phaseFn = (Math.sin(beta) + (Math.PI - beta) * Math.cos(beta)) / Math.PI;
  const sunAlt = { altitude: sh.altitude };
  const mag = sat.std + 5 * Math.log10(la.rangeSat / 1000) - 2.5 * Math.log10(Math.max(1e-3, phaseFn / 0.318));
  return { alt: la.elevation * 180 / Math.PI, az: (la.azimuth * 180 / Math.PI + 360) % 360, range: la.rangeSat, sunlit, sunAlt: sunAlt.altitude, mag };
}

// Passes over the next `hours`: rise, highest point and set, and whether it can be seen (dark sky, satellite in sunlight).
export function passes(sat, from, obs, hours = 72, minAlt = 10) {
  const out = [];
  const step = 30000, end = from.getTime() + hours * 3600000;
  let cur = null;
  for (let t = from.getTime(); t <= end; t += step) {
    const d = new Date(t);
    const l = look(sat, d, obs, true);
    if (!l) break;
    if (l.alt > 0) {
      if (!cur) cur = { rise: d, max: l, maxAt: d, visibleFrom: null, visibleTo: null, brightest: 9 };
      if (l.alt > cur.max.alt) { cur.max = l; cur.maxAt = d; }
      const seen = l.sunlit && l.sunAlt < -6 && l.alt > minAlt;
      if (seen) { cur.visibleFrom = cur.visibleFrom || d; cur.visibleTo = d; cur.brightest = Math.min(cur.brightest, l.mag); cur.startAz = cur.startAz ?? l.az; cur.endAz = l.az; }
    } else if (cur) {
      cur.set = d;
      if (cur.max.alt >= minAlt) out.push({ ...cur, visible: !!cur.visibleFrom });
      cur = null;
    }
  }
  return out;
}

export function ageDays(sat, date) { return (date - sat.epoch) / 86400000; }
