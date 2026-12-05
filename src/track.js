// Track geometry: a closed dirt circuit through forest, sampled from control points.

export const WORLD = { width: 2600, height: 1900 };
export const ROAD_WIDTH = 176;
export const RAMP_FRACTIONS = [0.21, 0.55, 0.82];

const CONTROL_POINTS = [
  [360, 950], [650, 640], [1060, 520], [1460, 650], [1760, 430],
  [2160, 560], [2260, 960], [2000, 1260], [2260, 1560], [1760, 1710],
  [1360, 1460], [950, 1660], [550, 1460], [300, 1210],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const samples = [];
  const perSegment = 26;
  const n = CONTROL_POINTS.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL_POINTS[(i - 1 + n) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let j = 0; j < perSegment; j++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, j / perSegment);
      samples.push({ x, y, s: 0, tx: 0, ty: 0, nx: 0, ny: 0 });
    }
  }
  let length = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i], b = samples[(i + 1) % samples.length];
    a.s = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  for (let i = 0; i < samples.length; i++) {
    const prev = samples[(i - 1 + samples.length) % samples.length];
    const next = samples[(i + 1) % samples.length];
    const dx = next.x - prev.x, dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    samples[i].tx = dx / len; samples[i].ty = dy / len;
    samples[i].nx = -samples[i].ty; samples[i].ny = samples[i].tx;
  }
  const ramps = RAMP_FRACTIONS.map((f) => Math.floor(f * samples.length));
  return { samples, count: samples.length, length, ramps, roadHalf: ROAD_WIDTH / 2 };
}

export function sampleAt(track, index) {
  const c = track.count;
  return track.samples[((index % c) + c) % c];
}

export function pointAt(track, index, lateral = 0) {
  const s = sampleAt(track, index);
  return { x: s.x + s.nx * lateral, y: s.y + s.ny * lateral, angle: Math.atan2(s.ty, s.tx) };
}

export function nearestOnTrack(track, x, y, hintIndex = 0) {
  const c = track.count;
  let best = hintIndex, bestDist = Infinity;
  for (let k = -60; k <= 60; k++) {
    const idx = ((hintIndex + k) % c + c) % c;
    const s = track.samples[idx];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestDist) { bestDist = d; best = idx; }
  }
  const s = track.samples[best];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { index: best, distance: Math.sqrt(bestDist), lateral };
}

export function curvatureAhead(track, index, lookahead) {
  const a = sampleAt(track, index);
  const b = sampleAt(track, index + lookahead);
  const dot = Math.max(-1, Math.min(1, a.tx * b.tx + a.ty * b.ty));
  return Math.acos(dot);
}

export function wrapDelta(track, from, to) {
  const c = track.count;
  let d = (to - from) % c;
  if (d > c / 2) d -= c;
  if (d < -c / 2) d += c;
  return d;
}
