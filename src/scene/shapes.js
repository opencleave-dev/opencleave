// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
// Target shapes for the morphing particle field.
// Every shape returns a Float32Array of N xyz positions in world space.
// Order of particles is random, so drawing a prefix of N stays uniform (quality tiers use this).

export const CENTER = [0, 1.75, 0];
export const GLOBE_RADIUS = 2.55;

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(r) {
  return Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(2 * Math.PI * r());
}

// Scatter: a wide fog of points the intro converges from.
export function scatter(N) {
  const r = rng(1), a = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const th = r() * Math.PI * 2, ph = Math.acos(2 * r() - 1), rad = 6 + r() * 10;
    a[i * 3] = Math.sin(ph) * Math.cos(th) * rad;
    a[i * 3 + 1] = 1.75 + Math.cos(ph) * rad * 0.6 + 3;
    a[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * rad;
  }
  return a;
}

// 0 — Home: a spiral galaxy disc ringing the instrument.
export function galaxy(N) {
  const r = rng(2), a = new Float32Array(N * 3);
  const arms = 3, tilt = 0.28;
  for (let i = 0; i < N; i++) {
    const t = Math.pow(r(), 0.7);
    const rad = 1.9 + t * 5.2;
    const arm = Math.floor(r() * arms);
    const ang = arm * (Math.PI * 2 / arms) + rad * 0.85 + gauss(r) * 0.28 * (1.2 - t * 0.5);
    const x = Math.cos(ang) * rad + gauss(r) * 0.12;
    const z = Math.sin(ang) * rad + gauss(r) * 0.12;
    const y = gauss(r) * 0.06 * (1 + t);
    // tilt around X
    a[i * 3] = x;
    a[i * 3 + 1] = CENTER[1] + y * Math.cos(tilt) - z * Math.sin(tilt);
    a[i * 3 + 2] = y * Math.sin(tilt) + z * Math.cos(tilt);
  }
  return a;
}

// 1 — Weather: a cumulus cloud above the instrument; 22% of particles (aRand.y < .22) hang below as rain columns.
export function cloud(N, randY) {
  const r = rng(3), a = new Float32Array(N * 3);
  const blobs = [];
  for (let b = 0; b < 14; b++) {
    blobs.push([gauss(r) * 1.5, 0.15 + Math.abs(gauss(r)) * 0.35, gauss(r) * 0.9, 0.55 + r() * 0.75]);
  }
  const cy = CENTER[1] + 2.6;
  for (let i = 0; i < N; i++) {
    if (randY[i] < 0.22) {
      a[i * 3] = (r() - 0.5) * 4.2;
      a[i * 3 + 1] = cy - 0.2 - r() * 3.2;
      a[i * 3 + 2] = (r() - 0.5) * 2.4;
      continue;
    }
    const b = blobs[Math.floor(r() * blobs.length)];
    const th = r() * Math.PI * 2, ph = Math.acos(2 * r() - 1), rad = b[3] * Math.cbrt(r());
    a[i * 3] = b[0] + Math.sin(ph) * Math.cos(th) * rad * 1.25;
    a[i * 3 + 1] = cy + b[1] + Math.max(Math.cos(ph) * rad * 1.05, -0.3);
    a[i * 3 + 2] = b[2] + Math.sin(ph) * Math.sin(th) * rad;
  }
  return a;
}

// 2 — Links: constellations on a celestial dome; stars plus the faint lines that join them.
export function constellations(N) {
  const r = rng(4), a = new Float32Array(N * 3);
  const stars = [];
  for (let s = 0; s < 70; s++) {
    const th = r() * Math.PI * 2, y = 0.05 + r() * 0.95;
    const k = Math.sqrt(1 - y * y);
    stars.push([Math.cos(th) * k, y, Math.sin(th) * k]);
  }
  const R = 6.2;
  const edges = [];
  for (let s = 0; s < stars.length; s++) {
    let best = -1, bd = 1e9;
    for (let t = 0; t < stars.length; t++) {
      if (t === s) continue;
      const d = (stars[s][0] - stars[t][0]) ** 2 + (stars[s][1] - stars[t][1]) ** 2 + (stars[s][2] - stars[t][2]) ** 2;
      if (d < bd) { bd = d; best = t; }
    }
    edges.push([s, best]);
  }
  for (let i = 0; i < N; i++) {
    let p;
    if (r() < 0.45) {
      const s = stars[Math.floor(r() * stars.length)];
      const j = 0.035;
      p = [s[0] + gauss(r) * j, s[1] + gauss(r) * j, s[2] + gauss(r) * j];
    } else {
      const e = edges[Math.floor(r() * edges.length)];
      const t = r(), A = stars[e[0]], B = stars[e[1]];
      p = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
    }
    const l = Math.hypot(p[0], p[1], p[2]);
    a[i * 3] = (p[0] / l) * R;
    a[i * 3 + 1] = (p[1] / l) * R * 0.75 + 0.4;
    a[i * 3 + 2] = (p[2] / l) * R;
  }
  return a;
}

// 3 — Notes: a double helix rising through the instrument, like a written line wound into a spiral.
export function helix(N) {
  const r = rng(5), a = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const t = r();
    const strand = r() < 0.5 ? 0 : Math.PI;
    const ang = t * Math.PI * 7 + strand;
    const rad = 2.1 + Math.sin(t * Math.PI) * 0.4;
    const rung = r() < 0.18;
    const k = rung ? (r() * 2 - 1) : 1;
    a[i * 3] = Math.cos(ang) * rad * k + gauss(r) * 0.04;
    a[i * 3 + 1] = 0.1 + t * 5.6 + gauss(r) * 0.04;
    a[i * 3 + 2] = Math.sin(ang) * rad * k + gauss(r) * 0.04;
  }
  return a;
}

// 4 — World: a globe. Positions are RELATIVE to the globe centre (the shader rotates and offsets them).
// meta[i] = 1 for land, 0 for ocean.
export function globe(N, landLatLon, meta) {
  const r = rng(6), a = new Float32Array(N * 3);
  const L = landLatLon.length / 2;
  const landCount = Math.min(L, Math.floor(N * 0.78));
  // shuffle land indices so every prefix covers the planet
  const idx = new Uint32Array(L);
  for (let i = 0; i < L; i++) idx[i] = i;
  for (let i = L - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
  for (let i = 0; i < N; i++) {
    let lat, lon, rad = GLOBE_RADIUS;
    // interleave land and ocean so prefixes keep the same mix
    const isLand = landCount > 0 && (i % 100) < 78;
    if (isLand) {
      const k = idx[Math.floor(r() * landCount)];
      lat = landLatLon[k * 2]; lon = landLatLon[k * 2 + 1];
      rad += r() * 0.02;
      meta[i] = 1;
    } else {
      lat = Math.asin(2 * r() - 1) * 180 / Math.PI;
      lon = r() * 360 - 180;
      rad *= 0.995;
      meta[i] = 0;
    }
    const la = lat * Math.PI / 180, lo = lon * Math.PI / 180;
    a[i * 3] = Math.cos(la) * Math.sin(lo) * rad;
    a[i * 3 + 1] = Math.sin(la) * rad;
    a[i * 3 + 2] = Math.cos(la) * Math.cos(lo) * rad;
  }
  return a;
}

export function latLonToVec(lat, lon, rad) {
  const la = lat * Math.PI / 180, lo = lon * Math.PI / 180;
  return [Math.cos(la) * Math.sin(lo) * rad, Math.sin(la) * rad, Math.cos(la) * Math.cos(lo) * rad];
}

export function randoms(N) {
  const r = rng(7), a = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) { a[i * 4] = r(); a[i * 4 + 1] = r(); a[i * 4 + 2] = r(); a[i * 4 + 3] = 0; }
  return a;
}
