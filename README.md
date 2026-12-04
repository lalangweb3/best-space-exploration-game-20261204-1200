# ASTRAL HARVEST — Survey 6 Planets on Limited Fuel

[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/lalangweb3/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/lalangweb3/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)

**ASTRAL HARVEST** is a 3D space exploration game: pilot a survey ship across one
star sector, reach 6 planets, scan anomalies, harvest ore and fuel — before your
fuel runs dry. Built for the [make.fun bounty "Make the best space exploration
game"](https://make.fun/c/best-space-exploration-game-20261204-1200) ($175 USDC, 50 places).

## The game

- **1 star sector, 6 planets** — each with its own ore and fuel yield (M1: planet Aurelia).
- **Fly with keyboard + mouse** — W/S thrust, A/D steer, T autopilot, drag to look.
- **Limited fuel** — every burn costs fuel; reach the planet before the tank is empty.
- **Discovery log** — every survey, approach and harvest is written to the ship's log.
- **3D, offline** — Three.js vendored locally under `game/vendor/`; no network request while playing.

## How to play

1. Serve `game/` statically (e.g. `python3 -m http.server` inside `game/`) and open `http://localhost:8000` in desktop Chrome.
2. Click **LAUNCH SURVEY** (or press Enter).
3. Thrust (**W**) and steer (**A/D**) toward planet **Aurelia** — or press **T** for autopilot.
   On touch screens use the virtual joystick or the 4-way D-pad (switch with
   **KONTROL: JOYSTICK / PANAH** in the start menu; the choice is remembered).
4. Cross the gold approach ring: Aurelia is surveyed, **+12 ORE** harvested, mission complete.
5. Press **R** to fly again.

## Milestones

- **M1 — Greybox & Core Loop** (this commit): star sector + greybox ship + keyboard/mouse
  flight + 1 reachable planet + ore/fuel HUD + discovery log + mission-complete screen.
- M2 — 6 planets, scanning, mining, fuel management, asteroid hazards.
- M3 — menus, full HUD, screenshots, visual QA.
- M4 — final art (procedural planet textures, atmosphere glow, gradient rings,
  nebulae, defined ship), juice (thrust trail, mining sparks, asteroid
  explosion, scan pulse, win burst, fades), joystick / D-pad control schemes,
  cross-device standard (safe area, touch toggle, graphics Low/Medium, loading
  bar, auto-pause + auto-save).

## Repo layout

- `main.ts` — entry program (Node 22, stdlib only): copies `game/` + `screenshots/` to
  `/output` and writes `/output/dossier.json` via `vendor/makefun-game.ts`.
- `game/` — the game itself: `index.html`, `src/*.js`, `vendor/three.module.min.js` (Three.js 0.160.0, MIT).
- `screenshots/` — 3 real renders of the game's own code (start, mid-flight, mission complete).
- `vendor/makefun-game.ts` — make.fun kit library, unchanged.

## License

MIT — see [LICENSE](LICENSE).
