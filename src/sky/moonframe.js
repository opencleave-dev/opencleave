// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
// Where the Earth and the Sun stand in the Moon's own coordinates (IAU rotation model).
import * as A from 'astronomy-engine';

const DEG = Math.PI / 180;
// Direction (J2000 equatorial) → selenographic latitude and east longitude, using the IAU pole and prime meridian.
export function lunarFrame(date) {
  const ax = A.RotationAxis(A.Body.Moon, date);
  const a0 = ax.ra * 15 * DEG, d0 = ax.dec * DEG, W = ax.spin * DEG;
  const z = [Math.cos(d0) * Math.cos(a0), Math.cos(d0) * Math.sin(a0), Math.sin(d0)];
  const node = [-Math.sin(a0), Math.cos(a0), 0];
  const zxn = [z[1] * node[2] - z[2] * node[1], z[2] * node[0] - z[0] * node[2], z[0] * node[1] - z[1] * node[0]];
  const x = node.map((v, i) => v * Math.cos(W) + zxn[i] * Math.sin(W));
  const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  return (v) => {
    const l = Math.hypot(v.x, v.y, v.z), d = [v.x / l, v.y / l, v.z / l];
    const dz = d[0] * z[0] + d[1] * z[1] + d[2] * z[2], dx = d[0] * x[0] + d[1] * x[1] + d[2] * x[2], dy = d[0] * y[0] + d[1] * y[1] + d[2] * y[2];
    return { lat: Math.asin(dz) / DEG, lon: Math.atan2(dy, dx) / DEG };
  };
}
export function moonGeometry(date) {
  const toSel = lunarFrame(date);
  const m = A.GeoMoon(date), s = A.GeoVector(A.Body.Sun, date, true);
  const earth = toSel({ x: -m.x, y: -m.y, z: -m.z });
  const sun = toSel({ x: s.x - m.x, y: s.y - m.y, z: s.z - m.z });
  return { earth, sun };
}

