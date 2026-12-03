<div align="center">

# opencleave

**A personal home base set in a live 3D observatory, with the Sun and Moon where they really are in your sky.**

[opencleave.com](https://opencleave.com) · [Features](#features) · [How the sky is calculated](#how-the-sky-is-calculated) · [Architecture](#architecture) · [Release procedure](#release-procedure)

![opencleave by day: the Sun on its real arc over Lucknow, with sunrise, sunset and moon phase under the clock](docs/day.jpg)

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
- [Repository layout](#repository-layout)
- [Hosting and DNS](#hosting-and-dns)
- [Release procedure](#release-procedure)
- [Third-party software and data](#third-party-software-and-data)
- [License](#license)

## Overview

opencleave is a browser start page built as a real-time 3D scene. One screen gives you:

- the time, and a search box with a command bar;
- the weather and air quality;
- your links, tasks and notes;
- clocks for other cities, with a particle globe.

Behind them is a dark observatory hall that opens onto the sky. The Sun and Moon move through that sky at their true positions for your city, rising and setting on the horizon at their real times. The Moon shows its real phase.

It is a static site with no backend. Everything runs in the visitor's browser, and anything a visitor saves stays in that browser.

| | |
|:---:|:---:|
| ![Sunset: the Sun touching the horizon at 16:54 in early December](docs/sunset.jpg) | ![A waxing crescent low in the south-west after dusk](docs/crescent.jpg) |
| **Golden hour.** The sky, light and fog warm as the Sun nears the horizon. | **Waxing crescent.** Lit on the side facing the set Sun, with the dark side faintly visible. |
| ![The full moon high in the east, with its seas visible](docs/full-moon.jpg) | ![The weather section with a live air-quality badge](docs/weather.jpg) |
| **Full moon.** The major seas and bright craters sit at their real positions on the Moon. | **Weather and air quality.** Polluted air thickens the haze in the hall. |

<sub>The night screenshots use the <code>?sky=</code> preview parameter, so the clock shows the real time while the sky shows the chosen moment.</sub>

## Features

### The live sky

- **Real positions.** The Sun's and Moon's altitude and azimuth are recalculated every second for the selected city, using astronomy-engine.
- **Real rising and setting.** The view faces south, with east on the left and west on the right. The floor is the horizon, and a disc's upper edge meets it at the real rise or set time.
- **Correct phase and orientation.** The Moon is lit from the real Sun's direction. It is turned to match how it looks in the observer's sky, and it rocks slightly over the month as the real Moon does (libration). Earthshine faintly lights the dark side of a crescent.
- **Surface detail.** The Moon's near side is generated in code. Its 13 major seas and its brightest craters (Tycho with its ray system, Copernicus, Kepler, Aristarchus and the dark floor of Plato) sit at their real positions on the Moon.
- **Sky that follows the Sun.** Sky colour, ambient light, fog colour and exposure change through day, golden hour, twilight and night. Stars fade in after dusk. Cloud cover greys the sky and dims the Sun.
- **Today's paths.** The day's arcs for the Sun and Moon are drawn as fine dotted lines.
- **Readout and time slider.** Sunrise, sunset, daylight length, the Moon's phase, how much of it is lit, and the next full or new moon, shown in the city's own time zone. A slider moves the sky ±12 hours and snaps back to now.

### Home base

| Section | What it does |
|---|---|
| **Now** | Clock, greeting, date, sky readout, and web search on Google, DuckDuckGo, Bing or YouTube. A bare domain typed into search opens that site. |
| **Weather** | Current conditions, the next 12 hours, a 7-day outlook, and air quality (US AQI, PM2.5, PM10). Cities come from a search box or the browser's location. Rain falls from a particle cloud while it is raining. |
| **Links** | Quick-launch tiles. Add and remove them in Edit mode. |
| **Notes** | A task list and a scratchpad that saves as you type. |
| **World** | Clocks for any IANA time zone, showing the difference from local time. A particle globe of the continents marks the selected city. |
| **Command bar** | <kbd>Ctrl</kbd>+<kbd>K</kbd>: sections, links, tasks and actions, plus maths, unit conversion, world time and search prefixes. |

![The Ctrl+K command bar converting 5 km to miles](docs/command-bar.jpg)

### Platform

- **Installable.** A web app manifest and service worker let opencleave install as a standalone app and load offline, showing the last forecast it fetched.
- **Backup and restore.** Exports and imports every saved item as one JSON file.
- **Adaptive graphics.** Four quality levels. Auto starts on High and steps down when the frame rate falls below 45 fps.
- **Power-aware.** Rendering stops while the tab is hidden, and drops to about 30 fps after 45 seconds without input.

## How the sky is calculated

| Quantity | Source |
|---|---|
| Sun and Moon altitude and azimuth | `Equator()` → `Horizon()` with normal atmospheric refraction, observer elevation 120 m |
| Phase angle and illuminated fraction | `Illumination(Moon)` |
| Phase name, next full and new moon | `MoonPhase()`, `SearchMoonPhase()` |
| Apparent size and libration | `Libration()` (distance, apparent diameter, sub-Earth latitude and longitude) |
| Rise and set times | `SearchRiseSet()` for the local day |
| Direction of the bright edge, lunar north | The Sun's direction and the celestial pole, projected onto the Moon's disc as the observer sees it |

**Deliberate departures from a true-scale view.** These keep both bodies large and on screen; they do not change any time or direction.

- **Size.** Both discs are drawn about ten times their real angular size. The Sun and Moon are equally enlarged, so their relative sizes stay true, including the Moon's perigee and apogee changes.
- **Sky mapping.** The southern sky is compressed to fit the camera's view, and the vertical scale is stretched near the horizon so a disc's edge meets it at the real rise or set time.
- **Stars.** The stars are a decorative field, not a star catalogue.

Checked for Lucknow (26.85° N, 80.95° E) on 3 December 2026: sunrise 06:39 and sunset 17:12 IST, a waning crescent 28% lit, the next new moon on 9 December and the next full moon on 24 December.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI["ui.js<br/>sections, storage, weather, air quality"]
    CMD["cmd.js<br/>Ctrl+K command bar"]
    MAIN["main.js<br/>scroll, keyboard, sky clock"]
    ASTRO["astro.js<br/>astronomy-engine"]
    SCENE["scene/scene.js<br/>renderer, hall, particles, post-processing"]
    SKY["scene/sky.js<br/>sky dome, Sun, Moon, paths"]
    SW["sw.js<br/>offline cache"]
  end
  OM[("Open-Meteo<br/>forecast, air quality, geocoding")]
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
```

| Module | Responsibility |
|---|---|
| `main.js` | Starts up the app and loads the 3D scene and astronomy code only when needed. Drives the one-second sky clock and the time slider, maps scroll position to the camera, and handles keyboard shortcuts and service-worker registration. |
| `ui.js` | Every DOM section, all storage under keys starting `oc.`, weather and air-quality requests every 15 minutes, backup and restore. |
| `cmd.js` | The command bar: an arithmetic parser written without `eval`, unit conversion, time-zone lookup, and search prefixes. |
| `astro.js` | A thin wrapper over astronomy-engine, returning positions, phase, libration, rise and set times, and the day's paths. |
| `scene/scene.js` | three.js renderer, camera path, the hall (wet reflective floor, light shafts, dust), the morphing particle field (galaxy, cloud with rain, constellations, helix, globe), quality levels, and post-processing (bloom, ACES tone mapping, lens pass). |
| `scene/sky.js` | Sky dome shader, Sun shader (granulation, limb darkening), Moon shader (seas and craters, Lommel-Seeliger lighting, earthshine), halos and paths. |
| `scene/shaders.js`, `scene/shapes.js` | GLSL shaders and the shapes the particles move between. |

**Stack:** three.js r187 on WebGL2, Vite 8, plain JavaScript (ES2020). There is no UI framework.

## Performance

Measured on a Dell Inspiron 15 3530 (Intel Core i5-1334U, Iris Xe integrated graphics) in Chrome, at a 1536 × 674 viewport with 1.25 device pixel ratio:

| Level | Render scale | Reflection | Particles | Measured |
|---|---|---|---|---|
| Ultra | up to 1.5×, 4× MSAA | 0.5×, includes particles | 48,000 | meant for dedicated GPUs; not re-measured after the sky update |
| High | 1.0× | 0.35× | 40,000 | **88 fps** |
| Medium | 0.85× | 0.25× | 24,000 | 109 fps |
| Low | 0.75× | off | 12,000 | 120 fps |

<sub>Low appears to be capped by the display's refresh rate.</sub>

**Payload:**
- The first screen needs the page, styles, fonts and a 25 KB app script.
- The 3D scene (606 KB, about 150 KB compressed) and astronomy code (59 KB) load right after.
- The continent data for the globe (326 KB) loads separately.
- Built files have content-hashed names, so after the first visit the service worker serves them from its cache.

## Privacy and data

- **Nothing is collected.** There are no accounts, analytics, cookies or trackers.
- **Saved data stays in the browser.** Links, tasks, notes, city, clocks and settings are kept in the visitor's own `localStorage`. They never leave the device except in a backup file the visitor downloads.
- **Outbound requests.** The only ones go to Open-Meteo, sending the latitude and longitude of the chosen city, and to its geocoding service when searching for a city. Browser location is used only after the visitor clicks **Use my location**.
- **Visitors are isolated.** Each visitor sees only their own saved data.

## Accessibility

- **Keyboard:** every control can be reached by keyboard and shows a visible focus outline. The command bar uses the standard listbox pattern and keyboard navigation.
- **Reduced motion:** the system setting is respected. Camera moves snap instead of gliding, the opening fly-in and page reveal are skipped, and the pointer force field is turned off.
- **Contrast and labels:** text sits on a dark gradient with a text shadow, so it stays readable over a bright daytime sky. Inputs have labels, and live regions announce changes to the sky readout.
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
| <kbd>1</kbd>–<kbd>5</kbd> | Jump to Now, Weather, Links, Notes or World |
| <kbd>↑</kbd> <kbd>↓</kbd> <kbd>Enter</kbd> <kbd>Esc</kbd> | Move, choose and close inside the command bar |
| `+ text` | Add a task (command bar) |
| `12*(7+3)`, `5 km in mi`, `100 f to c` | Calculate and convert (command bar) |
| `time tokyo` | World time (command bar) |
| `g`, `yt`, `w`, `ddg` + query | Search Google, YouTube, Wikipedia or DuckDuckGo (command bar) |
| `?sky=2026-12-24T22:30` | Preview the sky at another moment (add to the address) |

## Repository layout

This repository holds the **production build** that GitHub Pages serves. The source (Vite project, shaders, scripts) is kept in a separate working copy and built into these files.

```
/
├── index.html               entry page
├── index-[hash].js|.css     app shell, loaded first
├── scene-[hash].js          three.js scene, loaded right after
├── astro-[hash].js          astronomy-engine wrapper
├── land-[hash].js           continent outline data for the globe
├── *.woff2                  Unbounded and Instrument Sans, self-hosted
├── sw.js                    offline cache
├── manifest.webmanifest     app manifest
├── icon-*.png, favicon.svg  icons
├── CNAME                    custom domain: opencleave.com
└── docs/                    README images
```

Files from earlier builds, which no page references any more, may remain until they are cleaned up.

## Hosting and DNS

| Setting | Value |
|---|---|
| Host | GitHub Pages, deployed from branch `main`, folder `/` (root) |
| Custom domain | `opencleave.com`, with HTTPS enforced |
| DNS provider | Hostinger |
| `@` A records | `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153` |
| `www` CNAME | `opencleave-dev.github.io` |

## Release procedure

1. In the source working copy, run `npm ci`, then `npm run build`.
2. Upload the contents of `dist/` to the root of `main`, replacing files with the same name.
3. GitHub Pages republishes within about a minute.
4. Open the site and check that the **Graphics** readout under World shows a quality level. That confirms the 3D scene loaded.
5. If `sw.js` changes how it caches, bump its `CACHE` name so returning visitors pick up the new rules.

## Third-party software and data

| Component | Use | License |
|---|---|---|
| [three.js](https://threejs.org) 0.187 | 3D rendering, post-processing | MIT |
| [astronomy-engine](https://github.com/cosinekitty/astronomy) 2.1.19 | Sun and Moon positions, phase, libration, rise and set | MIT |
| [world-atlas](https://github.com/topojson/world-atlas) 2.0.2 | Land outlines for the globe (from Natural Earth 1:110m) | ISC; Natural Earth data is public domain |
| [topojson-client](https://github.com/topojson/topojson-client), [d3-geo](https://github.com/d3/d3-geo) | Build-time sampling of land points | ISC |
| [Unbounded](https://fonts.google.com/specimen/Unbounded), [Instrument Sans](https://fonts.google.com/specimen/Instrument+Sans) via Fontsource | Typefaces | SIL Open Font License 1.1 |
| [Open-Meteo](https://open-meteo.com) | Forecast, air quality and geocoding | Data under CC BY 4.0. The free API is for non-commercial use. |
| [Vite](https://vite.dev) 8 | Build tooling | MIT |

The site credits weather and air-quality data to Open-Meteo, as CC BY 4.0 requires.

## License

No open-source license has been granted. Copyright © 2026 opencleave. All rights reserved. The third-party components above remain under their own licenses.
