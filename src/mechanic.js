// Mechanic: race simulation. Owns state, events, commands. No DOM, no rendering.

import { pointAt } from './track.js';
import { createCar, updateCarPhysics, collideCars, launchJump, forwardSpeed } from './physics.js';
import { aiInput } from './ai.js';

export const TOTAL_LAPS = 3;

const RACERS = [
  { name: 'YOU', color: '#ffd23f', isPlayer: true, skill: 1, lateralBias: 0 },
  { name: 'RUE', color: '#ff5d5d', skill: 0.985, lateralBias: -1 },
  { name: 'KODA', color: '#4cc9f0', skill: 0.975, lateralBias: 1 },
  { name: 'FERN', color: '#80ed99', skill: 0.965, lateralBias: -0.5 },
  { name: 'BRAM', color: '#ff9f1c', skill: 0.955, lateralBias: 0.5 },
  { name: 'OTTO', color: '#c77dff', skill: 0.945, lateralBias: 0 },
];

export function createRace(track) {
  const listeners = [];
  const emit = (type, data = {}) => { for (const fn of listeners) fn({ type, ...data }); };

  const state = {
    phase: 'title', // title | countdown | racing | paused | finished
    countdown: 3.2,
    raceTime: 0,
    lap: 1,
    cars: [],
    player: null,
    results: [],
    bestRank: 6,
    input: { steer: 0, throttle: 0, nitro: false },
    stats: { overtakes: 0, takedowns: 0, bigAirs: 0, nitroUses: 0 },
  };

  function placeOnGrid() {
    state.cars = RACERS.map((r) => createCar(r));
    state.player = state.cars[0];
    const order = [state.cars[1], state.cars[2], state.cars[3], state.cars[4], state.cars[5], state.cars[0]];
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

  function reset() {
    state.raceTime = 0;
    state.lap = 1;
    state.results = [];
    state.bestRank = 6;
    state.stats = { overtakes: 0, takedowns: 0, bigAirs: 0, nitroUses: 0 };
    placeOnGrid();
  }

  function updateRanks() {
    const sorted = [...state.cars].sort((a, b) => {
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
        if (car.isPlayer && duration > 0.62) { state.stats.bigAirs++; emit('bigair', { car }); }
        return;
      }
    }
  }

  function stepRace(dt) {
    state.raceTime += dt;
    const { player } = state;
    if (state.input.nitro && player.nitro > 0 && !player.nitroActive) {
      state.stats.nitroUses++;
      emit('nitro', { car: player });
    }
    updateCarPhysics(player, state.input, dt, track);
    for (const car of state.cars) {
      if (car.isPlayer) continue;
      updateCarPhysics(car, aiInput(car, track, player.progress, state.raceTime), dt, track);
    }
    for (const car of state.cars) checkRamps(car);

    for (let i = 0; i < state.cars.length; i++) {
      for (let j = i + 1; j < state.cars.length; j++) {
        const a = state.cars[i], b = state.cars[j];
        const event = collideCars(a, b);
        if (event === 'takedown') {
          const victim = a.spinTimer > 0 ? a : b;
          const attacker = victim === a ? b : a;
          if (attacker.isPlayer) state.stats.takedowns++;
          emit('takedown', { victim, attacker, x: victim.x, y: victim.y });
        } else if (event === 'bump') {
          emit('bump', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        }
      }
    }

    for (const car of state.cars) {
      if (car.justLanded) emit('landed', { car });
      if (!car.finished && car.progress >= TOTAL_LAPS * track.count) {
        car.finished = true;
        car.finishTime = state.raceTime;
        emit('carfinished', { car });
      }
    }

    updateRanks();
    if (player.rank < state.bestRank) {
      state.bestRank = player.rank;
      state.stats.overtakes++;
      emit(player.rank === 1 ? 'lead' : 'overtake', { car: player });
    }
    state.lap = Math.min(TOTAL_LAPS, Math.floor(Math.max(player.progress, 0) / track.count) + 1);

    if (player.finished && state.phase === 'racing') {
      state.phase = 'finished';
      updateRanks();
      state.results = [...state.cars].sort((a, b) => a.rank - b.rank);
      emit('finish', { car: player, rank: player.rank });
    }
  }

  reset();

  return {
    state,
    onEvent(fn) { listeners.push(fn); },
    setInput(input) { state.input = input; },
    start() {
      reset();
      state.phase = 'countdown';
      state.countdown = 3.2;
    },
    togglePause() {
      if (state.phase === 'racing') state.phase = 'paused';
      else if (state.phase === 'paused') state.phase = 'racing';
    },
    step(dt) {
      if (state.phase === 'countdown') {
        state.countdown -= dt;
        if (state.countdown <= 0) { state.phase = 'racing'; emit('go'); }
      } else if (state.phase === 'racing') {
        stepRace(dt);
      }
    },
    // Deterministic staging for screenshots/capture (not gameplay).
    debug: {
      place(car, index, lateral, speed) {
        const p = pointAt(track, index, lateral);
        car.x = p.x; car.y = p.y; car.angle = p.angle;
        car.vx = Math.cos(p.angle) * speed; car.vy = Math.sin(p.angle) * speed;
        car.trackIndex = index; car.progress = index;
      },
      updateRanks,
      setPhase(phase) { state.phase = phase; },
    },
  };
}
