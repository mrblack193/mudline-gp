// effects.js — pooled particles: dust, sparks, smoke. Consumes mechanic events.
(function () {
  'use strict';

  var MAX = 1100;

  function createEffects(scene, whitebox) {
    var positions = new Float32Array(MAX * 3);
    var colors = new Float32Array(MAX * 3);
    var parts = [];
    for (var i = 0; i < MAX; i++) {
      parts.push({ alive: false, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, grav: 0, r: 1, g: 1, b: 1 });
      positions[i * 3 + 1] = -50;
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    var spriteC = document.createElement('canvas'); spriteC.width = 64; spriteC.height = 64;
    var sg = spriteC.getContext('2d');
    var grad = sg.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.6, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    sg.fillStyle = grad; sg.fillRect(0, 0, 64, 64);
    var spriteTex = new THREE.CanvasTexture(spriteC);
    var mat = new THREE.PointsMaterial({ size: 0.85, map: spriteTex, vertexColors: true, transparent: true, opacity: 0.7, depthWrite: false, sizeAttenuation: true });
    var points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.name = 'fx_particles';
    if (!whitebox) scene.add(points);
    var cursor = 0;

    function spawn(x, y, z, vx, vy, vz, life, r, g, b, grav) {
      if (whitebox) return;
      var p = parts[cursor];
      cursor = (cursor + 1) % MAX;
      p.alive = true; p.x = x; p.y = y; p.z = z;
      p.vx = vx; p.vy = vy; p.vz = vz;
      p.life = life; p.maxLife = life; p.grav = grav || 0;
      p.r = r; p.g = g; p.b = b;
    }

    function dust(x, y, z, n, spread) {
      for (var i = 0; i < n; i++) {
        spawn(
          x + (Math.random() - 0.5) * spread, y + Math.random() * 0.3, z + (Math.random() - 0.5) * spread,
          (Math.random() - 0.5) * 2.2, 0.8 + Math.random() * 1.6, (Math.random() - 0.5) * 2.2,
          0.5 + Math.random() * 0.5, 0.76, 0.63, 0.45, -0.6
        );
      }
    }
    function sparks(x, y, z, n) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2, sp = 3 + Math.random() * 7;
        spawn(x, y + 0.5, z, Math.cos(a) * sp, 2 + Math.random() * 4, Math.sin(a) * sp,
          0.3 + Math.random() * 0.4, 1, 0.62, 0.15, 14);
      }
    }
    function smoke(x, y, z, n) {
      for (var i = 0; i < n; i++) {
        spawn(x + (Math.random() - 0.5), y + 0.6, z + (Math.random() - 0.5),
          (Math.random() - 0.5) * 1.4, 1.4 + Math.random() * 1.6, (Math.random() - 0.5) * 1.4,
          0.7 + Math.random() * 0.7, 0.35, 0.35, 0.38, -1);
      }
    }

    function onEvent(ev) {
      if (ev.type === 'takedown') { sparks(ev.x, ev.y, ev.z, 26); smoke(ev.x, ev.y, ev.z, 12); dust(ev.x, ev.y, ev.z, 10, 2); }
      else if (ev.type === 'bump') { sparks(ev.x, ev.y, ev.z, 8); }
      else if (ev.type === 'land') { dust(ev.x, ev.y, ev.z, ev.airTime > 0.4 ? 22 : 8, 2.4); }
    }

    function update(dt, race) {
      if (whitebox) return;
      // continuous dust: drifting / offroad / spinning cars
      race.cars.forEach(function (car) {
        if (car.airborne) return;
        var sp = Math.abs(car.vF);
        if (sp < 4) return;
        var bx = car.x - Math.sin(car.yaw) * 1.6, bz = car.z - Math.cos(car.yaw) * 1.6;
        if (car.drifting || car.spinTimer > 0) dust(bx, car.y + 0.15, bz, 2, 1.2);
        else if (car.offroad) dust(bx, car.y + 0.15, bz, 2, 1.4);
        else if (Math.random() < 0.35) dust(bx, car.y + 0.12, bz, 1, 0.8);
        if (car.spinTimer > 0 && Math.random() < 0.5) smoke(car.x, car.y, car.z, 1);
      });

      for (var i = 0; i < MAX; i++) {
        var p = parts[i];
        if (!p.alive) continue;
        p.life -= dt;
        if (p.life <= 0) { p.alive = false; positions[i * 3 + 1] = -50; continue; }
        p.vy -= p.grav * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < 0.05) p.y = 0.05;
        positions[i * 3] = p.x; positions[i * 3 + 1] = p.y; positions[i * 3 + 2] = p.z;
        var fade = 0.35 + 0.65 * (p.life / p.maxLife);
        colors[i * 3] = p.r * fade; colors[i * 3 + 1] = p.g * fade; colors[i * 3 + 2] = p.b * fade;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    }

    return { onEvent: onEvent, update: update, dust: dust };
  }

  window.MudEffects = { createEffects: createEffects };
})();
