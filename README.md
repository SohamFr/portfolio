![Soham Poddar — a two-sided portfolio](docs/pressing.svg)

# Soham Poddar · Portfolio

**[Visit the live portfolio](https://portfolio-3d-9oaz.onrender.com/)**

I build maps, games and tools for the web. I wanted my portfolio to feel like pulling a record out of its sleeve. The first thing you see is a spinning LP. The last thing you might leave with is an album cover scored to your own song.

**[Explore the six projects](#side-a--selected-work)** · **[Play Side B](#side-b--bring-a-song)** · **[Résumé](public/Soham-Poddar-Resume.pdf)**

## Side A · Selected work

Move over the record to slow it down and uncover the portrait. Scroll to send the same disc into the center of a spiral. Select a card to open a section, then close it to pick up where you left off. The record at the center takes you home in a single motion, even after several turns.

In a hurry? **Projects** opens the whole collection in one click. **Index** goes straight to any section.

| Project | What I built |
| --- | --- |
| [Viraasat](https://github.com/SohamFr/Viraasat) | A map of Indian monuments with a digital passport for collecting stamps. |
| [Atlas](https://github.com/SohamFr/Atlas) | A dashboard for air quality, weather, earthquakes and the orbit of the ISS. |
| [Palmer Penguins](https://github.com/SohamFr/Penguins-data-cleaning) | An R workflow for cleaning field measurements and classifying penguin species. |
| [Aegis](https://github.com/SohamFr/Aegis) | A 3D globe for tracking satellites and orbital debris. |
| [Skill Tree](https://github.com/SohamFr/Skill-Tree) | A way to check developer skills against repository and deployment evidence. |
| [Trust Anchor](https://github.com/SohamFr/TrustAnchor) | Interactive cybersecurity lessons with progress and achievements. |

## Side B · Bring a song

Select **Side B** from the first screen. Try Jaipur, Tin Roof, Last Metro or Sunday. Each sleeve has Easy, Medium and Hard patterns. Hover over the tiny record during play or tap it for song credits. [Full credits](public/privacy.html#music)

Or choose a local song you have permission to use. The browser finds an active passage of up to 30 seconds, detects beats and turns them into a four-lane chart. After the round, **Save sleeve** exports a 1200 × 1200 PNG with your grade, score and timing marks. Local tracks get the title *Guest pressing*. The audio and its filename stay on your device.

| Where | Controls |
| --- | --- |
| Spiral | Scroll, drag or use arrow keys. Enter opens a card. Escape closes it. |
| Rhythm game | D · F · J · K or tap the four lanes. Space pauses and resumes. |
| Record Drop | Find it in About. Move the basket with the arrow keys or drag. |

Five consecutive misses drain a full life bar. Hits restore life and reset the miss streak. Grades range from D to SSS. Only cleared rounds count toward your personal best.

## Inside the pressing

- [Vinyl material](src/pressing.js) — The grooves and label rotate under fixed studio lighting. A damped cursor mask keeps the portrait upright as the disc brakes.
- [Spiral](src/vortex.js) — Six curved meshes share the scene with the record. A [scroll timeline](src/spiral.js) reuses them across turns.
- [Music](src/music.js) analyses local audio. [Side B](src/records.js) loads one lossless excerpt on demand and maps its recorded attacks to three difficulty levels. [Lane logic](src/lanes.js) handles timing windows, life and grades.
- [Project feed](server/feeds.mjs) — Only the six selected public repositories are shown. The cards remain usable during a GitHub outage.

Reduced motion uses stationary fades. If WebGL cannot start, a flat card strip keeps the sections accessible. No sign-in or location permission is needed. [Read the privacy policy](public/privacy.html).

## Run locally

Use Node.js 22.12 or newer and npm.

```sh
git clone https://github.com/SohamFr/portfolio-3d.git
cd portfolio-3d
npm ci
npm run dev
```

```sh
npm run build
npm test
npm run preview
```

Build before testing. The offline test executes the generated bundle. The build writes the hosted site to `dist/` and refreshes `offline/` so you can also open the root `index.html` directly. Keep `public/` beside it. No API keys are required.

## Hosting

On Render, build with `npm ci && npm run build:render` and publish `dist`. The static site includes a project snapshot. The optional live endpoint runs with `npm run start:feed` and serves `/api/projects`. The site works independently of the feed.

Built with Three.js, Lenis, Vite, Web Audio and Canvas. Work Sans and Baskervville are served locally. [Third-party notices](public/licenses) cover the bundled libraries and typefaces.
