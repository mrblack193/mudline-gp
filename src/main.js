// main.js — boot, input, chase camera, fixed-step loop, test hooks.
(function () {
  'use strict';

  var params = new URLSearchParams(location.search);
  var WHITEBOX = params.has('whitebox');
  var AUTOPILOT = params.has('autopilot') || params.has('demo');

  // --- renderer / scene ---
  var container = document.getElementById('game');
  var renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = !WHITEBOX;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);

  var scene = new THREE.Scene();
  scene.background = new THREE.Color(WHITEBOX ? 0xbbbbbb : 0x87b5d9);
  scene.fog = new THREE.Fog(WHITEBOX ? 0xbbbbbb : 0xa8c8e4, 120, 420);

  var camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 900);
  camera.position.set(0, 8, -14);

  var hemi = new THREE.HemisphereLight(0xcfe8ff, 0x6a7d4f, WHITEBOX ? 1.2 : 0.85);
  scene.add(hemi);
  var sun = new THREE.DirectionalLight(0xfff2d8, WHITEBOX ? 0.6 : 2.0);
  sun.castShadow = !WHITEBOX;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -45; sun.shadow.camera.right = 45;
  sun.shadow.camera.top = 45; sun.shadow.camera.bottom = -45;
  sun.shadow.camera.near = 5; sun.shadow.camera.far = 180;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.6;
  scene.add(sun);
  scene.add(sun.target);

  // --- world ---
  var track = window.MudTrack.buildTrack(scene, { whitebox: WHITEBOX });
  var effects = window.MudEffects.createEffects(scene, WHITEBOX);
  var sound = window.MudSound.createSound();

  var keys = {};
  var touchInput = { throttle: 0, steer: 0, nitro: false, drift: false };
  var autopilot = AUTOPILOT;

  function playerInput() {
    if (autopilot) return window.MudAI.drive(race.player, race);
    var steer = 0;
    if (keys.ArrowLeft || keys.KeyA) steer -= 1;
    if (keys.ArrowRight || keys.KeyD) steer += 1;
    var throttle = 0;
    if (keys.ArrowUp || keys.KeyW) throttle = 1;
    if (keys.ArrowDown || keys.KeyS) throttle = -1;
    return {
      throttle: throttle || touchInput.throttle,
      steer: steer || touchInput.steer,
      nitro: !!(keys.ShiftLeft || keys.ShiftRight || touchInput.nitro),
      drift: !!(keys.Space || touchInput.drift)
    };
  }

  var race = window.MudMechanic.createRace(track, function (car) {
    return car.isPlayer ? playerInput() : window.MudAI.drive(car, race);
  });

  var carMeshes = race.cars.map(function (car) {
    var m = window.MudCars.buildCar(car, WHITEBOX);
    scene.add(m);
    return m;
  });

  var hud = window.MudHud.createHud({
    onStart: function () { sound.init(); race.start(); hud.setPhase('countdown'); },
    onResume: function () { race.togglePause(); }
  });
  hud.setPhase('menu');

  // --- input wiring ---
  window.addEventListener('keydown', function (e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) >= 0) e.preventDefault();
    keys[e.code] = true;
    if (e.code === 'KeyM') hud.setMuted(sound.toggleMute());
    if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) race.togglePause();
    if (e.code === 'Enter' && race.phase === 'menu') { sound.init(); race.start(); hud.setPhase('countdown'); }
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = false; });

  function bindTouch(id, on, off) {
    var b = document.getElementById(id);
    if (!b) return;
    var start = function (e) { e.preventDefault(); b.classList.add('on'); on(); };
    var end = function (e) { e.preventDefault(); b.classList.remove('on'); off(); };
    b.addEventListener('pointerdown', start);
    b.addEventListener('pointerup', end);
    b.addEventListener('pointerleave', end);
    b.addEventListener('pointercancel', end);
  }
  bindTouch('t-left', function () { touchInput.steer = -1; }, function () { if (touchInput.steer < 0) touchInput.steer = 0; });
  bindTouch('t-right', function () { touchInput.steer = 1; }, function () { if (touchInput.steer > 0) touchInput.steer = 0; });
  bindTouch('t-gas', function () { touchInput.throttle = 1; }, function () { if (touchInput.throttle > 0) touchInput.throttle = 0; });
  bindTouch('t-brake', function () { touchInput.throttle = -1; }, function () { if (touchInput.throttle < 0) touchInput.throttle = 0; });
  bindTouch('t-nitro', function () { touchInput.nitro = true; }, function () { touchInput.nitro = false; });
  bindTouch('t-drift', function () { touchInput.drift = true; }, function () { touchInput.drift = false; });
  if ('ontouchstart' in window) hud.showTouch(true);

  window.addEventListener('resize', function () {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // --- camera ---
  var camPos = new THREE.Vector3(0, 8, -14);
  var camInit = false;
  function updateCamera(dt, t) {
    var p = race.player;
    var fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    var desired, look;
    if (race.phase === 'menu' || race.phase === 'finished') {
      var a = t * 0.25;
      desired = new THREE.Vector3(p.x + Math.cos(a) * 11, p.y + 3.6, p.z + Math.sin(a) * 11);
      look = new THREE.Vector3(p.x, p.y + 1, p.z);
      if (race.phase === 'menu') { camPos.copy(desired); camInit = true; }
      else camPos.lerp(desired, 1 - Math.exp(-dt * 2));
    } else {
      desired = new THREE.Vector3(p.x - fx * 8.6, p.y + 3.1, p.z - fz * 8.6);
      if (!camInit) { camPos.copy(desired); camInit = true; }
      var k = 1 - Math.exp(-dt * 5);
      camPos.lerp(desired, k);
      // keep camera off the ground
      var near = track.nearest(camPos.x, camPos.z, p.sIdx);
      var minY = track.groundHeight(near.s, near.lateral) + 0.8;
      if (camPos.y < minY) camPos.y = minY;
      if (camPos.y < p.y + 1.1) camPos.y = p.y + 1.1;
      look = new THREE.Vector3(p.x + fx * 7, p.y + 1.3, p.z + fz * 7);
    }
    camera.position.copy(camPos);
    camera.lookAt(look);
    var targetFov = p.nitroActive ? 70 : 62;
    if (Math.abs(camera.fov - targetFov) > 0.1) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 5);
      camera.updateProjectionMatrix();
    }
  }

  // --- loop ---
  var STEP = 1 / 60;
  var acc = 0, last = performance.now(), simT = 0;
  var phaseShown = 'menu';

  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    var steps = 0;
    while (acc >= STEP && steps < 6) {
      race.step(STEP);
      simT += STEP;
      acc -= STEP;
      steps++;
    }
    if (steps === 6) acc = 0;

    var evs = race.drainEvents();
    evs.forEach(function (ev) {
      hud.onEvent(ev, race);
      sound.onEvent(ev);
      effects.onEvent(ev);
    });
    if (race.phase !== phaseShown) {
      phaseShown = race.phase;
      hud.setPhase(race.phase);
      if (race.phase === 'countdown') camInit = false;
    }

    race.cars.forEach(function (car, i) { window.MudCars.syncCar(carMeshes[i], car, simT); });
    effects.update(race.paused ? 0 : dt, race);
    updateCamera(dt, simT);
    hud.update(race);
    sound.update(race);

    var p = race.player;
    sun.position.set(p.x + 45, p.y + 65, p.z + 28);
    sun.target.position.set(p.x, p.y, p.z);

    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);

  if (params.has('demo')) {
    race.start();
    hud.setPhase('countdown');
  }

  // --- test hooks (headless validation) ---
  window.__mudline = {
    race: race,
    track: track,
    start: function () { race.start(); hud.setPhase('countdown'); },
    setAutopilot: function (v) { autopilot = !!v; },
    step: function (n) {
      for (var i = 0; i < n; i++) { race.step(STEP); simT += STEP; }
    },
    snapshot: function () {
      var p = race.player;
      return {
        phase: race.phase, paused: race.paused, time: race.time,
        player: {
          position: p.position, lapCount: p.lapCount, vF: p.vF, nitro: p.nitro,
          nitroActive: p.nitroActive, airborne: p.airborne, progress: p.progress,
          finished: p.finished, finishTime: p.finishTime
        },
        stats: race.stats,
        results: race.results,
        cars: race.cars.map(function (c) {
          return { id: c.id, name: c.name, position: c.position, lapCount: c.lapCount, finished: c.finished, spinTimer: c.spinTimer, vF: c.vF };
        })
      };
    },
    // place player behind AI car 1 at speed for a takedown test
    setupTakedown: function () {
      var vic = race.cars[1], atk = race.player;
      var smp = track.sampleAt(vic.s);
      atk.x = vic.x - smp.tx * 3.2; atk.z = vic.z - smp.tz * 3.2;
      atk.yaw = Math.atan2(smp.tx, smp.tz);
      atk.s = vic.s - 3.2; atk.sIdx = vic.sIdx; atk.lateral = vic.lateral;
      atk.y = vic.y;
      atk.vF = 24; atk.vx = Math.sin(atk.yaw) * 24; atk.vz = Math.cos(atk.yaw) * 24;
      vic.vF = 9; vic.vx = Math.sin(vic.yaw) * 9; vic.vz = Math.cos(vic.yaw) * 9;
      vic.spinTimer = 0;
    },
    teleportToRamp: function () {
      var p = race.player;
      var s = track.length * 0.16 - 26;
      var smp = track.sampleAt(s);
      p.x = smp.x; p.z = smp.z; p.s = s; p.sIdx = smp.idx; p.lateral = 0;
      p.yaw = Math.atan2(smp.tx, smp.tz);
      p.y = track.groundHeight(s, 0);
      p.vF = 25; p.vx = Math.sin(p.yaw) * 25; p.vz = Math.cos(p.yaw) * 25;
      p.airborne = false; p.prevVy = 0;
    }
  };
})();
