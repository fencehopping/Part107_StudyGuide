# FAA Remote Pilot Certificate Prep

FAA Remote Pilot Certificate Prep is a complete local-first study application for a first-time applicant pursuing an FAA Remote Pilot Certificate under Part 107. It prepares learners for the required Unmanned Aircraft General – Small (UAG) knowledge test using a verified fact catalog and deterministic question templates—never a runtime AI model.

The app includes adaptive practice, topic study, missed-concept review, bookmarks and private notes, 5/10/20/30-question quick quizzes, a 60-question/120-minute mock exam, chart and weather practice, the public FAA sample set, transparent readiness conditions, a separated coastal-operations module, local progress persistence, JSON backup/restore, dark mode, and PWA installation.

## Run locally

Requirements: Node.js 22.13 or newer.

```bash
npm install
npm run dev
```

Open the displayed local URL (normally `http://localhost:3000`).

Production build:

```bash
npm run build
npm run start
```

GitHub Pages build:

```bash
npm run build:pages
```

Pushes to `main` deploy the static build to `https://fencehopping.github.io/Part107_StudyGuide/` through the repository's GitHub Pages workflow.

## Verify the project

```bash
npm run lint
npm run content:audit
npm run test
```

`content:audit` fails for missing sources or distractor explanations, invalid ACS/source references, superseded sources, uncovered ACS elements, calculation mismatches, duplicate stems, or out-of-range mock allocations. It also regenerates:

- `content/source-manifest.json`
- `content/fact-catalog.json`
- `content/coverage-report.json`

## Install on iPhone

1. Run or host the production build over HTTPS (localhost is also accepted for development).
2. Open the app in Safari.
3. Tap Share, then **Add to Home Screen**.
4. Open once while online. The service worker caches the application shell and subsequently used assets for offline study.

All learner data is stored in IndexedDB on the current device. There is no account, server database, analytics SDK, API key, or paid service. Use Settings → Export progress before clearing browser data or changing devices.

## Content snapshot

- FAA-S-ACS-10B: all 176 knowledge element codes covered
- 272 reviewed base questions
- 800 deterministic, validated generated question instances
- 46 publicly released FAA UAG sample questions in a separate set
- Current Boston VFR TAC image-format exercises plus FAA-CT-8080-2H figure support
- Source retrieval/verification date: August 7, 2026

See [Source precedence](docs/SOURCE-PRECEDENCE.md), [Readiness model](docs/READINESS.md), [Content updates](docs/CONTENT-UPDATES.md), and the [Implementation report](docs/FINAL-REPORT.md).

## Important notice

This is an educational study aid, not legal advice, operational authorization, or a prediction of passing. It is not affiliated with or endorsed by the FAA. Always check current regulations, chart editions, NOTAMs, TFRs, airspace authorizations, local property rules, and operating conditions before a real flight.
