// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
// Fetches current orbital elements (OMM, JSON) for the ISS, Tiangong and Hubble from CelesTrak into public/data/sats.json.
// Runs in the site build, which is scheduled every six hours, well inside CelesTrak's fair-use policy
// (no more than one download of the same data per two-hour update cycle). Visitors never call CelesTrak.
// If CelesTrak cannot be reached the previous file is kept, so a failed fetch never breaks the build.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const OUT = 'public/data/sats.json';
const IDS = [25544, 48274, 20580]; // ISS (ZARYA), CSS (TIANHE), HST
const sats = [];
for (const id of IDS) {
  try {
    const r = await fetch(`https://celestrak.org/NORAD/elements/gp.php?CATNR=${id}&FORMAT=json`, { headers: { 'User-Agent': 'opencleave.com build (https://github.com/opencleave-dev/opencleave)' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const [o] = await r.json();
    if (!o || o.NORAD_CAT_ID !== id || typeof o.MEAN_MOTION !== 'number') throw new Error('unexpected data');
    sats.push(o);
  } catch (e) {
    console.warn(`CelesTrak ${id}: ${e.message}`);
  }
}
if (sats.length === IDS.length) {
  writeFileSync(OUT, JSON.stringify({ fetched: new Date().toISOString(), source: 'CelesTrak GP data, https://celestrak.org', sats }) + '\n');
  console.log(`orbits: ${sats.map((s) => `${s.OBJECT_NAME} ${s.EPOCH}`).join('; ')}`);
} else if (existsSync(OUT)) {
  console.warn(`orbits: kept the previous file (${JSON.parse(readFileSync(OUT, 'utf8')).fetched ?? 'no data'})`);
} else {
  writeFileSync(OUT, JSON.stringify({ fetched: null, sats: [] }) + '\n');
}
