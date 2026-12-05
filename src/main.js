// Mudline GP: race flow, input, camera, popups, collisions, finish.

import { buildTrack, pointAt, sampleAt, WORLD } from './track.js';
import { createCar, updateCarPhysics, collideCars, launchJump, forwardSpeed, speedKmh } from './physics.js';
import { aiInput } from './ai.js';
import { createEffects, spawnDust, spawnSparks, spawnSmoke, burstConfetti, updateEffects } from './effects.js';
import { buildWorldCanvas, drawScene } from './render.js';
import { SoundEngine } from './sound.js';

const VIEW = { width: 1024, height: 768 };
const TOTAL_LAPS = 3;
const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

const track = buildTrack();
const world = buildWorldCanvas(track);
const sound = new SoundEngine();

const RACERS = [
  { name: 'YOU', color: '#ffd23f', isPlayer: true, skill: 1, lateralBias: 0 },
  { name: 'RUE', color: '#ff5d5d', skill: 0.985, lateralBias: -1 },
  { name: 'KODA', color: '#4cc9f0', skill: 0.975, lateralBias: 1 },
  { name: 'FERN', color: '#80ed99', skill: 0.965, lateralBias: -0.5 },
  { name: 'BRAM', color: '#ff9f1c', skill: 0.955, lateralBias: 0.5 },
  { name: 'OTTO', color: '#c77dff', skill: 0.945, lateralBias: 0 },
];

let cars = [];
let player = null;
let fx = createEffects();
let phase = 'title';
let countdown = 3.2;
let raceTime = 0;
let lap = 1;
let popup = null;
let results = [];
let camera = { x: 0, y: 0 };
let lastTime = performance.now();

const keys = {};
const touch = { left: false, right: false, gas: false, brake: false, nitro: false };

function placeOnGrid() {
  cars = RACERS.map((r) => createCar(r));
  player = cars[0];
  // Grid order: player last (6th). Two columns behind the start line.
  const order = [cars[1], cars[2], cars[3], cars[4], cars[5], cars[0]];
  order.forEach((car, i) => {
    const row = Math.floor(i / 2);
    const col = i % 2 === 0 ? -34 : 34;
    const index = track.count - 8 - row * 7;
    const p = pointAt(track, index, col);
    car.x = p.x; car.y = p.y; car.angle = p.angle;
    car.trackIndex = index;
    car.progress = -(8 + row * 7);
    car.rank = i + 1; car.prevRank = i + 1;
  });
}

function resetRace() {
  fx = createEffects();
  raceTime = 0;
  lap = 1;
  popup = null;
  results = [];
  placeOnGrid();
  updateCamera(0);
}

function startCountdown() {
  resetRace();
  phase = 'countdown';
  countdown = 3.2;
  sound.ensure();
}

function showPopup(text, color = '#ffd23f') {
  popup = { text, color, age: 0, life: 1.5 };
}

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

function updateRanks() {
  const sorted = [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((car, i) => { car.prevRank = car.rank; car.rank = i + 1; });
}

function checkRamps(car) {
  if (car.airTimer > 0) return;
  for (const ramp of track.ramps) {
    const d = Math.abs(((car.trackIndex - ramp) % track.count + track.count) % track.count);
    const near = d < 2 || d > track.count - 2;
    if (near && Math.abs(forwardSpeed(car)) > 175 && !car.offroad) {
      const duration = launchJump(car, Math.abs(forwardSpeed(car)));
      if (car.isPlayer && duration > 0.62) showPopup('BIG AIR!', '#4cc9f0');
      return;
    }
  }
}

function stepRace(dt) {
  raceTime += dt;
  const input = playerInput();
  if (input.nitro && player.nitro > 0 && !player.nitroActive) showPopup('NITRO!', '#5ac8ff');
  updateCarPhysics(player, input, dt, track);
  for (const car of cars) {
    if (car.isPlayer) continue;
    updateCarPhysics(car, aiInput(car, track, player.progress, raceTime), dt, track);
  }
  for (const car of cars) checkRamps(car);

  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      const event = collideCars(a, b);
      if (event === 'takedown') {
        const victim = a.spinTimer > 0 ? a : b;
        spawnSparks(fx, victim.x, victim.y, 22);
        spawnSmoke(fx, victim.x, victim.y, 12);
        showPopup('TAKEDOWN!', '#ff5d5d');
        sound.crash(true);
      } else if (event === 'bump') {
        spawnSparks(fx, (a.x + b.x) / 2, (a.y + b.y) / 2, 6);
        sound.crash(false);
      }
    }
  }

  for (const car of cars) {
    const speed = Math.abs(forwardSpeed(car));
    if (speed > 60 && car.airTimer <= 0) spawnDust(fx, car.x, car.y, car.angle, car.drifting ? 3 : 1);
    if (car.justLanded) spawnDust(fx, car.x, car.y, car.angle, 10);
    if (!car.finished && car.progress >= TOTAL_LAPS * track.count) {
      car.finished = true;
      car.finishTime = raceTime;
    }
  }

  updateRanks();
  if (player.rank < player.prevRank) {
    showPopup(player.rank === 1 ? 'TAKES THE LEAD!' : 'OVERTAKE!', player.rank === 1 ? '#80ed99' : '#ffd23f');
    sound.beep(player.rank === 1 ? 880 : 660);
  }
  lap = Math.min(TOTAL_LAPS, Math.floor(Math.max(player.progress, 0) / track.count) + 1);

  if (player.finished && phase === 'racing') {
    phase = 'finished';
    updateRanks();
    results = [...cars].sort((a, b) => a.rank - b.rank);
    burstConfetti(fx, player.x, player.y);
    sound.beep(990, 0.2);
  }
}

function updateCamera(dt) {
  const lookX = player.x + player.vx * 0.32 - VIEW.width / 2;
  const lookY = player.y + player.vy * 0.32 - VIEW.height / 2;
  const t = dt > 0 ? Math.min(1, dt * 6) : 1;
  camera.x += (lookX - camera.x) * t;
  camera.y += (lookY - camera.y) * t;
  camera.x = Math.max(0, Math.min(WORLD.width - VIEW.width, camera.x));
  camera.y = Math.max(0, Math.min(WORLD.height - VIEW.height, camera.y));
}

function frame(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  if (phase === 'countdown') {
    countdown -= dt;
    if (countdown <= 0) { phase = 'racing'; showPopup('GO!', '#80ed99'); sound.beep(880, 0.15); }
  } else if (phase === 'racing') {
    stepRace(dt);
  }
  if (popup) {
    popup.age += dt;
    if (popup.age > popup.life) popup = null;
  }
  updateEffects(fx, dt);
  document.getElementById('btn-start').style.display = (phase === 'title' || phase === 'finished') ? 'block' : 'none';
  updateCamera(dt);
  sound.update(speedKmh(player), player.drifting, phase === 'racing');
  drawScene(ctx, { world, track, cars, player, camera, fx, view: VIEW, phase, countdown, raceTime, lap, popup, results });
  requestAnimationFrame(frame);
}

// --- Screenshot staging (deterministic scenes for captures) ---
function setupShot(name) {
  resetRace();
  phase = 'racing';
  raceTime = 42.5;
  const place = (car, index, lateral, speed) => {
    const p = pointAt(track, index, lateral);
    car.x = p.x; car.y = p.y; car.angle = p.angle;
    car.vx = Math.cos(p.angle) * speed; car.vy = Math.sin(p.angle) * speed;
    car.trackIndex = index; car.progress = index;
  };
  if (name === 'race') {
    place(player, 134, -20, 300);
    place(cars[5], 126, 26, 240);
    place(cars[4], 140, -30, 250);
    place(cars[3], 158, 20, 255);
    place(cars[2], 175, -14, 260);
    place(cars[1], 190, 24, 265);
    player.nitro = 64;
    showPopup('OVERTAKE!');
    updateRanks();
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
    updateRanks();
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
    raceTime = 118.4;
    lap = 3;
    updateRanks();
    results = [...cars].sort((a, b) => a.rank - b.rank);
    phase = 'finished';
    burstConfetti(fx, player.x, player.y);
  }
  updateCamera(0);
}

window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  sound.ensure();
  if (e.code === 'Enter' && (phase === 'title' || phase === 'finished')) startCountdown();
  if (e.code === 'KeyP') {
    if (phase === 'racing') phase = 'paused';
    else if (phase === 'paused') phase = 'racing';
  }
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
  if (phase === 'title' || phase === 'finished') startCountdown();
});

resetRace();
const shot = new URLSearchParams(location.search).get('shot');
if (shot) setupShot(shot);
requestAnimationFrame(frame);
