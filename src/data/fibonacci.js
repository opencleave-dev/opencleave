// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
// Evenly spread points on a sphere (golden-angle spiral). Shared by the land build script and the browser.
export const LAND_N = 90000;
const golden = Math.PI * (3 - Math.sqrt(5));
export function fibonacciPoint(i, n = LAND_N) {
  const y = 1 - (i / (n - 1)) * 2;
  return [Math.asin(y) * 180 / Math.PI, ((i * golden) % (2 * Math.PI)) * 180 / Math.PI - 180];
}
// base64 mask → flat [lat, lon, lat, lon, …] of the land points
export function landFromMask(b64) {
  const bin = atob(b64), out = [];
  for (let i = 0; i < LAND_N; i++) if (bin.charCodeAt(i >> 3) & (1 << (i & 7))) out.push(...fibonacciPoint(i));
  return new Float32Array(out);
}
