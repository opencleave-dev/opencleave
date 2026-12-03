// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
// Precomputes land sample points (lat, lon) for the particle globe.
import { readFileSync, writeFileSync } from 'node:fs';
import { feature } from 'topojson-client';
import { geoContains } from 'd3-geo';

const topo = JSON.parse(readFileSync('node_modules/world-atlas/land-110m.json', 'utf8'));
const land = feature(topo, topo.objects.land);
const N = 90000;
const golden = Math.PI * (3 - Math.sqrt(5));
const out = [];
for (let i = 0; i < N; i++) {
  const y = 1 - (i / (N - 1)) * 2;
  const lat = Math.asin(y) * 180 / Math.PI;
  const lon = ((i * golden) % (2 * Math.PI)) * 180 / Math.PI - 180;
  if (geoContains(land, [lon, lat])) out.push(Math.round(lat * 100) / 100, Math.round(lon * 100) / 100);
}
writeFileSync('src/data/land.json', JSON.stringify(out));
console.log('land points', out.length / 2);
