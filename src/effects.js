// Particles: dust, sparks, smoke, landing bursts, confetti.

export function createEffects() {
  return { particles: [], confetti: [] };
}

function add(fx, p) {
  if (fx.particles.length < 900) fx.particles.push(p);
}

export function spawnDust(fx, x, y, angle, amount = 2) {
  for (let i = 0; i < amount; i++) {
    add(fx, {
      kind: 'dust', x: x + (Math.random() - 0.5) * 14, y: y + (Math.random() - 0.5) * 14,
      vx: -Math.cos(angle) * 24 + (Math.random() - 0.5) * 30,
      vy: -Math.sin(angle) * 24 + (Math.random() - 0.5) * 30,
      life: 0.7 + Math.random() * 0.5, age: 0, size: 5 + Math.random() * 7,
    });
  }
}

export function spawnSparks(fx, x, y, amount = 16) {
  for (let i = 0; i < amount; i++) {
    const a = Math.random() * Math.PI * 2, sp = 90 + Math.random() * 240;
    add(fx, { kind: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.35 + Math.random() * 0.3, age: 0, size: 2 });
  }
}

export function spawnSmoke(fx, x, y, amount = 10) {
  for (let i = 0; i < amount; i++) {
    add(fx, {
      kind: 'smoke', x: x + (Math.random() - 0.5) * 18, y: y + (Math.random() - 0.5) * 18,
      vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40,
      life: 0.9 + Math.random() * 0.7, age: 0, size: 7 + Math.random() * 9,
    });
  }
}

export function burstConfetti(fx, x, y) {
  const colors = ['#ffd23f', '#ff5d8f', '#4cc9f0', '#80ed99', '#ffffff', '#ff9f1c'];
  for (let i = 0; i < 160; i++) {
    fx.confetti.push({
      x: x + (Math.random() - 0.5) * 500, y: y - 260 - Math.random() * 120,
      vx: (Math.random() - 0.5) * 60, vy: 40 + Math.random() * 90,
      rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 8,
      color: colors[i % colors.length], life: 3.4, age: 0,
    });
  }
}

export function updateEffects(fx, dt) {
  for (const p of fx.particles) {
    p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.kind === 'dust' || p.kind === 'smoke') p.size += 9 * dt;
  }
  fx.particles = fx.particles.filter((p) => p.age < p.life);
  for (const c of fx.confetti) {
    c.age += dt; c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.vr * dt;
  }
  fx.confetti = fx.confetti.filter((c) => c.age < c.life);
}

export function drawEffects(ctx, fx) {
  for (const p of fx.particles) {
    const t = 1 - p.age / p.life;
    if (p.kind === 'dust') {
      ctx.fillStyle = `rgba(196,158,110,${0.35 * t})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(90,90,95,${0.4 * t})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.strokeStyle = `rgba(255,190,60,${t})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke();
    }
  }
}

export function drawConfetti(ctx, fx) {
  for (const c of fx.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y); ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-4, -2.5, 8, 5);
    ctx.restore();
  }
}
