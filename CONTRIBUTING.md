# Contributing to OpenCleave

Thank you for helping. This guide keeps changes easy to review and the site fast.

## Ground rules

- **Be kind:** follow the [Code of Conduct](CODE_OF_CONDUCT.md).
- **Licence:** by contributing, you agree your contribution is licensed under the [Apache License 2.0](LICENSE). Section 5 of the licence covers this, so no separate agreement is needed.
- **Security problems:** report them privately (see [SECURITY.md](SECURITY.md)), never in a public issue.

## Development

Requirements: Node.js 20.19+ or 22.12+.

```bash
npm ci
npm run dev            # local server with hot reload
npm run build          # production build in dist/
npm run preview:file   # single self-contained HTML file in preview/
```

Data scripts, needed only when you change the source data:

```bash
npm run land           # regenerate src/data/land.json from world-atlas
npm run stars          # regenerate src/data/stars.json from the Yale Bright Star Catalogue
```

To check the sky at another moment, open `http://localhost:5173/?sky=2026-12-24T22:30`.

## Making a change

1. **Open an issue first** for anything bigger than a small fix, so the approach can be agreed.
2. **Keep pull requests focused:** one change per pull request, described in plain words with before and after screenshots for visual changes.
3. **Hold the performance budget:** the High quality level must stay at 60 fps or above on integrated graphics (reference machine: Intel Iris Xe). Say in the pull request what you measured.
4. **Keep it accessible:** everything must work by keyboard, the reduced-motion setting must be respected, and text must stay readable over the brightest daytime sky.
5. **Keep astronomy honest:** anything that claims to be real (positions, times, phases) must come from astronomy-engine or a cited source. Artistic departures must be listed in the README.
6. **Add file headers:** start new source files with:

   ```js
   // SPDX-License-Identifier: Apache-2.0
   // Copyright 2026 The OpenCleave Authors
   ```

## Commit messages

Write the summary in the imperative and under 72 characters, for example `Add Venus phase to the planet readout`. Add a body when the reason isn't obvious.
