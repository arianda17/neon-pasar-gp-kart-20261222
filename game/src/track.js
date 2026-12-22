// The Neon Pasar GP circuit: a closed night-market loop sampled from hand-placed
// control points. Everything the race needs lives here: the centerline, track
// width at every point, the start/finish line, boost pads and item crate rows.
// World coordinates; the camera follows the player at render time.
//
// Distance along the track (s) is the lap metric. A kart's (s, d) is its
// projection onto the centerline: s = nearest distance, d = signed lateral
// offset (+right / -left of center). project() converts world coordinates to
// { s, d, width, angle }.

import { createRandom } from './random.js';

// Control points of the market loop, clockwise from the start/finish line.
// x,y in world units; width = half the drivable road width at that point.
const CONTROL = [
  { x: 0, y: 0, width: 46 },       // 0 start/finish line, under the lantern arch
  { x: 0, y: -220, width: 44 },
  { x: 150, y: -430, width: 42 },
  { x: 420, y: -560, width: 40 },
  { x: 700, y: -520, width: 38 },  // ferris wheel corner
  { x: 900, y: -340, width: 40 },
  { x: 980, y: -120, width: 46 },
  { x: 1000, y: 160, width: 44 },
  { x: 940, y: 380, width: 42 },
  { x: 760, y: 560, width: 40 },
  { x: 520, y: 640, width: 38 },
  { x: 220, y: 560, width: 40 },
  { x: 0, y: 340, width: 44 },
  { x: -260, y: 180, width: 42 },
  { x: -380, y: -60, width: 40 },
  { x: -340, y: -260, width: 38 },
  { x: -140, y: -380, width: 40 },
  { x: 60, y: -300, width: 42 },
];

const SAMPLE_STEP = 12;
const LAP_CHECKPOINT_COUNT = 6;

// Interpolate track half-width along the control polyline by fraction 0..1.
function widthByFraction(f) {
  const n = CONTROL.length;
  const idx = f * n;
  const i0 = Math.floor(idx) % n;
  const i1 = (i0 + 1) % n;
  const t = idx - Math.floor(idx);
  return CONTROL[i0].width * (1 - t) + CONTROL[i1].width * t;
}

// Closed Catmull-Rom spline through CONTROL, sampled, then resampled uniformly.
function buildSamples() {
  const n = CONTROL.length;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let t = 0; t < 1; t += 0.2) {
      const t2 = t * t, t3 = t2 * t;
      const x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      pts.push({ x, y });
    }
  }
  pts.push({ ...pts[0] });
  const uniform = [{ ...pts[0] }];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i].x - pts[i - 1].x, dy = pts[i].y - pts[i - 1].y;
    const d = Math.hypot(dx, dy);
    if (d === 0) continue;
    const ux = dx / d, uy = dy / d;
    acc += d;
    while (acc >= SAMPLE_STEP) {
      acc -= SAMPLE_STEP;
      const last = uniform[uniform.length - 1];
      uniform.push({ x: last.x + ux * SAMPLE_STEP, y: last.y + uy * SAMPLE_STEP });
    }
  }
  uniform[uniform.length - 1] = { ...uniform[0] };
  return uniform;
}

const SAMPLES = buildSamples();

// Segment geometry (width assigned after TRACK_LENGTH is known).
const SEGMENTS = SAMPLES.map((p, i) => {
  const next = SAMPLES[(i + 1) % SAMPLES.length];
  const tx = next.x - p.x, ty = next.y - p.y;
  const len = Math.hypot(tx, ty) || 1;
  return {
    x: p.x, y: p.y,
    tx: tx / len, ty: ty / len,
    nx: -ty / len, ny: tx / len,
    width: widthByFraction(i / SAMPLES.length),
    len,
  };
});

export const TRACK_LENGTH = SEGMENTS.reduce((s, seg) => s + seg.len, 0);
export const TRACK = SEGMENTS;
export const SEG_LEN = TRACK_LENGTH / TRACK.length;
export const START_WIDTH = TRACK[0].width;

// Half-width of the drivable road at track distance s.
export function widthAt(s) {
  let ss = ((s % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  const idx = Math.floor(ss / SEG_LEN) % TRACK.length;
  return TRACK[idx].width;
}

// Tangent and normal at track distance s.
export function tangentAt(s) {
  let ss = ((s % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  const idx = Math.floor(ss / SEG_LEN) % TRACK.length;
  return { x: TRACK[idx].tx, y: TRACK[idx].ty };
}

// World position at distance s and lateral offset d.
export function trackPosition(s, d) {
  let ss = ((s % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  const idx = Math.floor(ss / SEG_LEN) % TRACK.length;
  const seg = TRACK[idx];
  const frac = (ss - idx * SEG_LEN) / seg.len;
  return {
    x: seg.x + seg.tx * (frac * seg.len) + seg.nx * d,
    y: seg.y + seg.ty * (frac * seg.len) + seg.ny * d,
  };
}

// Project a world point onto the centerline: { s, d, width, angle }.
export function project(x, y) {
  let bestI = 0;
  let bestD2 = Infinity;
  for (let i = 0; i < TRACK.length; i++) {
    const seg = TRACK[i];
    const dx = x - seg.x;
    const dy = y - seg.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestI = i;
    }
  }
  const seg = TRACK[bestI];
  const dx = x - seg.x, dy = y - seg.y;
  const along = dx * seg.tx + dy * seg.ty;
  const side = dx * seg.nx + dy * seg.ny;
  const s = ((bestI / TRACK.length) * TRACK_LENGTH) + along;
  const d = side;
  return { s, d, width: seg.width, angle: Math.atan2(seg.ty, seg.tx) };
}

// Boost pad rows across the track (distance, half-width span, count).
export function boostPads() {
  const pads = [];
  const spacing = TRACK_LENGTH / 8;
  for (let i = 1; i <= 7; i++) {
    pads.push({ s: i * spacing + 40, width: TRACK[0].width * 1.8, count: 5 });
  }
  return pads;
}

// Item crate rows across the track (distance, half-width span, count).
export function crateRows(rng) {
  const rows = [];
  const spacing = TRACK_LENGTH / 6;
  for (let i = 1; i <= 5; i++) {
    const s = i * spacing + 100;
    const count = 3 + Math.floor(rng.next() * 2);
    rows.push({ s, width: TRACK[0].width * 1.5, count, kind: 'crate' });
  }
  return rows;
}

// Stall/decor placement hints (distance, lateral offset, type).
export function decorHints() {
  const hints = [];
  const spacing = TRACK_LENGTH / 10;
  for (let i = 0; i < 10; i++) {
    const s = i * spacing;
    const side = i % 2 === 0 ? -1 : 1;
    hints.push({ s, d: side * (TRACK[0].width + 22), type: i % 3 === 0 ? 'stall' : i % 3 === 1 ? 'cart' : 'lantern' });
  }
  return hints;
}
