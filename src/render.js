// Rendering: pre-rendered forest world, cars, HUD, minimap, overlays.

import { WORLD, ROAD_WIDTH, sampleAt } from './track.js';
import { speedKmh } from './physics.js';
import { drawEffects, drawConfetti } from './effects.js';

function seededRandom(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

function tracePath(ctx, track, lateral = 0) {
  ctx.beginPath();
  for (let i = 0; i <= track.count; i++) {
    const s = sampleAt(track, i);
    const x = s.x + s.nx * lateral, y = s.y + s.ny * lateral;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function buildWorldCanvas(track) {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD.width; canvas.height = WORLD.height;
  const ctx = canvas.getContext('2d');
  const rand = seededRandom(20261205);

  ctx.fillStyle = '#2e6b34';
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  for (let i = 0; i < 900; i++) {
    const x = rand() * WORLD.width, y = rand() * WORLD.height, r = 14 + rand() * 46;
    ctx.fillStyle = rand() < 0.5 ? 'rgba(46,107,52,0.5)' : 'rgba(63,130,62,0.45)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }

  // Dirt road with edges and tire ruts.
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  tracePath(ctx, track); ctx.strokeStyle = '#6f4a2c'; ctx.lineWidth = ROAD_WIDTH + 18; ctx.stroke();
  tracePath(ctx, track); ctx.strokeStyle = '#9a6a3f'; ctx.lineWidth = ROAD_WIDTH; ctx.stroke();
  tracePath(ctx, track); ctx.strokeStyle = '#a97a48'; ctx.lineWidth = ROAD_WIDTH - 34; ctx.stroke();
  for (const off of [-40, 40]) {
    tracePath(ctx, track, off); ctx.strokeStyle = 'rgba(90,58,32,0.55)'; ctx.lineWidth = 11; ctx.stroke();
  }
  for (let i = 0; i < 500; i++) {
    const s = sampleAt(track, Math.floor(rand() * track.count));
    const lat = (rand() - 0.5) * (ROAD_WIDTH - 24);
    ctx.fillStyle = 'rgba(70,45,25,0.35)';
    ctx.beginPath(); ctx.arc(s.x + s.nx * lat, s.y + s.ny * lat, 2 + rand() * 4, 0, Math.PI * 2); ctx.fill();
  }

  // Start/finish checkered line.
  const start = sampleAt(track, 0);
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(Math.atan2(start.ty, start.tx));
  const cell = 11;
  for (let row = 0; row < 2; row++) {
    for (let col = -8; col < 8; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#f5f5f5' : '#161616';
      ctx.fillRect(row * cell - cell, col * cell, cell, cell);
    }
  }
  ctx.restore();

  // Ramps.
  for (const rampIndex of track.ramps) {
    const s = sampleAt(track, rampIndex);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(Math.atan2(s.ty, s.tx));
    ctx.fillStyle = '#c8a165';
    ctx.beginPath();
    ctx.moveTo(-26, -ROAD_WIDTH / 2 + 8); ctx.lineTo(26, -ROAD_WIDTH / 2 + 8);
    ctx.lineTo(26, ROAD_WIDTH / 2 - 8); ctx.lineTo(-26, ROAD_WIDTH / 2 - 8);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7a5a30'; ctx.lineWidth = 3;
    for (const off of [-52, 0, 52]) {
      ctx.beginPath(); ctx.moveTo(-18, off - 14); ctx.lineTo(18, off); ctx.lineTo(-18, off + 14); ctx.stroke();
    }
    ctx.restore();
  }

  // Forest: trees kept off the road.
  for (let i = 0; i < 340; i++) {
    const x = 30 + rand() * (WORLD.width - 60), y = 30 + rand() * (WORLD.height - 60);
    let nearRoad = false;
    for (let k = 0; k < track.count; k += 5) {
      const s = track.samples[k];
      if ((s.x - x) * (s.x - x) + (s.y - y) * (s.y - y) < 120 * 120) { nearRoad = true; break; }
    }
    if (nearRoad) continue;
    const r = 16 + rand() * 20;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.arc(x + 5, y + 7, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5a3d22';
    ctx.fillRect(x - 3, y - 3, 6, 9);
    const greens = ['#1f5226', '#276b2e', '#2f7d38', '#3a8f42'];
    for (let j = 0; j < 4; j++) {
      ctx.fillStyle = greens[Math.floor(rand() * greens.length)];
      ctx.beginPath();
      ctx.arc(x + (rand() - 0.5) * r, y + (rand() - 0.5) * r, r * (0.55 + rand() * 0.3), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return canvas;
}

function drawCar(ctx, car) {
  const lift = car.airHeight;
  ctx.save();
  ctx.translate(car.x, car.y);
  // Shadow stays on the ground while the car lifts.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(4, 6, 20, 11, car.angle, 0, Math.PI * 2); ctx.fill();
  ctx.translate(0, -lift);
  ctx.rotate(car.angle);
  const scale = 1 + lift / 160;
  ctx.scale(scale, scale);
  // Wheels.
  ctx.fillStyle = '#141414';
  for (const [wx, wy] of [[11, -11], [11, 11], [-11, -11], [-11, 11]]) {
    ctx.fillRect(wx - 4, wy - 3, 8, 6);
  }
  // Body.
  ctx.fillStyle = car.color;
  ctx.beginPath();
  ctx.roundRect(-19, -11, 38, 22, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-19, -3, 38, 6);
  // Cabin and spoiler.
  ctx.fillStyle = '#1c2733';
  ctx.beginPath(); ctx.roundRect(-6, -8, 13, 16, 4); ctx.fill();
  ctx.fillStyle = '#111';
  ctx.fillRect(-20, -13, 5, 26);
  if (car.nitroActive) {
    ctx.fillStyle = 'rgba(90,200,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(-20, -5); ctx.lineTo(-38 - Math.random() * 10, 0); ctx.lineTo(-20, 5);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  if (car.isPlayer) {
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.moveTo(car.x, car.y - 30 - lift);
    ctx.lineTo(car.x - 6, car.y - 40 - lift);
    ctx.lineTo(car.x + 6, car.y - 40 - lift);
    ctx.closePath(); ctx.fill();
  }
}

function formatTime(t) {
  const m = Math.floor(t / 60), s = Math.floor(t % 60), cs = Math.floor((t % 1) * 10);
  return `${m}:${String(s).padStart(2, '0')}.${cs}`;
}

export function drawScene(ctx, state) {
  const { world, track, cars, player, camera, fx, view } = state;
  ctx.save();
  ctx.translate(-camera.x, -camera.y);
  ctx.drawImage(world, 0, 0);
  drawEffects(ctx, fx);
  const sorted = [...cars].sort((a, b) => a.airHeight - b.airHeight);
  for (const car of sorted) drawCar(ctx, car);
  drawConfetti(ctx, fx);
  ctx.restore();

  if (state.speedLines) drawSpeedLines(ctx, view, player);
  drawHUD(ctx, state);
  drawMinimap(ctx, track, cars, view);
  if (state.flash > 0) {
    ctx.fillStyle = `rgba(255,240,200,${(state.flash * 0.5).toFixed(3)})`;
    ctx.fillRect(0, 0, view.width, view.height);
  }
  if (state.popup) drawPopup(ctx, state.popup, view);
  if (state.phase === 'countdown') drawCountdown(ctx, state, view);
  if (state.phase === 'title') drawTitle(ctx, view);
  if (state.phase === 'paused') drawPaused(ctx, view);
  if (state.phase === 'finished') drawResults(ctx, state, view);
}

function drawSpeedLines(ctx, view, player) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  const cx = view.width / 2, cy = view.height / 2;
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + (player.x + player.y) * 0.001;
    const r1 = 300 + (i % 3) * 40, r2 = r1 + 70;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    ctx.stroke();
  }
  ctx.restore();
}

// Whitebox: flat placeholder shapes with asset-ID labels (GameFactory step 3 evidence).
export function drawWhitebox(ctx, state) {
  const { track, cars, camera, view } = state;
  ctx.fillStyle = '#3a3f44';
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.save();
  ctx.translate(-camera.x, -camera.y);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  tracePath(ctx, track); ctx.strokeStyle = '#8a8f96'; ctx.lineWidth = ROAD_WIDTH; ctx.stroke();
  tracePath(ctx, track); ctx.strokeStyle = '#d7dade'; ctx.lineWidth = 3; ctx.stroke();
  for (const rampIndex of track.ramps) {
    const s = sampleAt(track, rampIndex);
    ctx.fillStyle = '#c9ced6';
    ctx.fillRect(s.x - 14, s.y - 14, 28, 28);
    ctx.fillStyle = '#22262b'; ctx.font = 'bold 11px monospace';
    ctx.fillText('A3', s.x - 8, s.y + 4);
  }
  for (const car of cars) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    ctx.fillStyle = car.color;
    ctx.fillRect(-19, -11, 38, 22);
    ctx.fillStyle = '#14181d';
    ctx.fillRect(8, -3, 10, 6);
    ctx.restore();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center';
    ctx.fillText(`A5 ${car.name}`, car.x, car.y - 20);
  }
  ctx.restore();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 18px monospace'; ctx.textAlign = 'left';
  ctx.fillText(`WHITEBOX  POS ${state.player.rank}/6  LAP ${state.lap}/3  ${speedKmh(state.player)} KM/H  NITRO ${Math.round(state.player.nitro)}`, 16, 30);
  if (state.popup) drawPopup(ctx, state.popup, view);
  if (state.phase === 'countdown') drawCountdown(ctx, state, view);
  if (state.phase === 'title') drawTitle(ctx, view);
  if (state.phase === 'paused') drawPaused(ctx, view);
  if (state.phase === 'finished') drawResults(ctx, state, view);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,18,12,0.72)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
}

function drawHUD(ctx, state) {
  const { player, view } = state;
  panel(ctx, 14, 14, 176, 92);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(`${player.rank}/6`, 28, 58);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(state.lap, 3)}/3`, 28, 84);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(formatTime(state.raceTime), 112, 84);

  panel(ctx, view.width - 214, view.height - 118, 200, 104);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 38px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${speedKmh(player)}`, view.width - 86, view.height - 62);
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('KM/H', view.width - 30, view.height - 62);
  ctx.textAlign = 'left';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('NITRO', view.width - 198, view.height - 38);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(view.width - 140, view.height - 48, 112, 12);
  ctx.fillStyle = player.nitroActive ? '#5ac8ff' : '#ffd23f';
  ctx.fillRect(view.width - 140, view.height - 48, 112 * (player.nitro / 100), 12);
}

function drawMinimap(ctx, track, cars, view) {
  const w = 168, h = 124, x = view.width - w - 14, y = 14;
  panel(ctx, x, y, w, h);
  const sx = w / WORLD.width, sy = h / WORLD.height;
  ctx.strokeStyle = 'rgba(230,200,150,0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i <= track.count; i += 4) {
    const s = sampleAt(track, i);
    const px = x + s.x * sx, py = y + s.y * sy;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car.isPlayer ? '#ffd23f' : car.color;
    ctx.beginPath(); ctx.arc(x + car.x * sx, y + car.y * sy, car.isPlayer ? 4 : 3, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPopup(ctx, popup, view) {
  const scale = 1 + Math.max(0, 0.35 - popup.age) * 1.4;
  ctx.save();
  ctx.translate(view.width / 2, view.height * 0.3);
  ctx.scale(scale, scale);
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(20,12,0,0.85)';
  ctx.strokeText(popup.text, 0, 0);
  ctx.fillStyle = popup.color || '#ffd23f';
  ctx.fillText(popup.text, 0, 0);
  ctx.restore();
}

function drawCountdown(ctx, state, view) {
  const n = Math.ceil(state.countdown);
  ctx.font = '900 110px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(20,12,0,0.85)';
  const text = n > 0 ? String(n) : 'GO!';
  ctx.strokeText(text, view.width / 2, view.height / 2);
  ctx.fillStyle = '#ffd23f';
  ctx.fillText(text, view.width / 2, view.height / 2);
}

function drawTitle(ctx, view) {
  ctx.fillStyle = 'rgba(8,20,10,0.55)';
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.textAlign = 'center';
  ctx.font = '900 72px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText('MUDLINE GP', view.width / 2, view.height * 0.34);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText('Off-road dirt racing through the forest — 3 laps, 6 racers, you start 6th.', view.width / 2, view.height * 0.34 + 44);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Arrows / WASD drive · Shift or Space nitro · drift and takedowns fill nitro', view.width / 2, view.height * 0.34 + 82);
  ctx.fillText('Hit ramps for BIG AIR · P pause · M mute', view.width / 2, view.height * 0.34 + 110);
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillStyle = '#80ed99';
  ctx.fillText('Press Enter or tap START', view.width / 2, view.height * 0.34 + 162);
}

function drawPaused(ctx, view) {
  ctx.fillStyle = 'rgba(8,20,10,0.5)';
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.textAlign = 'center';
  ctx.font = '900 56px system-ui, sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText('PAUSED', view.width / 2, view.height / 2);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Press P to resume', view.width / 2, view.height / 2 + 40);
}

const ORDINALS = ['1ST', '2ND', '3RD', '4TH', '5TH', '6TH'];

function drawResults(ctx, state, view) {
  ctx.fillStyle = 'rgba(8,20,10,0.45)';
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.textAlign = 'center';
  const rank = state.player.rank;
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillStyle = rank === 1 ? '#ffd23f' : '#fff';
  ctx.fillText(rank === 1 ? '1ST WINNER!' : `FINISHED ${ORDINALS[rank - 1]}`, view.width / 2, view.height * 0.26);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = '#fff';
  state.results.forEach((car, i) => {
    const t = car.finishTime != null ? formatTime(car.finishTime) : '—';
    ctx.fillStyle = car.isPlayer ? '#ffd23f' : '#fff';
    ctx.fillText(`${ORDINALS[i]}  ${car.name}  ${t}`, view.width / 2, view.height * 0.26 + 52 + i * 30);
  });
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillStyle = '#80ed99';
  ctx.fillText('Press Enter to race again', view.width / 2, view.height * 0.26 + 52 + 6 * 30 + 26);
}
