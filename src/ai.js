// AI driving: follow the racing line, brake for corners, rubber-band to the player.

import { sampleAt, curvatureAhead } from './track.js';
import { forwardSpeed } from './physics.js';

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function aiInput(car, track, playerProgress, time) {
  if (car.spinTimer > 0) return { throttle: 0, steer: 0, nitro: false };
  const speed = Math.abs(forwardSpeed(car));
  const lookahead = Math.round(10 + speed / 14);
  const wander = Math.sin(time * 0.35 + car.lateralBias * 7) * 14;
  const targetLateral = Math.max(-52, Math.min(52, car.lateralBias * 30 + wander));
  const target = sampleAt(track, car.trackIndex + lookahead);
  const tx = target.x + target.nx * targetLateral;
  const ty = target.y + target.ny * targetLateral;
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const steer = Math.max(-1, Math.min(1, angleDiff(desired, car.angle) * 2.4));

  const curve = curvatureAhead(track, car.trackIndex, lookahead + 12);
  let targetSpeed = 262 * car.skill;
  if (curve > 0.85) targetSpeed = 120;
  else if (curve > 0.5) targetSpeed = 165;
  else if (curve > 0.28) targetSpeed = 210;

  // Rubber-banding: keep the pack reachable so a comeback from 6th is possible.
  const gap = playerProgress - car.progress;
  if (gap > 70) targetSpeed *= 1.07;
  if (gap < -110) targetSpeed *= 0.93;

  const throttle = speed < targetSpeed ? 1 : (speed > targetSpeed + 25 ? -0.6 : 0.25);
  const nitro = curve < 0.18 && car.nitro > 55 && gap > 20;
  return { throttle, steer, nitro };
}
