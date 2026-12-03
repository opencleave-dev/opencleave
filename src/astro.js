// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
// Real sun and moon for an observer, from astronomy-engine (MIT).
// Azimuths are degrees clockwise from north; altitudes include atmospheric refraction.
import * as A from 'astronomy-engine';

const DEG = Math.PI / 180;

// Unit vector in the local sky: x = east, y = up (zenith), z = north.
function skyVec(altDeg, azDeg) {
  const a = altDeg * DEG, z = azDeg * DEG;
  return [Math.cos(a) * Math.sin(z), Math.sin(a), Math.cos(a) * Math.cos(z)];
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// Direction of `target` as seen around `center`, expressed in the viewer's picture of `center`:
// returns [right, up] where up points towards the zenith.
function screenDir(center, target) {
  const up = norm(sub([0, 1, 0], scale(center, center[1])));
  const right = cross(up, center); // facing south, right is west
  const t = sub(target, scale(center, dot(target, center)));
  const v = [dot(t, right), dot(t, up)];
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
}

function horizontal(body, date, obs) {
  const eq = A.Equator(body, date, obs, true, true);
  const h = A.Horizon(date, obs, eq.ra, eq.dec, 'normal');
  return { alt: h.altitude, az: h.azimuth, distAU: eq.dist };
}

export function phaseName(lon) {
  // lon: Moon minus Sun ecliptic longitude, 0 = new, 180 = full
  if (lon < 6 || lon >= 354) return 'New moon';
  if (lon < 84) return 'Waxing crescent';
  if (lon < 96) return 'First quarter';
  if (lon < 174) return 'Waxing gibbous';
  if (lon < 186) return 'Full moon';
  if (lon < 264) return 'Waning gibbous';
  if (lon < 276) return 'Last quarter';
  return 'Waning crescent';
}

const PLANETS = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
let named = null;
export function setNamedStars(list) { named = list; }

// Everything the scene and the page need for one instant.
export function skyAt(date, lat, lon, elevation = 120) {
  const obs = new A.Observer(lat, lon, elevation);
  const sun = horizontal(A.Body.Sun, date, obs);
  const moon = horizontal(A.Body.Moon, date, obs);
  const ill = A.Illumination(A.Body.Moon, date);
  const lib = A.Libration(date);
  const phaseLon = A.MoonPhase(date);

  const sv = skyVec(sun.alt, sun.az), mv = skyVec(moon.alt, moon.az);
  const limb = screenDir(mv, sv);                       // where the bright edge faces
  const pole = screenDir(mv, skyVec(lat, 0));           // celestial north as seen on the moon's disc

  const planets = PLANETS.map((name) => {
    const h = horizontal(A.Body[name], date, obs);
    return { name, alt: h.alt, az: h.az, mag: A.Illumination(A.Body[name], date).mag };
  });
  const stars = (named || []).map((s) => {
    const h = A.Horizon(date, obs, s.ra / 15, s.dec, 'normal');
    return { name: s.name, alt: h.altitude, az: h.azimuth, mag: s.mag };
  });
  // local apparent sidereal time (hours) for the star field shader
  const lst = (((A.SiderealTime(date) + lon / 15) % 24) + 24) % 24;

  return {
    date, lst, lat, planets, stars,
    sun: { alt: sun.alt, az: sun.az, distAU: sun.distAU },
    moon: {
      alt: moon.alt, az: moon.az, distKm: lib.dist_km, diamDeg: lib.diam_deg,
      phaseAngle: ill.phase_angle, fraction: ill.phase_fraction, phaseLon,
      name: phaseName(phaseLon), limb, pole, libLat: lib.elat, libLon: lib.elon,
    },
  };
}

function riseSet(body, obs, dir, start) {
  const t = A.SearchRiseSet(body, obs, dir, start, 1.2);
  return t ? t.date : null;
}

// The next sunrise and sunset after `date` (for countdowns).
export function nextSunEvents(date, lat, lon, elevation = 120) {
  const obs = new A.Observer(lat, lon, elevation);
  return { rise: riseSet(A.Body.Sun, obs, +1, date), set: riseSet(A.Body.Sun, obs, -1, date) };
}

// Times for the local day containing `date`, plus the sun's and moon's paths across it.
export function dayInfo(date, lat, lon, elevation = 120) {
  const obs = new A.Observer(lat, lon, elevation);
  const start = new Date(date); start.setHours(0, 0, 0, 0);
  const sunrise = riseSet(A.Body.Sun, obs, +1, start);
  const sunset = riseSet(A.Body.Sun, obs, -1, start);
  const moonrise = riseSet(A.Body.Moon, obs, +1, start);
  const moonset = riseSet(A.Body.Moon, obs, -1, start);
  const nextFull = A.SearchMoonPhase(180, date, 40)?.date ?? null;
  const nextNew = A.SearchMoonPhase(0, date, 40)?.date ?? null;
  const sunPath = [], moonPath = [];
  for (let m = 0; m <= 24 * 60; m += 10) {
    const t = new Date(start.getTime() + m * 60000);
    const s = horizontal(A.Body.Sun, t, obs), mo = horizontal(A.Body.Moon, t, obs);
    sunPath.push([s.alt, s.az]); moonPath.push([mo.alt, mo.az]);
  }
  return { sunrise, sunset, moonrise, moonset, nextFull, nextNew, sunPath, moonPath };
}
