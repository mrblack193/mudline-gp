// cars.js — primitive car meshes + visual sync from mechanic state.
(function () {
  'use strict';

  function buildCar(car, whitebox) {
    var g = new THREE.Group();
    g.name = car.isPlayer ? 'car_player' : 'car_ai_' + car.id;
    g.rotation.order = 'YXZ';

    var bodyMat = whitebox
      ? new THREE.MeshBasicMaterial({ color: car.isPlayer ? 0xcccccc : 0x888888 })
      : new THREE.MeshStandardMaterial({ color: car.color, roughness: 0.45, metalness: 0.25 });
    var darkMat = whitebox
      ? new THREE.MeshBasicMaterial({ color: 0x555555 })
      : new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.8 });
    var glassMat = whitebox
      ? new THREE.MeshBasicMaterial({ color: 0xaaaaaa })
      : new THREE.MeshStandardMaterial({ color: 0x9fd4e8, roughness: 0.15, metalness: 0.6 });

    var body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.55, 3.6), bodyMat);
    body.position.y = 0.62;
    body.castShadow = !whitebox;
    g.add(body);

    var nose = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.34, 0.8), bodyMat);
    nose.position.set(0, 0.5, 2.0);
    nose.castShadow = !whitebox;
    g.add(nose);

    var cabin = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.52, 1.7), glassMat);
    cabin.position.set(0, 1.12, -0.25);
    cabin.castShadow = !whitebox;
    g.add(cabin);

    var spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.09, 0.45), darkMat);
    spoiler.position.set(0, 1.12, -1.85);
    spoiler.castShadow = !whitebox;
    g.add(spoiler);
    [-0.7, 0.7].forEach(function (x) {
      var strut = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.35, 0.09), darkMat);
      strut.position.set(x, 0.95, -1.85);
      g.add(strut);
    });

    if (!whitebox) {
      var lightMat = new THREE.MeshStandardMaterial({ color: 0xfff6c9, emissive: 0xffedb0, emissiveIntensity: 0.7 });
      [-0.55, 0.55].forEach(function (x) {
        var hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.06), lightMat);
        hl.position.set(x, 0.62, 2.42);
        g.add(hl);
      });
      var stripe = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 3.62),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
      stripe.position.set(0, 0.91, 0);
      g.add(stripe);
    }

    var wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.34, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    var wheels = [], steerGroups = [];
    [[-0.95, 1.25, true], [0.95, 1.25, true], [-0.95, -1.25, false], [0.95, -1.25, false]].forEach(function (w) {
      var holder = new THREE.Group();
      holder.position.set(w[0], 0.42, w[1]);
      var wheel = new THREE.Mesh(wheelGeo, darkMat);
      wheel.castShadow = !whitebox;
      holder.add(wheel);
      g.add(holder);
      wheels.push(wheel);
      if (w[2]) steerGroups.push(holder);
    });

    var flame = null, marker = null;
    if (!whitebox) {
      flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.3, 1.6, 10),
        new THREE.MeshBasicMaterial({ color: 0xffa63d, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      flame.rotation.x = -Math.PI / 2;
      flame.position.set(0, 0.55, -2.6);
      flame.visible = false;
      g.add(flame);
    }
    if (car.isPlayer && !whitebox) {
      marker = new THREE.Mesh(
        new THREE.ConeGeometry(0.45, 0.9, 4),
        new THREE.MeshBasicMaterial({ color: 0xffd76a })
      );
      marker.rotation.x = Math.PI;
      marker.position.y = 2.6;
      g.add(marker);
      var ring = new THREE.Mesh(
        new THREE.RingGeometry(1.7, 2.05, 24),
        new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      g.add(ring);
    }

    g.userData = { wheels: wheels, steerGroups: steerGroups, flame: flame, marker: marker };
    return g;
  }

  function syncCar(mesh, car, t) {
    mesh.position.set(car.x, car.y, car.z);
    mesh.rotation.y = car.yaw;
    mesh.rotation.x = car.pitchVis;
    mesh.rotation.z = car.rollVis;
    var u = mesh.userData;
    u.wheels.forEach(function (w) { w.rotation.x = car.wheelSpin; });
    u.steerGroups.forEach(function (s) { s.rotation.y = -car.steerVis; });
    if (u.flame) {
      u.flame.visible = car.nitroActive;
      if (car.nitroActive) {
        var f = 0.85 + Math.random() * 0.4;
        u.flame.scale.set(f, 1 + Math.random() * 0.5, f);
      }
    }
    if (u.marker) {
      u.marker.position.y = 2.6 + Math.sin(t * 3) * 0.18;
      u.marker.rotation.y = t * 2;
    }
  }

  window.MudCars = { buildCar: buildCar, syncCar: syncCar };
})();
