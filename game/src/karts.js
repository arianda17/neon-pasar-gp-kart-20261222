// Kart state and driving: world-space position/heading, projected onto the
// track for laps, off-track slowdown and wall bounce. Drift charges blue ->
// orange sparks; release gives a boost. Held item floats above the kart.
import { widthAt, trackPosition, TRACK, TRACK_LENGTH } from './track.js';

const WHEELBASE = 15;
const BODY_W = 26;
const BODY_H = 15;

// Colours: player = neon cyan, rivals distinct saturated hues.
export const KART_COLOURS = [
  '#00f2ff', // 0 player
  '#ff0077', // 1 magenta
  '#ffd800', // 2 amber
  '#00ff88', // 3 green
  '#ff7700', // 4 orange
  '#a400ff', // 5 violet
  '#00ccff', // 6 azure
  '#ff0044', // 7 crimson
];

const ITEM_ICONS = {
  rocket: '🚀',
  shield: '🛡',
  oil: '🛢',
  magnet: '🧲',
  star: '⭐',
};

export function createKart(id, colour, isPlayer) {
  return {
    id,
    colour,
    isPlayer,
    x: 0,
    y: 0,
    angle: 0,
    speed: 0,
    s: 0,
    d: 0,
    lap: 1,
    finished: false,
    finishTime: null,
    place: null,
    item: null,
    driftCharge: 0,
    drifting: false,
    spin: 0,
    boost: 0,
    invincible: 0,
    smoke: 0,
    wheels: 0,
    trail: [],
    flip: 0,
  };
}

export function resetKart(kart, x, y, angle) {
  kart.x = x;
  kart.y = y;
  kart.angle = angle;
  kart.speed = 0;
  kart.s = 0;
  kart.d = 0;
  kart.lap = 1;
  kart.finished = false;
  kart.finishTime = null;
  kart.place = null;
  kart.item = null;
  kart.driftCharge = 0;
  kart.drifting = false;
  kart.spin = 0;
  kart.boost = 0;
  kart.invincible = 0;
  kart.smoke = 0;
  kart.wheels = 0;
  kart.trail = [];
  kart.flip = 0;
}

// Drive a kart one frame. `input` is the player's input; AI supplies its own
// steer/accel through the same fields on a fake input object.
export function drive(kart, input, dt, audio) {
  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.angle += 4 * dt * (kart.drift || 0);
    kart.speed *= 0.90;
    kart.boost = Math.max(0, kart.boost - dt);
    kart.invincible = Math.max(0, kart.invincible - dt);
    kart.wheels += kart.speed * 0.9;
    kart.trail.push({ x: kart.x, y: kart.y, t: 0 });
    if (kart.trail.length > 8) kart.trail.shift();
    return;
  }

  const accel = input.accel !== undefined ? input.accel : (input.down('up') ? 1 : input.down('down') ? -0.5 : 0);
  const steer = input.steer !== undefined ? input.steer : (input.down('right') ? 1 : input.down('left') ? -1 : 0);
  const drifting = input.drifting !== undefined ? input.drifting : (input.down('drift') && steer !== 0);

  // Turn rate tightens at speed.
  const maxTurn = Math.max(0.022, 0.050 - Math.abs(kart.speed) * 0.005);
  const turn = steer * maxTurn * dt;

  if (drifting) {
    kart.drifting = true;
    kart.driftCharge = Math.min(1, kart.driftCharge + dt * 1.6);
    kart.angle += turn * 0.4 + steer * dt * 1.1; // slide into the turn
    kart.speed *= 0.95;
    kart.smoke = 5;
    kart.flip = steer * dt * 12;
  } else {
    kart.drifting = false;
    kart.angle += turn;
    kart.flip *= 0.8;
    if (kart.driftCharge > 0.35) {
      kart.boost = 1.5 + kart.driftCharge * 1.8;
      kart.smoke = 8;
      audio.engineUpdate(Math.min(1, kart.speed / 6 + 0.5));
    }
    kart.driftCharge = 0;
  }

  const targetSpeed = accel > 0 ? 6.0 : accel < 0 ? -1.6 : 2.4;
  if (accel !== 0) kart.speed += accel * 15 * dt;
  kart.speed += (targetSpeed - kart.speed) * 0.5 * dt;
  if (kart.boost > 0) {
    kart.speed += 12 * dt;
    kart.boost -= dt;
    kart.smoke = 6;
  }
  kart.speed = Math.max(-2.2, Math.min(8.5, kart.speed));

  kart.x += Math.cos(kart.angle) * kart.speed * dt;
  kart.y += Math.sin(kart.angle) * kart.speed * dt;
  kart.wheels += Math.abs(kart.speed) * 0.9 * dt;
  kart.boost = Math.max(0, kart.boost - dt);
  kart.invincible = Math.max(0, kart.invincible - dt);
  kart.smoke = Math.max(0, kart.smoke - dt * 3);

  if (kart.trail.length === 0 || Math.hypot(kart.x - kart.trail[kart.trail.length - 1].x, kart.y - kart.trail[kart.trail.length - 1].y) > 6) {
    kart.trail.push({ x: kart.x, y: kart.y, t: 0 });
    if (kart.trail.length > 14) kart.trail.shift();
  }
}

export function driftColour(charge) {
  if (charge < 0.45) return '#3388ff';
  if (charge < 0.75) return '#ffd800';
  return '#ff2222';
}

// Project onto track; apply off-track slowdown and wall clamp.
export function trackConstrain(kart, widthFn, dt) {
  const p = kart._proj;
  kart.s = p.s;
  kart.d = p.d;
  const width = widthFn(p.s);
  const over = Math.abs(p.d) - width;
  if (over > 0) {
    // Off-track slowdown: market ground drag.
    kart.speed *= 1 - Math.min(1, over / 30) * 0.55 * dt;
    // Wall: clamp back to road edge with a bounce when far out.
    if (over > width * 0.9 + 10) {
      const nudge = p.d > 0 ? width * 0.9 + 8 - p.d : -(width * 0.9 + 8) - p.d;
      kart.x += Math.cos(p.angle + Math.PI / 2) * nudge * 0.8;
      kart.y += Math.sin(p.angle + Math.PI / 2) * nudge * 0.8;
      kart.speed *= 0.45;
      kart.angle = p.angle + (kart.d > 0 ? -0.5 : 0.5);
    }
  }
}

// Project point onto nearest track sample: {s, d, angle}.
export function trackProject(x, y) {
  let bestS = 0;
  let bestD2 = Infinity;
  const step = TRACK.length;
  for (let i = 0; i < step; i++) {
    const seg = TRACK[i];
    const dx = x - seg.x;
    const dy = y - seg.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestS = (i / step) * TRACK_LENGTH;
    }
  }
  const seg = TRACK[Math.floor(bestS / (TRACK_LENGTH / step)) % step];
  const dx = x - seg.x, dy = y - seg.y;
  const along = dx * seg.tx + dy * seg.ty;
  const side = dx * seg.nx + dy * seg.ny;
  const s = bestS + along;
  const d = side;
  return { s, d, width: seg.width, angle: Math.atan2(seg.ty, seg.tx) };
}

// Item use helpers.
export function holdItem(kart, kind) { kart.item = kind; kart.itemTimer = 60; }
export function dropItem(kart) { const kind = kart.item; kart.item = null; return kind; }

// Return whether the kart can be affected by items right now.
export function vulnerable(kart) { return kart.invincible <= 0 && !kart.finished; }

export function itemIcon(kind) { return ITEM_ICONS[kind] || '?'; }
