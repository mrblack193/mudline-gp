# Mudline GP — GameFactory-3A rebuild plan

## Brief (defaults stated)
- Engine: plain web (vanilla canvas, no libraries, no network). Target: desktop + mobile browser.
- Genre/loop: top-down off-road forest racer. Player starts 6th of 6, 3 laps; overtake, takedown rivals, spend nitro, catch big air off ramps, finish first for confetti.
- Deliverables: playable game at https://mrblack193.github.io/mudline-gp/, screenshots, gameplay clip.
- Acceptance: full race playable start to finish (countdown → race → finish → restart), readable HUD (position, lap, time, KM/H, nitro), readable event feedback (OVERTAKE / TAKEDOWN / NITRO / BIG AIR / TAKES THE LEAD), pause works.

## Chapter flow
1. Title (entry: page load; exit: Start/Enter) → 2. Countdown (3.2s; exit: GO) → 3. Race (3 laps; exit: player crosses finish) → 4. Finished (results + confetti; exit: restart to countdown). Pause overlays chapter 3.

## Assets (stable IDs; whitebox placeholder → refined)
- A1 track-dirt: flat band → dirt road with ruts, edge shading, speckles.
- A2 start-line: white bar → checkered line.
- A3 ramp: gray wedge → wooden ramp with chevrons.
- A4 forest: green blobs → layered trees with shadows, rocks, grass patches.
- A5 car: colored rect + label → shaded car sprite, wheels, shadow, distinct colors, airborne lift.
- A6 fx-dust / A7 fx-sparks / A8 fx-smoke / A9 fx-confetti: none → particle systems.
- A10 hud: plain text → position/lap/time/speed/nitro bar + minimap + popups.
- A11 audio: none → WebAudio engine pitch by speed, skid, crash, beeps.

## Mechanic contract
- State: phase, raceTime, lap, cars (position rank, speed, nitro, airborne), results.
- Events: go, overtake, lead, takedown, bump, nitro, bigair, landed, finish.
- Commands: start, pause/resume, restart, setInput.
- UI/effects/camera/sound consume events only; no gameplay rules in presentation.

## TODO + evidence
- [x] Brief + plan written.
- [x] Whitebox playable (flat shapes, ?whitebox=1) — evidence: screenshots/whitebox.png (A5-labeled cars, A3 ramps, flat road, readable HUD line).
- [x] Assets refined in whitebox (A1–A11), same IDs/contracts: procedural dirt road with ruts/edges, checkered start, wooden ramps, layered forest, shaded cars with shadows, dust/spark/smoke/confetti particles, HUD + minimap, WebAudio engine/skid/crash.
- [x] Feel pass: camera lookahead with exponential damping, speed lines above 200 KM/H or on nitro, takedown shake + flash (presentation only, gameplay never frozen), landing dust.
- [x] Mechanic separation: src/mechanic.js owns state/events/commands; main.js/render/effects/sound consume events.
- [x] Validation play pass: headless full race finished rank 2 in 103.7s (5 overtakes, 6 nitro uses, 6 big airs), forced takedown triggered, nitro straight-line 261 → 385 px/s, pause holds race time, restart resets to countdown. Evidence: screenshots/race.png, takedown.png, winner.png + gameplay.mp4 (18s, 540 frames) reviewed frame by frame.
- [x] Deploy: push + gh-pages refresh, HTTP 200 verified.

## Findings log (symptom → layer → fix → re-verified)
- Overtake counter hit 175 (rank oscillation counted every frame) → mechanic → count only new best rank → re-verified: 5 overtakes in full race.
- HUD lap/time text overlapped ("LAP 1/30:01.8") → UI → widened panel, moved time → re-verified in race.png and gameplay frames.
- Takedown screenshot showed OVERTAKE popup (sim kept running during capture) → capture staging → freeze sim under ?shot → re-verified: takedown.png shows TAKEDOWN!.
- Screenshot bottom cut off (headless viewport shorter than window) → capture setup → taller window + crop → re-verified: full 1024×768 frame, HUD complete.
