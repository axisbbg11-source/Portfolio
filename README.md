# Bibek Borgohain — 3D Multiverse Portfolio

An interactive, scroll-driven 3D portfolio built with **React**, **Three.js**, **React Three Fiber**, and **Lenis** smooth scrolling.

## Tech Stack
- **React 18 + Vite 6** — Fast development and production bundling (`vite-plugin`/Rollup)
- **Three.js + `@react-three/fiber` + `@react-three/drei`** — Real-time WebGL 3D scene, instanced geometry, custom GLSL shaders, and `OrbitControls`
- **Custom GLSL Shaders** —
  - 3D Milky Way nebula skybox (`BackSide` sphere) with 3-scale procedural stars and pixel-accurate click water-droplet ripples (`gl_FragCoord`)
  - Swirling 3D Particle Sun (`4,500` solar particles) with yellow-to-orange thermal gradient and slow-motion radial blast on `06 THANKS`
  - Atmospheric Fresnel rim glow shaders around each orbiting planet and gradient-faded shooting star/comet tails
- **Lenis** — Smooth scroll choreography driving 7 discrete chapters (`00 HI` through `06 THANKS`) over a `600vh` scroll track
- **Self-Hosted Typography** — `@fontsource/syne`, `@fontsource/inter`, and `@fontsource/jetbrains-mono`
- **Lucide React** — Crisp UI icons

## Key Features
- **Interactive 3D Solar System:** Central Particle Sun surrounded by a curved `BIBEK BORGOHAIN` halo and 4 clickable orbiting link planets (`GITHUB`, `DISCORD CREW`, `X (@Bibek_bg1)`, `LINKEDIN`).
- **360° Starfield & Golden Clusters:** `26,000`-star universe (`8,000` on mobile/low-power), `12`+ balanced golden/white star clusters, `16` shooting stars, `2` glowing comets, and `56` tumbling 3D meteoroids.
- **Kinetic HUD & Star Cursor:** Scramble-decode kickers, 3D perspective blur-focus character reveals, halftone dot transitions, and a 4-point star cursor with sparkle trail.
- **Finale (`06 THANKS`):** Blurred dotted backdrop with an incoming star strike that triggers a slow-motion solar particle blast.

## Project Structure
- `src/config/portfolioConfig.js` — Palette, chapter copy, links, and portfolio metadata
- `src/components/MultiverseSolarSystem.jsx` — Milky Way skybox, Particle Sun, clickable planets, comets, meteoroids, and star clusters
- `src/components/Scene.jsx` — Lighting and damped front-hemisphere `OrbitControls`
- `src/components/ChapterHUD.jsx` — Fixed 3-zone editorial HUD, scramble/character animations, and bottom timeline rail
- `src/App.jsx` & `src/index.css` — Lenis scroll sync, star cursor trail, and responsive styles

## Development & Build
```bash
npm install
npm run dev      # Starts Vite dev server on http://localhost:5173/
npm run build    # Outputs production bundle to dist/
```
