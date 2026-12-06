// mechanic.js — owns race state, car physics, collisions, nitro, laps, events.
// Presentation layers (cars/effects/hud/sound) only consume state + events.
(function () {
  'use strict';

  var GRAV = 22;
  var BASE_TOP = 27;        // m/s
  var NITRO_TOP = 38;
  var OFFROAD_TOP = 13;
  var TOTAL_LAPS = 3;
  var CAR_R = 1.35;

  var RACERS = [
    { name: 'YOU', color: 0xff7a1a, player: true },
    { name: 'AZUL', color: 0x2e7fe8 },
    { name: 'ROJO', color: 0xe83a2e },
    { name: 'VERDE', color: 0x37b24d },
    { name: 'VIOLET', color: 0x9b4de8 },
    { name: 'SOL', color: 0xf2c41c }
  ];

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function createRace(track, inputProvider) {
    var race = {
      track: track,
      phase: 'menu',           // menu | countdown | racing | finished
      paused: false,
      time: 0,
      countdownT: 0,
      countdownShown: 4,
      cars: [],
      events: [],
      results: [],
      stats: { takedownsByPlayer: 0, playerMaxAir: 0, playerTopSpeed: 0, playerTopSpeedNitro: 0, bumps: 0 }
    };

    function makeCar(i) {
      var r = RACERS[i];
      return {
        id: i, name: r.name, color: r.color, isPlayer: !!r.player,
        x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0,
        vF: 0, vL: 0, vy: 0, airborne: false, airTime: 0,
        s: 0, sIdx: 0, lateral: 0, lapCount: 0, progress: 0,
        nitro: 30, nitroActive: false, drifting: false,
        spinTimer: 0, spinDir: 1, offroad: false,
        finished: false, finishTime: 0, position: i + 1,
        steerVis: 0, pitchVis: 0, rollVis: 0, wheelSpin: 0,
        prevS: 0, prevVy: 0, bumpCooldown: 0
      };
    }
    for (var i = 0; i < RACERS.length; i++) race.cars.push(makeCar(i));
    race.player = race.cars[0];

    function placeOnGrid() {
      // player starts 6th (last slot); AI fill slots 0..4
      var order = [5, 0, 1, 2, 3, 4]; // carId -> slot
      race.cars.forEach(function (car) {
        var pose = track.startPose(order[car.id]);
        car.x = pose.x; car.z = pose.z; car.yaw = pose.yaw;
        car.s = pose.s; car.prevS = pose.s; car.sIdx = pose.idx; car.lateral = pose.lateral;
        car.y = track.groundHeight(pose.s, pose.lateral);
        car.vx = 0; car.vz = 0; car.vF = 0; car.vL = 0; car.vy = 0; car.prevVy = 0;
        car.airborne = false; car.airTime = 0; car.lapCount = 0;
        car.progress = pose.s;
        car.nitro = 30; car.nitroActive = false; car.drifting = false;
        car.spinTimer = 0; car.finished = false; car.finishTime = 0;
        car.steerVis = 0; car.pitchVis = 0; car.rollVis = 0; car.bumpCooldown = 0;
      });
      computePositions(true);
    }

    function emit(ev) { race.events.push(ev); }

    function computePositions(silent) {
      var sorted = race.cars.slice().sort(function (a, b) {
        if (a.finished && b.finished) return a.finishTime - b.finishTime;
        if (a.finished) return -1;
        if (b.finished) return 1;
        return b.progress - a.progress;
      });
      var prevPlayerPos = race.player.position;
      sorted.forEach(function (car, idx) { car.position = idx + 1; });
      if (!silent && race.phase === 'racing') {
        var p = race.player.position;
        if (p < prevPlayerPos) {
          if (p === 1) emit({ type: 'lead' });
          else emit({ type: 'overtake', position: p });
        }
      }
      return sorted;
    }

    function stepCar(car, input, dt) {
      var fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
      var rx = -Math.cos(car.yaw), rz = Math.sin(car.yaw); // car right (screen right)
      car.vF = car.vx * fx + car.vz * fz;
      car.vL = car.vx * rx + car.vz * rz;

      var spinning = car.spinTimer > 0;
      if (spinning) {
        car.spinTimer -= dt;
        car.yaw += car.spinDir * 6.5 * dt * (0.35 + 0.65 * Math.max(0, car.spinTimer / 1.8));
        car.vF *= Math.max(0, 1 - 2.2 * dt);
        car.vL *= Math.max(0, 1 - 2.2 * dt);
        car.drifting = false;
        car.nitroActive = false;
      } else {
        var speedFactor = clamp(Math.abs(car.vF) / 6, 0, 1) * (1 - 0.3 * clamp(Math.abs(car.vF) / 34, 0, 1));
        var steerRate = 2.0 * speedFactor * (input.drift ? 1.45 : 1) * (car.airborne ? 0.35 : 1);
        car.yaw -= input.steer * steerRate * dt * (car.vF < -0.5 ? -1 : 1);
        car.steerVis += ((input.steer * 0.5) - car.steerVis) * Math.min(1, dt * 10);

        car.nitroActive = !!(input.nitro && car.nitro > 0 && car.vF > 1);
        if (car.nitroActive) car.nitro = Math.max(0, car.nitro - 38 * dt);

        var top = car.offroad ? OFFROAD_TOP : (car.nitroActive ? NITRO_TOP : BASE_TOP);
        if (!car.airborne) {
          if (input.throttle > 0) {
            var accel = 13.5 * clamp(1 - car.vF / (top * 1.12), 0.12, 1) + (car.nitroActive ? 9 : 0);
            car.vF += accel * dt;
          } else if (input.throttle < 0) {
            if (car.vF > 0.5) car.vF -= 24 * dt;
            else car.vF = Math.max(-8, car.vF - 9 * dt);
          } else {
            car.vF -= car.vF * 0.35 * dt;
            if (Math.abs(car.vF) < 0.4) car.vF = 0;
          }
          if (input.drift && car.vF > 4) car.vF -= 4.5 * dt;
          if (car.offroad) car.vF -= car.vF * 0.8 * dt;
        }

        var wantDrift = !!(input.drift && car.vF > 7 && Math.abs(input.steer) > 0.25 && !car.airborne);
        var grip = wantDrift ? 1.1 : 7.5;
        car.vL *= Math.max(0, 1 - grip * dt);
        car.drifting = wantDrift && Math.abs(car.vL) > 1.6;
        if (car.drifting) car.nitro = Math.min(100, car.nitro + 20 * dt);
      }

      fx = Math.sin(car.yaw); fz = Math.cos(car.yaw);
      rx = -Math.cos(car.yaw); rz = Math.sin(car.yaw);
      car.vx = fx * car.vF + rx * car.vL;
      car.vz = fz * car.vF + rz * car.vL;
      car.x += car.vx * dt;
      car.z += car.vz * dt;
      car.wheelSpin += (car.vF / 0.42) * dt;

      var near = track.nearest(car.x, car.z, car.sIdx);
      car.prevS = car.s;
      car.s = near.s; car.sIdx = near.idx; car.lateral = near.lateral;
      car.offroad = Math.abs(car.lateral) > track.halfWidth + 0.4;

      var wall = track.bankOut + 0.7;
      if (Math.abs(car.lateral) > wall) {
        var smp = track.sampleAt(car.s);
        var sign = car.lateral > 0 ? 1 : -1;
        car.x = smp.x + smp.nx * sign * wall;
        car.z = smp.z + smp.nz * sign * wall;
        car.lateral = sign * wall;
        car.vF *= 0.9;
        car.vL *= 0.3;
        car.vx = fx * car.vF + rx * car.vL;
        car.vz = fz * car.vF + rz * car.vL;
      }

      var groundY = track.groundHeight(car.s, car.lateral);
      if (!car.airborne) {
        var ballisticY = car.y + car.prevVy * dt - 0.5 * GRAV * dt * dt;
        if (car.prevVy > 1.2 && ballisticY > groundY + 0.03) {
          car.airborne = true;
          car.airTime = 0;
          car.vy = car.prevVy - GRAV * dt;
          car.y = ballisticY;
        } else {
          car.vy = dt > 0 ? (groundY - car.y) / dt : 0;
          car.prevVy = car.vy;
          car.y = groundY;
        }
      }
      if (car.airborne) {
        car.vy -= GRAV * dt;
        car.y += car.vy * dt;
        car.airTime += dt;
        if (car.y <= groundY) {
          car.y = groundY;
          car.airborne = false;
          car.prevVy = 0; car.vy = 0;
          emit({ type: 'land', carId: car.id, airTime: car.airTime, x: car.x, y: car.y, z: car.z });
          if (car.isPlayer) {
            if (car.airTime > race.stats.playerMaxAir) race.stats.playerMaxAir = car.airTime;
            if (car.airTime > 0.55) emit({ type: 'bigair', airTime: car.airTime });
          }
          car.airTime = 0;
        }
      }

      var ahead = track.groundHeight(car.s + 2.2, car.lateral);
      var behind = track.groundHeight(car.s - 2.2, car.lateral);
      var targetPitch = car.airborne ? clamp(-car.vy * 0.012, -0.3, 0.35) : Math.atan2(behind - ahead, 4.4);
      car.pitchVis += (targetPitch - car.pitchVis) * Math.min(1, dt * 8);
      var targetRoll = clamp(-car.vL * 0.02, -0.22, 0.22);
      car.rollVis += (targetRoll - car.rollVis) * Math.min(1, dt * 8);

      var L = track.length;
      if (car.prevS > L * 0.85 && car.s < L * 0.15 && car.vF > -1) {
        car.lapCount++;
        // grid sits before the line: crossing 1 starts lap 1, crossing 4 finishes lap 3
        if (!car.finished && car.lapCount > TOTAL_LAPS) {
          car.finished = true;
          car.finishTime = race.time;
          emit({ type: 'carfinish', carId: car.id });
        } else if (car.isPlayer && race.phase === 'racing' && car.lapCount >= 2) {
          emit({ type: 'lap', lap: Math.min(TOTAL_LAPS, car.lapCount) });
        }
      } else if (car.prevS < L * 0.15 && car.s > L * 0.85 && car.vF < 1) {
        car.lapCount = Math.max(-1, car.lapCount - 1);
      }
      car.progress = car.lapCount * L + car.s;

      if (car.bumpCooldown > 0) car.bumpCooldown -= dt;

      if (car.isPlayer) {
        var spd = Math.abs(car.vF);
        if (spd > race.stats.playerTopSpeed) race.stats.playerTopSpeed = spd;
        if (car.nitroActive && spd > race.stats.playerTopSpeedNitro) race.stats.playerTopSpeedNitro = spd;
      }
    }

    function collisions() {
      for (var i = 0; i < race.cars.length; i++) {
        for (var j = i + 1; j < race.cars.length; j++) {
          var a = race.cars[i], b = race.cars[j];
          if (Math.abs(a.y - b.y) > 1.4) continue;
          var dx = b.x - a.x, dz = b.z - a.z;
          var d2 = dx * dx + dz * dz;
          var minD = CAR_R * 2;
          if (d2 >= minD * minD || d2 === 0) continue;
          var d = Math.sqrt(d2);
          var nx = dx / d, nz = dz / d;
          var overlap = minD - d;
          a.x -= nx * overlap * 0.5; a.z -= nz * overlap * 0.5;
          b.x += nx * overlap * 0.5; b.z += nz * overlap * 0.5;

          var takedownDone = false;
          var pairs = [[a, b], [b, a]];
          for (var k = 0; k < 2 && !takedownDone; k++) {
            var atk = pairs[k][0], vic = pairs[k][1];
            var afx = Math.sin(atk.yaw), afz = Math.cos(atk.yaw);
            var toVic = (vic.x - atk.x) * afx + (vic.z - atk.z) * afz;
            var speedDiff = atk.vF - vic.vF;
            if (vic.spinTimer <= 0 && atk.spinTimer <= 0 && speedDiff > 6.5 && atk.vF > 11 && toVic > 0.4) {
              vic.spinTimer = 1.8;
              var latOff = (vic.x - atk.x) * (-Math.cos(atk.yaw)) + (vic.z - atk.z) * Math.sin(atk.yaw);
              vic.spinDir = latOff >= 0 ? 1 : -1;
              vic.vF *= 0.35; vic.vL += latOff >= 0 ? 3 : -3;
              atk.nitro = Math.min(100, atk.nitro + 35);
              atk.vF *= 0.94;
              takedownDone = true;
              if (atk.isPlayer) race.stats.takedownsByPlayer++;
              emit({ type: 'takedown', attackerId: atk.id, victimId: vic.id, x: vic.x, y: vic.y, z: vic.z });
            }
          }
          if (!takedownDone) {
            var closing = Math.abs((a.vx - b.vx) * nx + (a.vz - b.vz) * nz);
            a.vF *= 0.95; b.vF *= 0.95;
            a.vx = Math.sin(a.yaw) * a.vF + (-Math.cos(a.yaw)) * a.vL;
            a.vz = Math.cos(a.yaw) * a.vF + Math.sin(a.yaw) * a.vL;
            b.vx = Math.sin(b.yaw) * b.vF + (-Math.cos(b.yaw)) * b.vL;
            b.vz = Math.cos(b.yaw) * b.vF + Math.sin(b.yaw) * b.vL;
            if ((a.isPlayer || b.isPlayer) && closing > 3 && race.player.bumpCooldown <= 0) {
              race.player.bumpCooldown = 0.5;
              race.stats.bumps++;
              emit({ type: 'bump', x: (a.x + b.x) / 2, y: a.y, z: (a.z + b.z) / 2, strength: closing });
            }
          }
        }
      }
    }

    race.start = function () {
      placeOnGrid();
      race.time = 0;
      race.paused = false;
      race.results = [];
      race.stats = { takedownsByPlayer: 0, playerMaxAir: 0, playerTopSpeed: 0, playerTopSpeedNitro: 0, bumps: 0 };
      race.phase = 'countdown';
      race.countdownT = 3.2;
      race.countdownShown = 4;
    };

    race.togglePause = function () {
      if (race.phase === 'racing' || race.phase === 'countdown') {
        race.paused = !race.paused;
        emit({ type: race.paused ? 'pause' : 'resume' });
      }
    };

    race.step = function (dt) {
      if (race.paused) return;
      if (race.phase === 'countdown') {
        race.countdownT -= dt;
        var shown = Math.ceil(race.countdownT);
        if (shown !== race.countdownShown && shown >= 0) {
          race.countdownShown = shown;
          emit({ type: 'countdown', value: shown });
        }
        if (race.countdownT <= 0) {
          race.phase = 'racing';
          race.time = 0;
          emit({ type: 'go' });
        }
        return;
      }
      if (race.phase !== 'racing') return;
      race.time += dt;
      race.cars.forEach(function (car) {
        var input = inputProvider(car, race) || { throttle: 0, steer: 0, nitro: false, drift: false };
        stepCar(car, input, dt);
      });
      collisions();
      computePositions(false);
      if (race.player.finished) {
        race.phase = 'finished';
        race.results = computePositions(true).map(function (car) {
          return { id: car.id, name: car.name, isPlayer: car.isPlayer, time: car.finished ? car.finishTime : null };
        });
        emit({ type: 'racefinish', results: race.results });
      }
    };

    race.drainEvents = function () {
      var evs = race.events;
      race.events = [];
      return evs;
    };

    placeOnGrid();
    return race;
  }

  window.MudMechanic = { createRace: createRace, TOTAL_LAPS: TOTAL_LAPS, BASE_TOP: BASE_TOP, NITRO_TOP: NITRO_TOP };
})();
