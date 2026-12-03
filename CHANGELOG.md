# Changelog

All notable changes to OpenCleave. Dates are in IST.

## 1.3.0 — 2026-12-03

### Added
- **Sky section** with tonight's stargazing score (cloud forecast, moonlight, air quality) and the best hour to look up.
- **Real clouds** in three layers from the Open-Meteo forecast, drifting with the real wind.
- **Meteor showers:** twelve IMO showers with radiants and rates; meteors in the sky on shower nights; *Meteor watch* at 10× speed.
- **ISS, Tiangong and Hubble:** live positions, visible-pass predictions and optional reminders. Orbits are refreshed by the build every six hours.
- **Time machine:** any date, time and place, as a shareable link, with presets.
- **Moon explorer** with NASA's LROC map, real lighting and libration, and landing sites including Shiv Shakti Point.
- **Panchang:** tithi, nakshatra, yoga, karana, vara, month and samvat, with end times.
- **Sky events almanac** for the next 12 months, exportable as an .ics calendar file.
- **Look around:** the true, uncompressed sky in every direction, with tap-to-identify; phone motion with Moon alignment; pinch to zoom.
- **Ambient sound**, generated live and driven by the time of day and weather.
- **Sky postcard:** a high-resolution sky photo with labels and a caption, to download or share.
- **Command bar** understands sky requests such as "sky on 23 aug 2023", "next iss", "meteors" and "panchang".

### Changed
- The continent data shrank from 116 KB to 5 KB compressed.
- Deeper power saving when idle or in the background.
- The camera holds still while reading a tall section and moves between sections near their edges.
- Sky labels keep to the top of the screen on phones so they never cover text.
- A screen-reader summary of the sky is announced every 15 minutes.

### Not changed on purpose
- **WebGPU.** It now ships in all major browsers, but this project's custom GLSL and post-processing would need a rewrite, and the site already runs well above 60 fps on integrated graphics. Revisit when a feature needs compute shaders.

## 2026-12-03

### Added
- **Glowing cursor:** a black arrow with a soft white glow, brighter over links and buttons. Mouse and trackpad only; text fields keep the text cursor and touch screens are unaffected.
- **Real stars and planets in the night sky.**
  - About 2,000 stars brighter than magnitude 5.2 from the Yale Bright Star Catalogue, placed on the GPU from the local sidereal time and coloured by temperature.
  - Mercury, Venus, Mars, Jupiter and Saturn, at their real positions and brightness.
  - Names of planets and 20 bright stars, with labels kept from overlapping.
- **Countdowns and visibility:** a sunrise or sunset countdown, and a "Visible now" list of planets that can be seen with the naked eye.
- **Focus timer:** 25 or 50 minutes, or any length from the command bar (`focus 40`). It ends with a chime and an optional notification, and counts sessions per day.
- **Clear completed tasks.**
- **Command bar actions:** focus, Ultra and Medium graphics, clear completed tasks.
- **Open-source release:** Apache License 2.0, NOTICE, trademark policy, contributing guide, code of conduct, security policy, and builds from source through GitHub Actions.
- **Brand name:** shown as "OpenCleave".

### Changed
- The decorative star field was replaced by real catalogue stars.

## 2026-12-03 (earlier)

### Added
- **Real-time sky:** the Sun and Moon at their true altitude and azimuth, the Moon's real phase, orientation and libration, sky colour and lighting by solar altitude, today's paths, a sky readout and a time slider.
- **Ctrl+K command bar.**
- **Air quality** (US AQI, PM2.5, PM10) driving haze in the scene.
- **Backup and restore.**
- **Installable app** with an offline cache.
- **Higher-contrast text** throughout.

### Removed
- The armillary sphere centrepiece (replaced by the sky).

## 2026-12-03 (first release)

- **Initial site:** the observatory hall, morphing particle field, weather, links, notes, world clocks and globe, with adaptive graphics quality.
