// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
// Panchang: tithi, nakshatra, yoga and karana from the real positions of the Sun and Moon (drik method),
// sidereal longitudes with the Lahiri (Chitrapaksha) ayanamsa, months named on the amanta and purnimanta systems.
import * as A from 'astronomy-engine';

const TITHI = ['Pratipada', 'Dwitiya', 'Tritiya', 'Chaturthi', 'Panchami', 'Shashthi', 'Saptami', 'Ashtami', 'Navami', 'Dashami',
  'Ekadashi', 'Dwadashi', 'Trayodashi', 'Chaturdashi'];
const NAKSHATRA = ['Ashwini', 'Bharani', 'Krittika', 'Rohini', 'Mrigashira', 'Ardra', 'Punarvasu', 'Pushya', 'Ashlesha', 'Magha',
  'Purva Phalguni', 'Uttara Phalguni', 'Hasta', 'Chitra', 'Swati', 'Vishakha', 'Anuradha', 'Jyeshtha', 'Mula', 'Purva Ashadha',
  'Uttara Ashadha', 'Shravana', 'Dhanishta', 'Shatabhisha', 'Purva Bhadrapada', 'Uttara Bhadrapada', 'Revati'];
const YOGA = ['Vishkambha', 'Priti', 'Ayushman', 'Saubhagya', 'Shobhana', 'Atiganda', 'Sukarma', 'Dhriti', 'Shula', 'Ganda',
  'Vriddhi', 'Dhruva', 'Vyaghata', 'Harshana', 'Vajra', 'Siddhi', 'Vyatipata', 'Variyana', 'Parigha', 'Shiva', 'Siddha',
  'Sadhya', 'Shubha', 'Shukla', 'Brahma', 'Indra', 'Vaidhriti'];
const KARANA_MOVING = ['Bava', 'Balava', 'Kaulava', 'Taitila', 'Garaja', 'Vanija', 'Vishti'];
const MONTH = ['Chaitra', 'Vaishakha', 'Jyeshtha', 'Ashadha', 'Shravana', 'Bhadrapada', 'Ashwin', 'Kartika', 'Margashirsha',
  'Pausha', 'Magha', 'Phalguna'];
const RASHI = ['Mesha', 'Vrishabha', 'Mithuna', 'Karka', 'Simha', 'Kanya', 'Tula', 'Vrishchika', 'Dhanu', 'Makara', 'Kumbha', 'Meena'];
const VARA = ['Ravivar', 'Somvar', 'Mangalvar', 'Budhvar', 'Guruvar', 'Shukravar', 'Shanivar'];

const wrap = (x) => ((x % 360) + 360) % 360;
const DAY = 86400000;

// Lahiri ayanamsa: 23.857092° at J2000.0 plus general precession in longitude (IAU 2006, arcseconds).
export function ayanamsa(date) {
  const T = A.MakeTime(date).tt / 36525;
  return 23.857092 + (5028.796195 * T + 1.1054348 * T * T) / 3600;
}
const sunLon = (d) => A.SunPosition(d).elon;          // apparent, ecliptic of date
const moonLon = (d) => A.EclipticGeoMoon(d).lon;      // geocentric, ecliptic of date

// The quantities the five limbs are built from.
const elong = (d) => wrap(moonLon(d) - sunLon(d));                           // tithi, karana
const moonSid = (d) => wrap(moonLon(d) - ayanamsa(d));                         // nakshatra
const yogaSum = (d) => wrap(moonLon(d) + sunLon(d) - 2 * ayanamsa(d));         // yoga

// When does `f` (an angle that grows over time) next reach the boundary after `date`?
function nextCrossing(f, date, step, ratePerDay) {
  const v0 = f(date);
  const target = (Math.floor(v0 / step) + 1) * step;
  let t = date.getTime() + ((target - v0) / ratePerDay) * DAY;
  for (let i = 0; i < 8; i++) {
    const d = new Date(t);
    let diff = target - f(d);
    if (diff > 180) diff -= 360; if (diff < -180) diff += 360;
    if (Math.abs(diff) < 1e-5) break;
    const h = 600000; // 10 minutes for the local rate
    let r = f(new Date(t + h)) - f(d); if (r < 0) r += 360;
    t += (diff / (r / h));
  }
  return new Date(t);
}

function lastNewMoon(date) {
  let nm = A.SearchMoonPhase(0, new Date(date.getTime() - 31 * DAY), 32);
  let prev = nm;
  while (nm && nm.date <= date) { prev = nm; nm = A.SearchMoonPhase(0, new Date(nm.date.getTime() + DAY), 32); }
  return { start: prev.date, next: nm.date };
}

export function panchang(date, tz) {
  const e = elong(date);
  const tithiIdx = Math.floor(e / 12);                     // 0..29
  const shukla = tithiIdx < 15;
  const tn = tithiIdx % 15;
  const tithiName = tithiIdx === 14 ? 'Purnima' : tithiIdx === 29 ? 'Amavasya' : TITHI[tn];

  const k = Math.floor(e / 6);                             // 0..59 half-tithis
  const karana = k === 0 ? 'Kimstughna' : k >= 57 ? ['Shakuni', 'Chatushpada', 'Naga'][k - 57] : KARANA_MOVING[(k - 1) % 7];

  const ns = moonSid(date);
  const nIdx = Math.floor(ns / (360 / 27));
  const pada = Math.floor((ns % (360 / 27)) / (360 / 108)) + 1;
  const yIdx = Math.floor(yogaSum(date) / (360 / 27));

  // month: named from the Sun's sidereal sign at the new moon that opens it; no sign change in between means an adhika month
  const { start, next } = lastNewMoon(date);
  const r0 = Math.floor(wrap(sunLon(start) - ayanamsa(start)) / 30);
  const r1 = Math.floor(wrap(sunLon(next) - ayanamsa(next)) / 30);
  const adhika = r0 === r1;
  const mIdx = (r0 + 1) % 12;
  const amanta = (adhika ? 'Adhika ' : '') + MONTH[mIdx];
  const purnimanta = shukla ? amanta : MONTH[(mIdx + 1) % 12];

  const local = new Intl.DateTimeFormat('en-GB', { timeZone: tz || undefined, year: 'numeric', month: 'numeric', weekday: 'short' }).formatToParts(date);
  const year = +local.find((p) => p.type === 'year').value, gm = +local.find((p) => p.type === 'month').value;
  const beforeChaitra = gm <= 4 && mIdx >= 9;
  const sunSid = wrap(sunLon(date) - ayanamsa(date));

  return {
    tithi: { name: tithiName, paksha: shukla ? 'Shukla' : 'Krishna', index: tithiIdx + 1, ends: nextCrossing(elong, date, 12, 12.19) },
    nakshatra: { name: NAKSHATRA[nIdx], pada, ends: nextCrossing(moonSid, date, 360 / 27, 13.18) },
    yoga: { name: YOGA[yIdx], ends: nextCrossing(yogaSum, date, 360 / 27, 14.2) },
    karana: { name: karana, ends: nextCrossing(elong, date, 6, 12.19) },
    month: { amanta, purnimanta },
    moonRashi: RASHI[Math.floor(ns / 30)], sunRashi: RASHI[Math.floor(sunSid / 30)],
    vikram: year + (beforeChaitra ? 56 : 57), shaka: year - (beforeChaitra ? 79 : 78),
    ayanamsa: ayanamsa(date),
  };
}

// Vara follows the sunrise: before sunrise it is still the previous day's vara.
export function vara(date, sunrise, tz) {
  const d = sunrise && date < sunrise ? new Date(date.getTime() - DAY) : date;
  const wd = new Intl.DateTimeFormat('en-US', { timeZone: tz || undefined, weekday: 'short' }).format(d);
  return VARA[['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(wd)];
}
