// ai.js — AI driver: spline following with lateral lines + rubber-banding.
(function () {
  'use strict';

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  var SKILL = [1.0, 0.96, 0.99, 0.93, 0.97, 0.94]; // per car id (player slot unused)

  function drive(car, race) {
    var track = race.track;
    var look = 9 + Math.abs(car.vF) * 0.55;
    var targetS = car.s + look;

    // lateral line: slow wander + per-car preference
    var latTarget = Math.sin(race.time * 0.23 + car.id * 1.7) * 2.6 + (car.id % 3 - 1) * 1.4;

    // avoid car directly ahead
    race.cars.forEach(function (other) {
      if (other === car) return;
      var dp = other.progress - car.progress;
      if (dp > 0 && dp < 9 && Math.abs(other.lateral - car.lateral) < 3) {
        latTarget += (car.lateral >= other.lateral ? 2.6 : -2.6);
      }
    });
    latTarget = clamp(latTarget, -5.2, 5.2);

    var smp = track.sampleAt(targetS);
    var tx = smp.x + smp.nx * latTarget;
    var tz = smp.z + smp.nz * latTarget;
    var desired = Math.atan2(tx - car.x, tz - car.z);
    var diff = wrapAngle(desired - car.yaw);
    var steer = clamp(-diff * 2.4, -1, 1);

    // curvature-based target speed
    var ahead1 = track.sampleAt(car.s + 14);
    var ahead2 = track.sampleAt(car.s + 30);
    var curve = Math.abs(wrapAngle(Math.atan2(ahead2.tx, ahead2.tz) - Math.atan2(ahead1.tx, ahead1.tz)));
    var targetSpeed = clamp(28.5 - curve * 26, 13, 28.5) * SKILL[car.id];

    // rubber-banding vs player
    var gap = car.progress - race.player.progress;
    if (gap < -45) targetSpeed *= 1.09;
    else if (gap > 70) targetSpeed *= 0.93;

    var throttle = car.vF < targetSpeed ? 1 : (car.vF > targetSpeed + 3 ? -0.6 : 0.25);
    var drift = curve > 0.55 && car.vF > 15 && Math.abs(diff) > 0.3;
    var nitro = car.nitro > 55 && curve < 0.18 && car.vF > 16 && !car.airborne;

    return { throttle: throttle, steer: steer, nitro: nitro, drift: drift };
  }

  window.MudAI = { drive: drive };
})();
