// track3d.js — spline track math API + 3D track/ground/prop meshes.
// The mechanic layer only uses the plain-number API returned by buildTrack().
(function () {
  'use strict';

  var CONTROL = [
    [0, -95], [55, -84], [92, -48], [82, -6], [108, 30], [72, 62],
    [30, 46], [4, 78], [-42, 72], [-78, 40], [-62, 4], [-92, -30],
    [-62, -66], [-26, -78]
  ];
  var HALF_WIDTH = 7.6;      // drivable half width (m)
  var BANK_OUT = 10.5;       // outer bank edge
  var N = 720;               // spline samples
  var RAMPS = [              // fraction of lap, height m, rise m, fall m
    { at: 0.16, h: 2.3, rise: 10, fall: 7 },
    { at: 0.50, h: 2.6, rise: 11, fall: 8 },
    { at: 0.82, h: 2.1, rise: 9, fall: 7 }
  ];

  function rampHeight(s, length) {
    var h = 0;
    for (var i = 0; i < RAMPS.length; i++) {
      var r = RAMPS[i], c = r.at * length;
      var u = s - c;
      if (u > length / 2) u -= length;
      if (u < -length / 2) u += length;
      if (u >= -r.rise && u < 0) {
        var t = (u + r.rise) / r.rise;
        h += r.h * Math.pow(t, 1.6);
      } else if (u >= 0 && u <= r.fall) {
        var t2 = u / r.fall;
        h += r.h * (1 - Math.pow(t2, 0.8));
      }
    }
    return h;
  }

  function seededRandom(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function dirtTexture() {
    var c = document.createElement('canvas'); c.width = 256; c.height = 256;
    var g = c.getContext('2d');
    g.fillStyle = '#8a5a33'; g.fillRect(0, 0, 256, 256);
    var rnd = seededRandom(7);
    for (var i = 0; i < 2600; i++) {
      var shades = ['#7c4f2b', '#96653c', '#a06a3e', '#6f4525', '#b07a48'];
      g.fillStyle = shades[(rnd() * shades.length) | 0];
      g.fillRect(rnd() * 256, rnd() * 256, 2 + rnd() * 5, 2 + rnd() * 4);
    }
    // wheel ruts (two dark bands running along v)
    [0.34, 0.62].forEach(function (u) {
      var grd = g.createLinearGradient(u * 256 - 16, 0, u * 256 + 16, 0);
      grd.addColorStop(0, 'rgba(60,38,18,0)');
      grd.addColorStop(0.5, 'rgba(60,38,18,0.55)');
      grd.addColorStop(1, 'rgba(60,38,18,0)');
      g.fillStyle = grd; g.fillRect(u * 256 - 16, 0, 32, 256);
    });
    g.fillStyle = 'rgba(210,170,120,0.20)'; g.fillRect(120, 0, 16, 256); // dusty centre
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function grassTexture() {
    var c = document.createElement('canvas'); c.width = 256; c.height = 256;
    var g = c.getContext('2d');
    g.fillStyle = '#5d9c46'; g.fillRect(0, 0, 256, 256);
    var rnd = seededRandom(21);
    for (var i = 0; i < 3200; i++) {
      var shades = ['#548f3e', '#68a851', '#4d8538', '#74b35c'];
      g.fillStyle = shades[(rnd() * shades.length) | 0];
      g.fillRect(rnd() * 256, rnd() * 256, 2 + rnd() * 4, 3 + rnd() * 6);
    }
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(60, 60);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function buildTrack(scene, opts) {
    opts = opts || {};
    var whitebox = !!opts.whitebox;

    var pts = CONTROL.map(function (p) { return new THREE.Vector3(p[0], 0, p[1]); });
    var curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.6);
    var length = curve.getLength();

    // --- sample table (plain numbers for the mechanic layer) ---
    var samples = [];
    var spaced = curve.getSpacedPoints(N);
    for (var i = 0; i < N; i++) {
      var p = spaced[i];
      var q = spaced[(i + 1) % N];
      var tx = q.x - p.x, tz = q.z - p.z;
      var tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      var s = (i / N) * length;
      samples.push({ x: p.x, z: p.z, tx: tx, tz: tz, nx: -tz, nz: tx, s: s, h: rampHeight(s, length) });
    }
    function sampleAt(s) {
      s = ((s % length) + length) % length;
      var f = (s / length) * N;
      var i0 = Math.floor(f) % N, i1 = (i0 + 1) % N, t = f - Math.floor(f);
      var a = samples[i0], b = samples[i1];
      return {
        x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t,
        tx: a.tx + (b.tx - a.tx) * t, tz: a.tz + (b.tz - a.tz) * t,
        nx: a.nx + (b.nx - a.nx) * t, nz: a.nz + (b.nz - a.nz) * t,
        h: a.h + (b.h - a.h) * t, s: s, idx: i0
      };
    }
    function nearest(x, z, lastIdx) {
      var best = -1, bestD = Infinity;
      var span = 60;
      for (var k = -span; k <= span; k++) {
        var idx = ((lastIdx + k) % N + N) % N;
        var dx = samples[idx].x - x, dz = samples[idx].z - z;
        var d = dx * dx + dz * dz;
        if (d < bestD) { bestD = d; best = idx; }
      }
      if (bestD > 400) { // far from window: global search
        for (var j = 0; j < N; j++) {
          var dx2 = samples[j].x - x, dz2 = samples[j].z - z;
          var d2 = dx2 * dx2 + dz2 * dz2;
          if (d2 < bestD) { bestD = d2; best = j; }
        }
      }
      var sm = samples[best];
      var lat = (x - sm.x) * sm.nx + (z - sm.z) * sm.nz;
      return { s: sm.s, idx: best, lateral: lat, dist: Math.sqrt(bestD) };
    }
    function bankHeight(lat) {
      var a = Math.abs(lat);
      if (a <= HALF_WIDTH) return 0.03 * (1 - a / HALF_WIDTH);
      if (a >= BANK_OUT) return 1.15;
      var t = (a - HALF_WIDTH) / (BANK_OUT - HALF_WIDTH);
      return 0.18 + 0.97 * t * t;
    }
    function groundHeight(s, lat) {
      return rampHeight(((s % length) + length) % length, length) + bankHeight(lat || 0);
    }

    // --- meshes ---
    var group = new THREE.Group();
    scene.add(group);

    var crossOff = [-BANK_OUT, -HALF_WIDTH, -3.8, 0, 3.8, HALF_WIDTH, BANK_OUT];
    var crossH = [1.15, 0.18, 0.03, 0, 0.03, 0.18, 1.15];
    var verts = [], uvs = [], idxs = [];
    for (var r = 0; r <= N; r++) {
      var smp = samples[r % N];
      var sPos = (r / N) * length;
      for (var ci = 0; ci < crossOff.length; ci++) {
        verts.push(smp.x + smp.nx * crossOff[ci], smp.h + crossH[ci], smp.z + smp.nz * crossOff[ci]);
        uvs.push((crossOff[ci] + BANK_OUT) / (2 * BANK_OUT), sPos / 9);
      }
      if (r < N) {
        for (var cj = 0; cj < crossOff.length - 1; cj++) {
          var a0 = r * crossOff.length + cj, b0 = a0 + crossOff.length;
          idxs.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0);
        }
      }
    }
    var trackGeo = new THREE.BufferGeometry();
    trackGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    trackGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    trackGeo.setIndex(idxs);
    trackGeo.computeVertexNormals();
    var trackMat = whitebox
      ? new THREE.MeshBasicMaterial({ color: 0x9a9a9a })
      : new THREE.MeshStandardMaterial({ map: dirtTexture(), roughness: 1, metalness: 0 });
    var trackMesh = new THREE.Mesh(trackGeo, trackMat);
    trackMesh.receiveShadow = !whitebox;
    trackMesh.name = 'track_ribbon';
    group.add(trackMesh);

    var groundMat = whitebox
      ? new THREE.MeshBasicMaterial({ color: 0x777777 })
      : new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 1 });
    var ground = new THREE.Mesh(new THREE.CircleGeometry(340, 48), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.06;
    ground.receiveShadow = !whitebox;
    ground.name = 'ground_grass';
    group.add(ground);

    if (!whitebox) {
      // start line strip
      var s0 = sampleAt(0);
      var line = new THREE.Mesh(
        new THREE.PlaneGeometry(HALF_WIDTH * 2, 2.4),
        new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.9 })
      );
      line.rotation.x = -Math.PI / 2;
      line.rotation.z = Math.atan2(s0.tx, s0.tz) + Math.PI / 2;
      line.position.set(s0.x, 0.04, s0.z);
      line.receiveShadow = true;
      group.add(line);

      // gantry
      var postMat = new THREE.MeshStandardMaterial({ color: 0x37424e, roughness: 0.6, metalness: 0.4 });
      [-1, 1].forEach(function (side) {
        var post = new THREE.Mesh(new THREE.BoxGeometry(0.7, 7, 0.7), postMat);
        post.position.set(s0.x + s0.nx * side * (HALF_WIDTH + 1.4), 3.5, s0.z + s0.nz * side * (HALF_WIDTH + 1.4));
        post.castShadow = true;
        group.add(post);
      });
      var banner = new THREE.Mesh(
        new THREE.BoxGeometry((HALF_WIDTH + 1.4) * 2 + 0.7, 1.6, 0.5),
        new THREE.MeshStandardMaterial({ color: 0xff9d2e, roughness: 0.7 })
      );
      banner.position.set(s0.x, 6.6, s0.z);
      banner.rotation.y = Math.atan2(s0.nx, s0.nz) + Math.PI / 2;
      banner.castShadow = true;
      banner.name = 'prop_gantry';
      group.add(banner);

      // trees + rocks off-track
      var rnd = seededRandom(99);
      var trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 1 });
      var leafMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 1 });
      var leafMat2 = new THREE.MeshStandardMaterial({ color: 0x43a047, roughness: 1 });
      var rockMat = new THREE.MeshStandardMaterial({ color: 0x8d9299, roughness: 1, flatShading: true });
      function clearOfTrack(x, z, margin) {
        for (var i = 0; i < N; i += 6) {
          var dx = samples[i].x - x, dz = samples[i].z - z;
          if (dx * dx + dz * dz < margin * margin) return false;
        }
        return true;
      }
      var placed = 0, guard = 0;
      while (placed < 95 && guard++ < 3000) {
        var x = (rnd() - 0.5) * 520, z = (rnd() - 0.5) * 520;
        if (Math.hypot(x, z) > 300 || !clearOfTrack(x, z, 15)) continue;
        var tree = new THREE.Group();
        var hgt = 2.2 + rnd() * 1.6;
        var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, hgt, 6), trunkMat);
        trunk.position.y = hgt / 2; trunk.castShadow = true;
        var cone1 = new THREE.Mesh(new THREE.ConeGeometry(2 + rnd(), 4.4, 7), rnd() > 0.5 ? leafMat : leafMat2);
        cone1.position.y = hgt + 1.9; cone1.castShadow = true;
        var cone2 = new THREE.Mesh(new THREE.ConeGeometry(1.4 + rnd() * 0.6, 3, 7), leafMat);
        cone2.position.y = hgt + 3.6; cone2.castShadow = true;
        tree.add(trunk, cone1, cone2);
        tree.position.set(x, 0, z);
        tree.name = 'prop_tree';
        group.add(tree);
        placed++;
      }
      placed = 0; guard = 0;
      while (placed < 42 && guard++ < 2000) {
        var rx = (rnd() - 0.5) * 480, rz = (rnd() - 0.5) * 480;
        if (Math.hypot(rx, rz) > 290 || !clearOfTrack(rx, rz, 13.5)) continue;
        var rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7 + rnd() * 1.3, 0), rockMat);
        rock.position.set(rx, 0.4, rz);
        rock.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
        rock.castShadow = true;
        rock.name = 'prop_rock';
        group.add(rock);
        placed++;
      }
      // distant hills ring
      var hillMat = new THREE.MeshStandardMaterial({ color: 0x6f9e6a, roughness: 1, flatShading: true });
      for (var hi = 0; hi < 9; hi++) {
        var ang = (hi / 9) * Math.PI * 2 + 0.3;
        var hill = new THREE.Mesh(new THREE.ConeGeometry(55 + (hi % 3) * 22, 26 + (hi % 4) * 8, 7), hillMat);
        hill.position.set(Math.cos(ang) * 300, 8, Math.sin(ang) * 300);
        group.add(hill);
      }
    }

    function startPose(slot) {
      // slot 0 = pole (front), slots go backwards in two columns
      var row = Math.floor(slot / 2), col = slot % 2;
      var s = length - 6 - row * 7 - col * 1.2;
      var lat = col === 0 ? -3.2 : 3.2;
      var sm = sampleAt(s);
      return {
        x: sm.x + sm.nx * lat, z: sm.z + sm.nz * lat,
        yaw: Math.atan2(sm.tx, sm.tz), s: s, lateral: lat, idx: sm.idx
      };
    }

    return {
      length: length,
      halfWidth: HALF_WIDTH,
      bankOut: BANK_OUT,
      sampleAt: sampleAt,
      nearest: nearest,
      groundHeight: groundHeight,
      rampHeightAt: function (s) { return rampHeight(((s % length) + length) % length, length); },
      startPose: startPose,
      group: group
    };
  }

  window.MudTrack = { buildTrack: buildTrack };
})();
