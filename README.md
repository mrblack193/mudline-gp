# Mudline GP

An original top-down off-road dirt racing game through a dense forest. Six racers, three laps, you start 6th — drift to fill nitro, slam rivals for takedowns, hit ramps for big air, and fight your way to 1st.

**Play:** https://mrblack193.github.io/mudline-gp/

## Controls

- Arrows / WASD — drive
- Shift or Space — nitro
- P — pause, M — mute
- Touch buttons on mobile

## Run locally

Serve the folder with any static HTTP server and open `index.html`:

```sh
python3 -m http.server
```

Vanilla JavaScript and canvas, no libraries, no network requests. Source is split into single-job modules under `src/` (track, physics, AI, rendering, effects, sound, main).
