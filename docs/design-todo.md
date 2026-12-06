# Mudline GP 3D — design brief & TODO

## Brief (2026-12-06 rebuild)
Minhk: the previous rebuild "looked the same as before". This rebuild is a
visibly different game at a glance: **third-person chase-camera 3D** dirt
racing (three.js), replacing the 2D top-down canvas version.

- Engine: three.js 0.158.0 vendored locally (`vendor/three.min.js`, MIT, see
  PROVENANCE.md). No network requests at runtime.
- Genre/loop: 6-car dirt circuit race, player starts 6th, 3 laps. Chase
  camera. Drift to charge nitro, ram rivals for takedowns, hit ramps for air.
- Platform: browser (GitHub Pages), keyboard + touch buttons.
- Acceptance: full race completable; takedown on hard hits; nitro raises top
  speed; ramps produce airborne time; pause holds time; restart resets;
  whitebox screenshot before refined pass; final screenshots + gameplay clip;
  headless play validation with numbers.

## Flow
menu (start panel, controls) → countdown 3-2-1-GO → racing (3 laps) →
results (finishing order + confetti) → restart. Pause P/Esc anytime in race.

## Asset IDs (whitebox → refined, same IDs)
- `track_ribbon` — CatmullRom spline dirt ribbon w/ banks + ramps
- `ground_grass` — grass plane
- `prop_tree`, `prop_rock`, `prop_gantry` — off-track dressing
- `car_player`, `car_ai_1..5` — primitive cars (body/cabin/4 wheels/spoiler)
- `fx_dust`, `fx_sparks`, `fx_smoke`, `fx_nitro_flame`, `fx_confetti`
- `hud_*` — DOM overlay (position/lap/time/speed/nitro/popups/panels)
- `sfx_engine`, `sfx_skid`, `sfx_crash`, `sfx_countdown`, `sfx_popup`

## Module ownership
- `src/track3d.js` — spline math API + track/ground/prop meshes
- `src/mechanic.js` — race state, car physics, collisions, nitro, laps, events
- `src/ai.js` — AI driver inputs (spline following, rubber-banding)
- `src/cars.js` — car meshes + visual sync (wheel spin/steer, body pitch/roll)
- `src/effects.js` — particle systems + nitro flame
- `src/hud.js` — DOM HUD/panels/popups, consumes mechanic events
- `src/sound.js` — WebAudio synth, consumes events + player state
- `src/main.js` — boot, input, chase camera, loop, test hooks

## TODO evidence
- [x] Brief + plan (this file)
- [x] three.js vendored + PROVENANCE.md
- [x] 3D whitebox playable (?whitebox=1) — screenshots/whitebox3d.png
- [x] Refined assets (textures, props, effects, HUD)
- [x] Headless play validation (numbers in findings log)
- [x] Screenshots race/takedown/winner + gameplay.mp4 (18 s, 1024×768)
- [x] Deploy gh-pages, HTTP 200 verified (served index references the 3D build)

## Findings log
Headless validation (Chromium + scripted sim hooks, autopilot player):
- Full race: finished 3 laps in 109.6 s, player P5; field spread 105.7–109.6 s.
- Takedown test: player takedowns 0 → 1; victim spin timer 1.33 s at check.
- Nitro test: max speed 23.4 m/s without nitro vs 28.6 m/s with nitro active
  on the same autopilot route (base top 27, nitro top 38 by design).
- Jump test: ramp launch produced airborne time 0.92 s (race max air 1.4 s).
- Pause test: race time held at 2.78 s across 120 paused steps, resumed to 3.78 s.
- Restart test: reset to countdown, time 0, player back to P6 on the grid.

Defects found in screenshot review and fixed:
- Track ribbon triangle winding made normals point down; the top surface was
  backface-culled and cars looked like they drove on grass. Winding flipped.
- Countdown text could linger in stepped captures; test hook no longer drains
  HUD events and HUD defensively hides the countdown once racing.
- Grid slots 4/5 tied on progress; grid staggered so the player starts P6.
- Lap counting was off by one (grid is before the line): finish now requires
  the 4th crossing, HUD shows LAP 1/3 after the first crossing.
- Results list double-numbered ("1. 1. YOU"); list styling fixed.
- Square dust particles replaced with a soft round sprite; banks softened;
  results camera orbits the player instead of sitting in the gantry.
- TAKEDOWN popup could be overwritten instantly by OVERTAKE; takedown popups
  now hold priority for 2.6 s.
- Winner screenshot is staged (player placed ahead on the final lap) to show
  the P1 results screen with confetti; unstaged validation races above are
  the completion evidence.
