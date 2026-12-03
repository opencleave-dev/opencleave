<div align="center">

# OpenCleave

**A personal home base set in a live 3D observatory, with the real Sun, Moon, stars and planets for your city.**

[![Deploy](https://github.com/opencleave-dev/opencleave/actions/workflows/deploy.yml/badge.svg)](https://github.com/opencleave-dev/opencleave/actions/workflows/deploy.yml)
[![License: Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-d6aa68.svg)](LICENSE)
[![Live: opencleave.com](https://img.shields.io/badge/live-opencleave.com-0b1426.svg)](https://opencleave.com)

[opencleave.com](https://opencleave.com) · [Features](#features) · [How the sky is calculated](#how-the-sky-is-calculated) · [Development](#development) · [Contributing](CONTRIBUTING.md)

![OpenCleave by day: the Sun on its real arc over Lucknow, with sunrise, sunset and the Moon's phase under the clock](docs/day.jpg)

</div>

---

## Contents

- [Overview](#overview)
- [Features](#features)
- [How the sky is calculated](#how-the-sky-is-calculated)
- [Architecture](#architecture)
- [Performance](#performance)
- [Privacy and data](#privacy-and-data)
- [Accessibility](#accessibility)
- [Browser support](#browser-support)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Development](#development)
- [Project layout](#project-layout)
- [Deployment](#deployment)
- [Contributing](#contributing)
- [Third-party software and data](#third-party-software-and-data)
- [License and trademarks](#license-and-trademarks)

## Overview

OpenCleave is a browser start page built as a real-time 3D scene. One screen gives you:

- the time, a focus timer, and a search box with a command bar;
- the weather and air quality;
- your links, tasks and notes;
- clocks for other cities, with a particle globe.

Behind them is a dark observatory hall that opens onto the sky. The Sun and Moon move through that sky at their true positions for your city, rising and setting on the horizon at their real times. At night, catalogue stars and the five naked-eye planets appear where they really are.

It is a static site with no backend. Everything runs in the visitor's browser, and anything a visitor saves stays in that browser.

| | |
|:---:|:---:|
| ![Golden hour, minutes before sunset](docs/sunset.jpg) | ![Real stars and planets on a moonless night, with Orion, Sirius and Saturn labelled](docs/night-sky.jpg) |
| **Golden hour.** The sky, light and fog warm as the Sun nears the horizon. | **Night sky.** About 2,000 catalogue stars and the planets, with the brightest named. |
| ![A thin waxing crescent low in the south-west after dusk](docs/crescent.jpg) | ![The full moon high in the east, with its seas visible](docs/full-moon.jpg) |
| **Waxing crescent.** Lit on the side facing the set Sun, with the dark side faintly visible. | **Full moon.** The major seas and bright craters sit at their real positions on the Moon. |

<sub>The night screenshots use the <code>?sky=</code> preview parameter, so the clock shows the real time while the sky shows the chosen moment.</sub>

## Features

### The live sky

- **Sun and Moon.** Their altitude and azimuth are recalculated every second for the selected city, using astronomy-engine. The view faces south, with east on the left and west on the right. A disc's upper edge meets the horizon at the real rise or set time.
- **Correct lunar phase and orientation.** The Moon is lit from the real Sun's direction. It is turned to match how it looks in your sky, and it rocks slightly over the month as the real Moon does (libration). Earthshine faintly lights the dark side of a crescent.
- **Surface detail.** The Moon's 13 major seas and its brightest craters (Tycho with its ray system, Copernicus, Kepler, Aristarchus and the dark floor of Plato) sit at their real positions on the Moon.
- **Real stars.** 2,068 stars brighter than magnitude 5.2 come from the Yale Bright Star Catalogue. The GPU converts each star's catalogue position into altitude and azimuth for your city and time, and colours it by its temperature.
- **Planets.** Mercury, Venus, Mars, Jupiter and Saturn appear at their real positions and brightness, and show through twilight in order of brightness.
- **Labels.** The planets and 20 bright stars are named, with overlapping labels hidden.
- **Sky that follows the Sun.** Sky colour, ambient light, fog colour and exposure change through day, golden hour, twilight and night.
- **Real clouds.** Open-Meteo's low, middle and high cloud cover is drawn as three layers. Each covers the same share of the sky as the forecast, drifts with the real wind, and is lit by the Sun, the Moon or, at night, the city's glow from below. Clouds hide the stars, Moon and planets behind them.
- **Meteors.** Twelve major showers from the International Meteor Organization's list, with their radiants, speeds and activity profiles. On a shower night, meteors fly away from the radiant at the rate a city sky would show. *Meteor watch* shows the dark-site rate at ten times real speed.
- **Space stations.** The ISS, Tiangong and Hubble move across the sky at their real positions (SGP4 from CelesTrak orbits). They shine only while they are in sunlight.
- **Readout.** Sunrise, sunset and daylight length; a sunrise or sunset countdown; the Moon's phase, how much of it is lit, and the next full or new moon; which planets can be seen now. A slider moves the sky ±12 hours.

### Home base

| Section | What it does |
|---|---|
| **Now** | Clock, greeting, date and sky readout. A banner shows when the time machine is set to another date or place. Web search on Google, DuckDuckGo, Bing or YouTube (a bare domain opens that site). A focus timer that ends with a chime and an optional notification, and counts sessions per day. |
| **Sky** | **Tonight's score** (0–100) from the hourly cloud forecast, moonlight and air quality, with the best hour. Active meteor showers with expected rates. The next visible ISS, Tiangong and Hubble passes, with an optional reminder five minutes before. A **Panchang** (tithi, nakshatra, yoga, karana, vara, month, Vikram and Shaka samvat). The coming year's sky events, exportable to a calendar file. Tools: Look around, Explore the Moon, Time machine, Sky postcard, ambient sound. |
| **Weather** | Current conditions, the next 12 hours, a 7-day outlook, and air quality (US AQI, PM2.5, PM10). Cities come from a search box or the browser's location. Rain falls from a particle cloud while it is raining, and polluted air thickens the haze. |
| **Links** | Quick-launch tiles. Add and remove them in Edit mode. |
| **Notes** | A task list with "Clear completed", and a scratchpad that saves as you type. |
| **World** | Clocks for any IANA time zone, showing the difference from local time. A particle globe of the continents marks the selected city. |
| **Command bar** | <kbd>Ctrl</kbd>+<kbd>K</kbd>: sections, links, tasks and actions, plus maths, unit conversion, world time, focus sessions and search prefixes. |

![The Ctrl+K command bar converting 5 km to miles](docs/command-bar.jpg)

### Sky tools

- **Look around.** Steps out of the hall into the open with the true, uncompressed sky in every direction. Drag, use the arrow keys or pinch to look around and zoom. Tap any label to learn about it. On a phone, *Use phone motion* turns the view with the compass and tilt sensors, and *Align to the Moon* corrects compass drift.
- **Explore the Moon.** A rotatable Moon with NASA's LROC colour map, lit by the real Sun for the chosen moment and turned to the face the Earth sees, libration included. It marks Shiv Shakti Point (Chandrayaan-3), the six Apollo landing sites and the major seas and craters.
- **Time machine.** The sky for any date, time and place, shared as a link. Presets: the Chandrayaan-3 landing, the Geminid peak, the next eclipse seen from your city, and New Year's midnight.
- **Sky postcard.** A high-resolution photo of the open sky with its labels, the place, time, Moon phase, visible planets and tithi. Download it or share it.
- **Ambient sound.** Generated live, with no recordings. A pad follows the time of day, wind follows the real wind speed, rain plays when it rains, crickets sound on warm nights and birds after dawn. Off by default.

### Platform

- **Installable.** A web app manifest and service worker let OpenCleave install as a standalone app and load offline, showing the last forecast it fetched.
- **Backup and restore.** Exports and imports every saved item as one JSON file.
- **Adaptive graphics.** Four quality levels. Auto starts on High and steps down when the frame rate falls below 45 fps.
- **Power-aware.** Rendering stops while the tab is hidden. Without input it drops to about 30 fps after 45 seconds and 20 fps after 3 minutes; while the window is in the background it runs at about 12 fps.
- **Accessible sky.** A screen-reader summary of the sky (Sun, Moon, planets and tonight's score) is announced every 15 minutes instead of every second.

## How the sky is calculated

| Quantity | Source |
|---|---|
| Sun, Moon and planet altitude and azimuth | `Equator()` → `Horizon()` with normal atmospheric refraction, observer elevation 120 m |
| Star positions | Catalogue right ascension and declination (J2000) and local apparent sidereal time (`SiderealTime()`), converted in the vertex shader |
| Moon phase angle, illuminated fraction, planet magnitude | `Illumination()` |
| Phase name, next full and new moon | `MoonPhase()`, `SearchMoonPhase()` |
| Apparent size and libration | `Libration()` |
| Rise and set times, countdowns | `SearchRiseSet()` |
| Direction of the bright edge, lunar north | The Sun's direction and the celestial pole, projected onto the Moon's disc as the observer sees it |
| Moon explorer lighting and orientation | `RotationAxis()` (IAU pole and prime meridian) turns the Sun and Earth directions into lunar latitude and longitude; checked against `Libration()` to within 0.03° |
| Panchang | Tithi and karana from the Moon–Sun elongation; nakshatra and yoga from sidereal longitudes with the Lahiri ayanamsa; month from the Sun's sign at the opening new moon. Matched to published panchangs to the minute on the dates tested |
| Meteor shower peaks and rates | IMO peak solar longitude, ZHR and population index; hourly rate = ZHR × sin(radiant altitude) × r^(limiting magnitude − 6.5) |
| Eclipses, oppositions, elongations, planet pairings, seasons | `SearchLunarEclipse()`, `SearchLocalSolarEclipse()`, `SearchRelativeLongitude()`, `SearchMaxElongation()`, `Seasons()` |
| Satellite positions and passes | satellite.js (SGP4) on CelesTrak orbital elements; a pass is visible when the satellite is sunlit and the Sun is more than 6° below the horizon |

**Deliberate departures from a true-scale view.** These keep everything large and on screen; they do not change any time, direction or phase.

- **Size.** The Sun and Moon are drawn about ten times their real angular size. Both are enlarged equally, so their relative sizes stay true, including the Moon's perigee and apogee changes.
- **Sky mapping.** In the hall, the southern sky is compressed to fit the camera's view, so constellations appear stretched. *Look around* shows the true, uncompressed sky. The vertical scale is stretched near the horizon so a disc's edge meets it at the real rise or set time.
- **Stars.** Star positions are not corrected for precession since J2000; the error is under half a degree.
- **Planet visibility.** When a planet first appears in twilight is estimated from its magnitude, not from a sky-brightness model.

Checked for Lucknow (26.85° N, 80.95° E) on 3 December 2026: sunrise 06:39 and sunset 17:12 IST, a waning crescent 28% lit, the next new moon on 9 December and the next full moon on 24 December.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI["ui.js<br/>sections, storage, weather, air quality, focus"]
    CMD["cmd.js<br/>Ctrl+K command bar"]
    MAIN["main.js<br/>scroll, keyboard, sky clock"]
    ASTRO["astro.js<br/>astronomy-engine"]
    SCENE["scene/scene.js<br/>renderer, hall, particles, labels"]
    SKY["scene/sky.js<br/>sky dome, Sun, Moon, stars, planets,<br/>clouds, meteors, satellites"]
    TONIGHT["tonight.js<br/>score, showers, passes, Panchang, almanac"]
    MOON["moonview.js<br/>Moon explorer"]
    SW["sw.js<br/>offline cache"]
  end
  OM[("Open-Meteo<br/>forecast, air quality, geocoding")]
  CT[("CelesTrak orbits<br/>fetched by the build")]
  LS[("localStorage")]

  MAIN --> UI
  MAIN --> CMD
  MAIN -- "every second" --> ASTRO
  ASTRO -- "sky state" --> SCENE
  ASTRO -- "readout" --> UI
  SCENE --> SKY
  UI <--> LS
  UI --> OM
  SW -. caches .-> OM
  MAIN --> TONIGHT
  MAIN --> MOON
  TONIGHT -- "meteors, satellites" --> SCENE
  CT --> TONIGHT
```

| Module | Responsibility |
|---|---|
| `src/main.js` | Starts up the app and loads the scene, astronomy code and star catalogue only when needed. Drives the one-second sky clock and the time slider, maps scroll position to the camera, and handles keyboard shortcuts and the service worker. |
| `src/ui.js` | Every DOM section, all storage under keys starting `oc.`, weather and air-quality requests every 15 minutes, the focus timer, backup and restore. |
| `src/cmd.js` | The command bar: an arithmetic parser written without `eval`, unit conversion, time-zone lookup, focus and search commands. |
| `src/astro.js` | A thin wrapper over astronomy-engine: positions, phase, libration, rise and set times, the day's paths, planets and named stars. |
| `src/scene/scene.js` | three.js renderer, camera path, the hall (wet reflective floor, light shafts, dust), the morphing particle field, sky labels, quality levels, post-processing (bloom, ACES tone mapping, lens pass). |
| `src/scene/sky.js` | Sky dome, Sun shader (granulation, limb darkening), Moon shader (seas and craters, Lommel-Seeliger lighting, earthshine), GPU star field, planets, paths. |
| `src/scene/clouds.js`, `src/scene/meteors.js` | The three cloud layers and the meteor streaks. |
| `src/scene/shaders.js`, `src/scene/shapes.js` | GLSL shaders and the shapes the particles move between. |
| `src/tonight.js` | The Sky section: tonight's score, meteor showers, satellite passes and reminders, Panchang, almanac and calendar export. |
| `src/sky/` | Pure calculations with no rendering: `panchang.js`, `events.js` (showers, almanac, .ics), `sats.js` (SGP4 passes), `moonframe.js` (lunar coordinates). |
| `src/moonview.js`, `src/postcard.js`, `src/sound.js` | Moon explorer, sky postcard and the generated ambient sound. |
| `scripts/` | Build-time data: the land mask, the star catalogue and the CelesTrak orbits (`sats.mjs`, run by every deploy). |

**Stack:** three.js r187 on WebGL2, Vite 8, plain JavaScript (ES2020). There is no UI framework and no runtime dependency on a server.

## Performance

Measured on a Dell Inspiron 15 3530 (Intel Core i5-1334U, Iris Xe integrated graphics) in Chrome, at a 1536 × 674 viewport with 1.25 device pixel ratio:

| Level | Render scale | Reflection | Particles | Measured |
|---|---|---|---|---|
| Ultra | up to 1.5×, 4× MSAA | 0.5×, includes particles | 48,000 | meant for dedicated GPUs |
| High | 1.0× | 0.35× | 40,000 | **88 fps** |
| Medium | 0.85× | 0.25× | 24,000 | 109 fps |
| Low | 0.75× | off | 12,000 | 120 fps |

<sub>Low appears to be capped by the display's refresh rate. Contributions must keep High at 60 fps or above on integrated graphics.</sub>

**Payload:**
- The first screen needs the page, styles, fonts and a ~27 KB app script.
- The scene (~610 KB, about 150 KB compressed), astronomy code (~60 KB) and star catalogue (52 KB) load right after.
- The continent data is an 11 KB land mask (5 KB compressed), down from 326 KB of coordinates (116 KB compressed). The browser rebuilds the points from the mask.
- The Moon explorer's 335 KB surface map loads only when the explorer is opened.

## Privacy and data

- **Nothing is collected.** There are no accounts, analytics, cookies or trackers.
- **Saved data stays in the browser.** Links, tasks, notes, city, clocks, focus sessions and settings are kept in the visitor's own `localStorage`. They never leave the device except in a backup file the visitor downloads.
- **Outbound requests.** The only ones go to Open-Meteo, sending the chosen city's latitude and longitude, and to its geocoding service when searching for a city. Satellite orbits are fetched by the site's build, never by visitors' browsers. Browser location is used only after the visitor clicks **Use my location**. Notification permission is requested only when a focus session starts.

## Accessibility

- **Keyboard:** every control can be reached by keyboard and shows a visible focus outline. The command bar uses the standard listbox pattern and keyboard navigation.
- **Reduced motion:** the system setting is respected. Camera moves snap instead of gliding, the opening fly-in and page reveal are skipped, and the pointer force field is turned off.
- **Contrast and labels:** text sits on a dark gradient with a text shadow, so it stays readable over a bright daytime sky. Inputs have labels.
- **Without WebGL2:** the full interface works as a plain page; only the 3D scene is missing.

## Browser support

Requires WebGL2 for the 3D scene and an ES2020-capable browser.

- **Tested:** Chrome on Windows (Intel Iris Xe) and headless Chromium, including a 390 × 844 phone viewport.
- **Not yet tested:** Firefox and Safari.

## Keyboard shortcuts

| Keys | Action |
|---|---|
| <kbd>Ctrl</kbd>+<kbd>K</kbd> | Open or close the command bar |
| <kbd>/</kbd> | Focus web search |
| <kbd>1</kbd>–<kbd>6</kbd> | Jump to Now, Sky, Weather, Links, Notes or World |
| <kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd>, <kbd>+</kbd> <kbd>−</kbd> | In Look around and the Moon explorer: turn and zoom |
| <kbd>Esc</kbd> | Leave Look around |
| <kbd>↑</kbd> <kbd>↓</kbd> <kbd>Enter</kbd> <kbd>Esc</kbd> | Move, choose and close inside the command bar |
| `+ text` | Add a task (command bar) |
| `focus 40` | Start a 40-minute focus session (command bar) |
| `12*(7+3)`, `5 km in mi`, `100 f to c` | Calculate and convert (command bar) |
| `time tokyo` | World time (command bar) |
| `g`, `yt`, `w`, `ddg` + query | Search Google, YouTube, Wikipedia or DuckDuckGo (command bar) |
| `?sky=2026-12-24T22:30` | Preview the sky at another moment (add to the address) |

## Development

Requirements: Node.js 20.19+ or 22.12+.

```bash
git clone https://github.com/opencleave-dev/opencleave.git
cd opencleave
npm ci
npm run dev            # http://localhost:5173 with hot reload
npm run build          # production build in dist/
npm run preview:file   # one self-contained HTML file in preview/, opens with a double-click
npm run stars          # regenerate the star catalogue data
npm run land           # regenerate the globe's land points
```

## Project layout

```
opencleave/
├── index.html                 page shell
├── src/
│   ├── main.js                startup, scroll, keyboard, sky clock
│   ├── ui.js                  sections, storage, weather, focus, backup
│   ├── cmd.js                 command bar
│   ├── astro.js               astronomy-engine wrapper
│   ├── style.css
│   ├── scene/                 three.js scene, sky, shaders, particle shapes
│   └── data/                  generated: land.json, stars.json
├── public/                    copied as-is: service worker, manifest, icons, CNAME
├── scripts/                   data generation; vendor/ holds the source star catalogue
├── docs/                      README images
├── .github/workflows/         deploy.yml (build and publish to GitHub Pages)
├── LICENSE  NOTICE  TRADEMARKS.md
└── CONTRIBUTING.md  CODE_OF_CONDUCT.md  SECURITY.md  CHANGELOG.md
```

## Deployment

Every push to `main` runs [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml). It builds the site with Node 22 and publishes `dist/` to GitHub Pages.

| Setting | Value |
|---|---|
| Pages source | GitHub Actions |
| Custom domain | `opencleave.com`, with HTTPS enforced |
| DNS (Hostinger) | `@` A records `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`; `www` CNAME `opencleave-dev.github.io` |

If `public/sw.js` changes how it caches, bump its `CACHE` name so returning visitors pick up the new rules.

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md), and report security issues privately as described in [SECURITY.md](SECURITY.md). Changes are recorded in [CHANGELOG.md](CHANGELOG.md).

## Third-party software and data

| Component | Use | License |
|---|---|---|
| [three.js](https://threejs.org) 0.187 | 3D rendering, post-processing | MIT |
| [astronomy-engine](https://github.com/cosinekitty/astronomy) 2.1.19 | Positions, phase, libration, rise and set, sidereal time | MIT |
| [Yale Bright Star Catalogue](http://tdc-www.harvard.edu/catalogs/bsc5.html), 5th rev. ed. (Hoffleit & Warren 1991), via [brettonw/YaleBrightStarCatalog](https://github.com/brettonw/YaleBrightStarCatalog) | Star positions, magnitudes, temperatures | Astronomical catalogue data |
| [world-atlas](https://github.com/topojson/world-atlas) 2.0.2 | Land outlines (Natural Earth 1:110m) | ISC; Natural Earth data is public domain |
| [topojson-client](https://github.com/topojson/topojson-client), [d3-geo](https://github.com/d3/d3-geo) | Build-time land sampling | ISC |
| [Unbounded](https://fonts.google.com/specimen/Unbounded), [Instrument Sans](https://fonts.google.com/specimen/Instrument+Sans) via Fontsource | Typefaces | SIL Open Font License 1.1 |
| [Open-Meteo](https://open-meteo.com) | Forecast, air quality, geocoding | Data under CC BY 4.0. The free API is for non-commercial use. |
| [Vite](https://vite.dev) 8 | Build tooling | MIT |

Full attributions are in [NOTICE](NOTICE).

## License and trademarks

- **Code:** licensed under the [Apache License 2.0](LICENSE). Copyright 2026 The OpenCleave Authors.
- **Name and logo:** "OpenCleave" and its logo are trademarks of the project and are **not** licensed for use by modified versions. See [TRADEMARKS.md](TRADEMARKS.md) for what is allowed.
