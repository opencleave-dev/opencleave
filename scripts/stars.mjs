// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
// Builds src/data/stars.json from the Yale Bright Star Catalogue (5th rev. ed., Hoffleit & Warren 1991),
// via the JSON repackaging at github.com/brettonw/YaleBrightStarCatalog (bsc5-short.json).
// Output: flat array [raDeg, decDeg, mag, tempK, ...] for stars brighter than LIMIT, plus named stars.
import { readFileSync, writeFileSync } from 'node:fs';
const LIMIT = 5.2;
const src = JSON.parse(readFileSync(new URL('./vendor/bsc5-short.json', import.meta.url), 'utf8'));
const NAMES = { 2491: 'Sirius', 2326: 'Canopus', 5340: 'Arcturus', 7001: 'Vega', 1708: 'Capella', 1713: 'Rigel',
  2943: 'Procyon', 2061: 'Betelgeuse', 7557: 'Altair', 1457: 'Aldebaran', 6134: 'Antares', 5056: 'Spica',
  2990: 'Pollux', 8728: 'Fomalhaut', 7924: 'Deneb', 3982: 'Regulus', 424: 'Polaris', 2891: 'Castor', 1790: 'Bellatrix', 2618: 'Adhara' };
const ra = (s) => { const m = s.match(/(\d+)h\s*(\d+)m\s*([\d.]+)s/); return (Number(m[1]) + Number(m[2]) / 60 + Number(m[3]) / 3600) * 15; };
const dec = (s) => { const m = s.match(/([+-])(\d+)°\s*(\d+)′\s*([\d.]+)″/); const v = Number(m[2]) + Number(m[3]) / 60 + Number(m[4]) / 3600; return m[1] === '-' ? -v : v; };
const out = [], named = [];
for (const s of src) {
  if (!s.RA || !s.Dec || s.V === undefined) continue;
  const v = Number(s.V); if (!(v <= LIMIT)) continue;
  const r = +ra(s.RA).toFixed(3), d = +dec(s.Dec).toFixed(3), k = Number(s.K) || 6000;
  out.push([r, d, v, k]);
  if (NAMES[s.HR]) named.push({ name: NAMES[s.HR], hr: Number(s.HR), ra: r, dec: d, mag: v, con: s.C });
}
out.sort((a, b) => a[2] - b[2]);
named.sort((a, b) => a.mag - b.mag);
writeFileSync(new URL('../src/data/stars.json', import.meta.url), JSON.stringify({ stars: out.flat(), named }));
console.log('stars', out.length, 'named', named.length);
console.log(named.map((n) => `${n.name} HR${n.hr} ${n.con} V${n.mag}`).join('\n'));
