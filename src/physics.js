// Car physics: dirt drift, nitro, spin-outs, airborne jumps, collisions.

import { nearestOnTrack, wrapDelta } from './track.js';

export const KMH_PER_PX = 0.55;
export const TAKEDOWN_CLOSING = 165;

export function createCar({ name, color, isPlayer = false, skill = 1, lateralBias = 0 }) {
  return {
    name, color, isPlayer, skill, lateralBias,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0,
    trackIndex: 0, progress: 0, lateral: 0, offroad: false,
    nitro: isPlayer ? 35 : 40, nitroActive: false,
    spinTimer: 0, spinVel: 0,
    airTimer: 0, airDuration: 0, airHeight: 0, justLanded: false,
    drifting: false, finished: false, finishTime: null,
    rank: 6, prevRank: 6, steerVis: 0,
  };
}

export function forwardSpeed(car) {
  return car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
}

export function speedKmh(car) {
  return Math.round(Math.abs(forwardSpeed(car)) * KMH_PER_PX);
}

export function updateCarPhysics(car, input, dt, track) {
  car.justLanded = false;
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  const rx = -fy, ry = fx;
  let fSpeed = car.vx * fx + car.vy * fy;
  let lSpeed = car.vx * rx + car.vy * ry;

  const airborne = car.airTimer > 0;
  if (airborne) {
    car.airTimer -= dt;
    const t = car.airDuration > 0 ? 1 - Math.max(car.airTimer, 0) / car.airDuration : 1;
    car.airHeight = Math.sin(Math.PI * Math.min(t, 1)) * 26;
    if (car.airTimer <= 0) { car.airHeight = 0; car.justLanded = true; }
  }

  car.nitroActive = Boolean(input.nitro) && car.nitro > 0 && car.spinTimer <= 0;
  if (car.nitroActive) car.nitro = Math.max(0, car.nitro - 42 * dt);

  if (car.spinTimer > 0) {
    car.spinTimer -= dt;
    car.angle += car.spinVel * dt;
    car.spinVel *= Math.exp(-2.2 * dt);
    fSpeed *= Math.exp(-2.6 * dt);
    lSpeed *= Math.exp(-2.6 * dt);
  } else {
    const maxSpeed = car.offroad ? 150 : (car.nitroActive ? 445 : 262) * car.skill;
    const accel = car.offroad ? 95 : (car.nitroActive ? 330 : 185);
    if (input.throttle > 0 && fSpeed < maxSpeed) fSpeed += accel * input.throttle * dt;
    if (input.throttle < 0) fSpeed += (fSpeed > 8 ? -320 : -110) * dt;
    if (fSpeed > maxSpeed) fSpeed -= 140 * dt;

    const steer = Math.max(-1, Math.min(1, input.steer || 0));
    car.steerVis = steer;
    const speedFactor = Math.max(-1, Math.min(1, fSpeed / 130));
    const turnRate = airborne ? 0.7 : 2.55;
    car.angle += steer * turnRate * speedFactor * dt;

    const grip = airborne ? 0.4 : (Math.abs(steer) > 0.55 && Math.abs(fSpeed) > 150 ? 2.1 : 4.4);
    lSpeed *= Math.exp(-grip * dt);
    car.drifting = !airborne && Math.abs(lSpeed) > 52 && Math.abs(fSpeed) > 110;
    if (car.drifting && car.isPlayer) car.nitro = Math.min(100, car.nitro + 17 * dt);
    if (car.drifting && !car.isPlayer) car.nitro = Math.min(100, car.nitro + 10 * dt);
  }

  const drag = car.offroad && !airborne ? 0.85 : 0.22;
  fSpeed *= Math.exp(-drag * dt);
  car.vx = fx * fSpeed + rx * lSpeed;
  car.vy = fy * fSpeed + ry * lSpeed;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  const near = nearestOnTrack(track, car.x, car.y, car.trackIndex);
  car.progress += wrapDelta(track, car.trackIndex, near.index);
  car.trackIndex = near.index;
  car.lateral = near.lateral;
  car.offroad = near.distance > track.roadHalf;
}

export function launchJump(car, speed) {
  car.airDuration = 0.5 + Math.min(speed, 460) / 620;
  car.airTimer = car.airDuration;
  return car.airDuration;
}

// Returns 'takedown' | 'bump' | null. Mutates both cars.
export function collideCars(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = 34;
  if (dist === 0 || dist >= minDist) return null;
  const nx = dx / dist, ny = dy / dist;
  const overlap = (minDist - dist) / 2;
  a.x -= nx * overlap; a.y -= ny * overlap;
  b.x += nx * overlap; b.y += ny * overlap;

  const relVx = b.vx - a.vx, relVy = b.vy - a.vy;
  const closing = -(relVx * nx + relVy * ny);
  if (closing <= 0) return null;

  const aSpeed = forwardSpeed(a), bSpeed = forwardSpeed(b);
  const playerHits = a.isPlayer && closing > TAKEDOWN_CLOSING && aSpeed > bSpeed + 70;
  const bHits = b.isPlayer && closing > TAKEDOWN_CLOSING && bSpeed > aSpeed + 70;
  if (playerHits || bHits) {
    const victim = playerHits ? b : a;
    const attacker = playerHits ? a : b;
    victim.spinTimer = 1.25;
    victim.spinVel = (Math.random() < 0.5 ? -1 : 1) * 9.5;
    victim.vx *= 0.22; victim.vy *= 0.22;
    attacker.nitro = Math.min(100, attacker.nitro + 35);
    return 'takedown';
  }

  const impulse = closing * 0.55;
  a.vx -= nx * impulse * 0.5; a.vy -= ny * impulse * 0.5;
  b.vx += nx * impulse * 0.5; b.vy += ny * impulse * 0.5;
  return closing > 70 ? 'bump' : null;
}
