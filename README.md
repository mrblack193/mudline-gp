# Mudline GP

An original third-person 3D dirt-circuit racing game. Six racers, three laps, you start 6th — drift to fill nitro, slam rivals for takedowns, hit ramps for big air, and fight your way to 1st.

**Play:** https://mrblack193.github.io/mudline-gp/

## Controls

- W / ↑ — accelerate; S / ↓ — brake / reverse
- A D / ← → — steer
- Shift — nitro
- Space — handbrake / drift (charges nitro)
- P / Esc — pause, M — mute
- Touch buttons on mobile

## Run locally

Serve the folder with any static HTTP server and open `index.html`:

```sh
python3 -m http.server
```

Built with three.js 0.158.0 vendored locally in `vendor/` (MIT; see `PROVENANCE.md`). The game makes no network requests. Source is split into single-job modules under `src/` (3D track, mechanic, AI, cars, effects, HUD, sound, main).
