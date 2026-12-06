// Shell: input, camera, event-driven presentation (popups, particles, sound, shake).

import { buildTrack, WORLD } from './track.js';
import { createRace, TOTAL_LAPS } from './mechanic.js';
import { forwardSpeed, speedKmh } from './physics.js';
import { aiInput } from './ai.js';
import { createEffects, spawnDust, spawnSparks, spawnSmoke, burstConfetti, updateEffects } from './effects.js';
import { buildWorldCanvas, drawScene, drawWhitebox } from './render.js';
import { SoundEngine } from './sound.js';

const VIEW = { width: 1024, height: 768 };
const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
if (params.has('shot') || params.has('whitebox') || params.has('capture')) {
  document.body.style.display = 'block';
  document.querySelector('.stage').style.width = '1024px';
  const c = document.getElementById('game');
  c.style.width = '1024px';
  c.style.height = '768px';
}
const whitebox = params.has('whitebox');
const autoplay = params.has('autoplay');
const seekSeconds = Number(params.get('seek') || 0);

const track = buildTrack();
const world = buildWorldCanvas(track);
const race = createRace(track);
const sound = new SoundEngine();
let fx = createEffects();
let popup = null;
let camera = { x: 0, y: 0 };
let shake = 0;
let flash = 0;
let lastTime = performance.now();

const keys = {};
const touch = { left: false, right: false, gas: false, brake: false, nitro: false };

function showPopup(text, color = '#ffd23f') {
  popup = { text, color, age: 0, life: 1.5 };
}

// Presentation consumes mechanic events only.
race.onEvent((e) => {
  const s = race.state;
  if (e.type === 'go') { showPopup('GO!', '#80ed99'); sound.beep(880, 0.15); }
  else if (e.type === 'nitro') showPopup('NITRO!', '#5ac8ff');
  else if (e.type === 'bigair') showPopup('BIG AIR!', '#4cc9f0');
  else if (e.type === 'overtake') { showPopup('OVERTAKE!'); sound.beep(660); }
  else if (e.type === 'lead') { showPopup('TAKES THE LEAD!', '#80ed99'); sound.beep(880); }
  else if (e.type === 'takedown') {
    spawnSparks(fx, e.x, e.y, 22);
    spawnSmoke(fx, e.x, e.y, 12);
    showPopup('TAKEDOWN!', '#ff5d5d');
    sound.crash(true);
    shake = Math.min(1, shake + 0.7);
    flash = 0.35;
  } else if (e.type === 'bump') {
    spawnSparks(fx, e.x, e.y, 6);
    sound.crash(false);
    shake = Math.min(1, shake + 0.25);
  } else if (e.type === 'landed') {
    spawnDust(fx, e.car.x, e.car.y, e.car.angle, 10);
  } else if (e.type === 'finish') {
    burstConfetti(fx, s.player.x, s.player.y);
    sound.beep(990, 0.2);
  }
});

function playerInput() {
  const left = keys.ArrowLeft || keys.KeyA || touch.left;
  const right = keys.ArrowRight || keys.KeyD || touch.right;
  const gas = keys.ArrowUp || keys.KeyW || touch.gas;
  const brake = keys.ArrowDown || keys.KeyS || touch.brake;
  const nitro = keys.ShiftLeft || keys.ShiftRight || keys.Space || touch.nitro;
  return {
    steer: (left ? -1 : 0) + (right ? 1 : 0),
    throttle: (gas ? 1 : 0) + (brake ? -1 : 0),
    nitro: Boolean(nitro),
  };
}

function updateCamera(dt) {
  const p = race.state.player;
  const lookX = p.x + p.vx * 0.32 - VIEW.width / 2;
  const lookY = p.y + p.vy * 0.32 - VIEW.height / 2;
  const t = dt > 0 ? 1 - Math.exp(-6 * dt) : 1;
  camera.x += (lookX - camera.x) * t;
  camera.y += (lookY - camera.y) * t;
  camera.x = Math.max(0, Math.min(WORLD.width - VIEW.width, camera.x));
  camera.y = Math.max(0, Math.min(WORLD.height - VIEW.height, camera.y));
}

function frame(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  const s = race.state;
  race.setInput(autoplay ? aiInput(s.player, track, s.player.progress, s.raceTime) : playerInput());
  if (!params.has('shot')) race.step(dt); // shot staging renders a frozen scene
  if (s.phase === 'racing') {
    for (const car of s.cars) {
      const speed = Math.abs(forwardSpeed(car));
      if (speed > 60 && car.airTimer <= 0) spawnDust(fx, car.x, car.y, car.angle, car.drifting ? 3 : 1);
    }
  }
  if (popup) {
    popup.age += dt;
    if (popup.age > popup.life) popup = null;
  }
  updateEffects(fx, dt);
  shake = Math.max(0, shake - dt * 2.2);
  flash = Math.max(0, flash - dt * 1.8);
  document.getElementById('btn-start').style.display = (s.phase === 'title' || s.phase === 'finished') ? 'block' : 'none';
  updateCamera(dt);
  sound.update(speedKmh(s.player), s.player.drifting, s.phase === 'racing');
  const shakeX = shake > 0 ? (Math.random() - 0.5) * 14 * shake : 0;
  const shakeY = shake > 0 ? (Math.random() - 0.5) * 14 * shake : 0;
  const view = {
    world, track, cars: s.cars, player: s.player,
    camera: { x: camera.x + shakeX, y: camera.y + shakeY },
    fx, view: VIEW, phase: s.phase, countdown: s.countdown,
    raceTime: s.raceTime, lap: s.lap, popup, results: s.results,
    speedLines: s.phase === 'racing' && (speedKmh(s.player) > 200 || s.player.nitroActive),
    flash,
  };
  if (whitebox) drawWhitebox(ctx, view); else drawScene(ctx, view);
  requestAnimationFrame(frame);
}

// --- Screenshot staging (deterministic scenes for captures) ---
function setupShot(name) {
  race.start();
  race.debug.setPhase('racing');
  const s = race.state;
  s.raceTime = 42.5;
  const cars = s.cars, player = s.player;
  const place = race.debug.place;
  if (name === 'race') {
    place(player, 134, -20, 300);
    place(cars[5], 126, 26, 240);
    place(cars[4], 140, -30, 250);
    place(cars[3], 158, 20, 255);
    place(cars[2], 175, -14, 260);
    place(cars[1], 190, 24, 265);
    player.nitro = 64;
    showPopup('OVERTAKE!');
    race.debug.updateRanks();
    player.rank = 5;
  } else if (name === 'takedown') {
    place(player, 210, 0, 330);
    place(cars[4], 216, 4, 150);
    place(cars[3], 235, -25, 250);
    place(cars[2], 252, 20, 260);
    place(cars[1], 270, -18, 265);
    place(cars[5], 196, 30, 230);
    cars[4].spinTimer = 1.1; cars[4].spinVel = 9;
    spawnSparks(fx, cars[4].x, cars[4].y, 26);
    spawnSmoke(fx, cars[4].x, cars[4].y, 14);
    showPopup('TAKEDOWN!', '#ff5d5d');
    shake = 0.5;
    race.debug.updateRanks();
  } else if (name === 'winner') {
    place(player, 6, 0, 120);
    place(cars[1], track.count - 30, -20, 200);
    place(cars[2], track.count - 60, 22, 195);
    place(cars[3], track.count - 90, -16, 190);
    place(cars[4], track.count - 120, 18, 185);
    place(cars[5], track.count - 150, -22, 180);
    player.progress = TOTAL_LAPS * track.count + 6;
    player.finished = true;
    player.finishTime = 118.4;
    s.raceTime = 118.4;
    s.lap = 3;
    race.debug.updateRanks();
    s.results = [...cars].sort((a, b) => a.rank - b.rank);
    race.debug.setPhase('finished');
    burstConfetti(fx, player.x, player.y);
  }
  updateCamera(0);
}

window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  sound.ensure();
  const phase = race.state.phase;
  if (e.code === 'Enter' && (phase === 'title' || phase === 'finished')) { fx = createEffects(); race.start(); sound.ensure(); }
  if (e.code === 'KeyP') race.togglePause();
  if (e.code === 'KeyM') sound.toggleMute();
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

function bindTouch(id, key) {
  const el = document.getElementById(id);
  if (!el) return;
  const on = (e) => { e.preventDefault(); touch[key] = true; sound.ensure(); };
  const off = (e) => { e.preventDefault(); touch[key] = false; };
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerup', off);
  el.addEventListener('pointerleave', off);
  el.addEventListener('pointercancel', off);
}
bindTouch('btn-left', 'left');
bindTouch('btn-right', 'right');
bindTouch('btn-gas', 'gas');
bindTouch('btn-brake', 'brake');
bindTouch('btn-nitro', 'nitro');
document.getElementById('btn-start').addEventListener('click', () => {
  const phase = race.state.phase;
  if (phase === 'title' || phase === 'finished') { fx = createEffects(); race.start(); sound.ensure(); }
});

// Capture hooks: ?autoplay=1&seek=N fast-forwards the sim deterministically.
if (autoplay) {
  race.start();
  const steps = Math.round(seekSeconds * 60);
  for (let i = 0; i < steps; i++) {
    race.setInput(aiInput(race.state.player, track, race.state.player.progress, race.state.raceTime));
    race.step(1 / 60);
    if (race.state.phase === 'racing') {
      for (const car of race.state.cars) {
        if (Math.abs(forwardSpeed(car)) > 60 && car.airTimer <= 0) spawnDust(fx, car.x, car.y, car.angle, car.drifting ? 3 : 1);
      }
    }
    updateEffects(fx, 1 / 60);
    if (popup) { popup.age += 1 / 60; if (popup.age > popup.life) popup = null; }
  }
  updateCamera(0);
}

// Capture mode: ?capture=N renders N frames (30 fps sim) and writes JPEG data URLs into the DOM.
if (params.has('capture')) {
  const total = Number(params.get('capture')) || 90;
  const frames = [];
  race.start();
  for (let f = 0; f < total; f++) {
    for (let sub = 0; sub < 2; sub++) {
      race.setInput(aiInput(race.state.player, track, race.state.player.progress, race.state.raceTime));
      race.step(1 / 60);
      if (race.state.phase === 'racing') {
        for (const car of race.state.cars) {
          if (Math.abs(forwardSpeed(car)) > 60 && car.airTimer <= 0) spawnDust(fx, car.x, car.y, car.angle, car.drifting ? 3 : 1);
        }
      }
      updateEffects(fx, 1 / 60);
      if (popup) { popup.age += 1 / 60; if (popup.age > popup.life) popup = null; }
      shake = Math.max(0, shake - (1 / 60) * 2.2);
      flash = Math.max(0, flash - (1 / 60) * 1.8);
    }
    updateCamera(1 / 30);
    const s = race.state;
    drawScene(ctx, {
      world, track, cars: s.cars, player: s.player, camera, fx, view: VIEW,
      phase: s.phase, countdown: s.countdown, raceTime: s.raceTime, lap: s.lap,
      popup, results: s.results,
      speedLines: s.phase === 'racing' && (speedKmh(s.player) > 200 || s.player.nitroActive),
      flash,
    });
    frames.push(canvas.toDataURL('image/jpeg', 0.72));
  }
  document.body.textContent = JSON.stringify(frames);
}

const shot = params.get('shot');
if (shot) setupShot(shot);
updateCamera(0);
requestAnimationFrame(frame);
