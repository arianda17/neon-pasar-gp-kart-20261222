// Neon Pasar GP — main game loop. Wires track, karts, AI, items, physics,
// audio and render into a playable 3-lap race. Staged screenshot scenes
// (?shot=grid|race|items&seed=N) build a deterministic world and render it.
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createKart, KART_COLOURS, drive, trackConstrain, trackProject, holdItem, dropItem, itemIcon } from './karts.js';
import { createRandom } from './random.js';
import { createCrate, createRocket, createOil, ItemManager, randomItem } from './items.js';
import { aiInput } from './ai.js';
import { resolveKartCollisions, containWorld } from './physics.js';
import { render, SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_PAUSED, SCREEN_PODIUM } from './render.js';
import { trackPosition, TRACK_LENGTH, TRACK } from './track.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = 1280, H = 800;
canvas.width = W; canvas.height = H;

const input = createInput(canvas);
const audio = createAudio();
const rng = createRandom(Date.now() & 0xffffffff);
const items = new ItemManager(rng);

// Staged screenshot support.
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SHOT_SEED = parseInt(params.get('seed') || '1', 10);

const state = {
  screen: SHOT ? SCREEN_RACE : SCREEN_TITLE,
  time: 0,
  bestLap: 0,
  karts: [],
  player: null,
  items,
  particles: [],
  confetti: [],
  wrongWay: false,
  wrongWayTimer: 0,
  countdown: 0,
  raceStart: false,
  finished: false,
  win: false,
  playerPlace: null,
  top3: [],
  shot: false,
  shotReady: false,
  shotName: SHOT,
};

let lapBanner = 0;
let lapBannerTimer = 0;
let lastTime = performance.now();

function spawnParticle(x, y, color, count = 10) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = Math.random() * 5 + 1;
    state.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, r: Math.random() * 3 + 1, color });
  }
}

function spawnConfetti(count = 60) {
  for (let i = 0; i < count; i++) {
    state.confetti.push({
      x: state.player.x, y: state.player.y - 10,
      vx: (Math.random() - 0.5) * 12, vy: (Math.random() - 0.5) * 12 - 2,
      a: Math.random() * Math.PI * 2,
      w: Math.random() * 6 + 4, h: Math.random() * 6 + 4,
      color: ['#ff0077', '#ffd800', '#00f2ff', '#00ff88'][Math.floor(Math.random() * 4)],
      life: 1,
    });
  }
}

function createKarts() {
  const karts = [];
  for (let i = 0; i < 8; i++) {
    const k = createKart(i, KART_COLOURS[i], i === 0);
    k.skill = 0.55 + i * 0.06;
    k.aggression = 0.5 + Math.random() * 0.4;
    karts.push(k);
  }
  return karts;
}

function gridPositions() {
  // Two columns behind the start line (negative s), facing along the track.
  const pos = [];
  const s0 = trackPosition(0, 0);
  const t = TRACK[0];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 2; col++) {
      const s = -18 - row * 13;
      const d = (col === 0 ? -13 : 13) + (row % 2 === 0 ? 0 : 2);
      const p = trackPosition(s, d);
      pos.push({ x: p.x, y: p.y, angle: Math.atan2(t.ty, t.tx), s, d });
    }
  }
  return pos;
}

function startRace() {
  const grids = gridPositions();
  state.karts = createKarts();
  state.player = state.karts[0];
  for (let i = 0; i < state.karts.length; i++) {
    const g = grids[i];
    const k = state.karts[i];
    k.x = g.x; k.y = g.y; k.angle = g.angle; k.s = g.s; k.d = g.d;
    k.speed = 0; k.lap = 1; k.finished = false; k.finishTime = null;
    k.place = null; k.item = null; k.driftCharge = 0; k.spin = 0; k.boost = 0; k.invincible = 0;
    k.trail = [];
    k._proj = { s: g.s, d: g.d, angle: g.angle, width: 46 };
  }
  state.time = 0;
  state.bestLap = 0;
  state.finished = false;
  state.win = false;
  state.playerPlace = null;
  state.top3 = [];
  state.particles = [];
  state.confetti = [];
  state.screen = SCREEN_COUNTDOWN;
  state.countdown = 3.2;
  lapBanner = 1;
  lapBannerTimer = 2.2;
  audio.engineStart();
  audio.beep(880, 0.1);
  seedCratesReal();
}
function seedCratesReal() {
  const rows = [];
  const spacing = TRACK_LENGTH / 6;
  for (let i = 1; i <= 5; i++) {
    const s = i * spacing + 100;
    const count = 3 + Math.floor(rng.next() * 2);
    rows.push({ s, width: TRACK[0].width * 1.5, count, kind: 'crate' });
  }
  items.seed(rows);
}

function places() {
  // Finished karts take places 1..F (by finish time); not-finished karts
  // follow, ordered by lap then track distance.
  const finished = state.karts.filter((k) => k.finished).sort((a, b) => (a.finishTime || 0) - (b.finishTime || 0));
  const notFinished = state.karts.filter((k) => !k.finished);
  notFinished.sort((a, b) => {
    if (b.lap !== a.lap) return b.lap - a.lap;
    return b.s - a.s;
  });
  let place = 1;
  for (const k of finished) k.place = place++;
  for (const k of notFinished) k.place = place++;
  state.playerPlace = state.player ? state.player.place : null;
  state.top3 = state.karts.slice().sort((a, b) => (a.place || 99) - (b.place || 99)).slice(0, 3);
}

function lapProgress(kart) {
  return kart.lap + (kart.s % TRACK_LENGTH) / TRACK_LENGTH;
}

function update(dt) {
  input.endFrame();
  if (state.shot) {
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx; p.y += p.vy; p.life -= dt * 1.2; p.r *= 0.94;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (const c of state.confetti) { c.x += c.vx; c.y += c.vy; c.vy += 0.4; c.life -= dt * 0.9; c.a += 0.1; }
    state.confetti = state.confetti.filter((c) => c.life > 0);
    state.camera = { x: state.player.x, y: state.player.y };
    return;
  }
  if (state.screen === SCREEN_TITLE) {
    const clicks = input.takeClicks();
    let started = false;
    for (const c of clicks) {
      if (c.x >= W / 2 - 90 && c.x <= W / 2 + 90 && c.y >= 650 && c.y <= 700) started = true;
    }
    if (input.pressed('start')) { input.consume('start'); started = true; }
    if (started) startRace();
    return;
  }
  if (state.screen === SCREEN_PAUSED) {
    if (input.pressed('pause')) { input.consume('pause'); state.screen = SCREEN_RACE; }
    if (input.pressed('restart')) { input.consume('restart'); startRace(); }
    return;
  }
  if (state.screen === SCREEN_PODIUM) {
    const clicks = input.takeClicks();
    let again = false;
    for (const c of clicks) {
      if (c.x >= W / 2 - 100 && c.x <= W / 2 + 100 && c.y >= H - 80 && c.y <= H - 30) again = true;
    }
    if (input.pressed('start') || input.pressed('restart') || again) {
      input.consume('start'); input.consume('restart'); startRace();
    }
    return;
  }

  if (state.screen === SCREEN_COUNTDOWN) {
    state.countdown -= dt;
    if (state.countdown <= 0) {
      state.countdown = 0;
      state.screen = SCREEN_RACE;
      audio.go();
    }
    // Karts idle at grid during countdown; handle early throttle wheelspin.
    for (const k of state.karts) {
      if (k === state.player && input.down('up') && state.countdown > 0) {
        k.spin = 0.6; // wheelspin penalty
        k.speed = 0;
      }
    }
    return;
  }

  // RACE
  input.takeClicks();
  state.time += dt;
  const player = state.player;

  // Countdown lights effect during first seconds.
  if (state.time < 0) {}

  // Player drive.
  drive(player, input, dt, audio);

  // AI drive + items.
  for (let i = 1; i < state.karts.length; i++) {
    const k = state.karts[i];
    if (k.finished) continue;
    const ain = aiInput(k, state.karts, null, dt, rng);
    // Fake input object for drive().
    const fakeInput = { accel: ain.accel, steer: ain.steer, drifting: ain.drifting, down: (n) => n === 'up' ? ain.accel > 0 : false };
    drive(k, fakeInput, dt, audio);
    // AI item use.
    if (k.item && Math.random() < 0.006 && k.speed > 1) {
      if (items.useItem(k, state.karts, { spawnParticle })) {
        if (k.item) audio.pickup();
      }
    }
    // AI drop oil occasionally when holding oil? handled by useItem.
  }

  // Project each kart onto track, apply off-track/wall.
  for (const k of state.karts) {
    if (k.finished) continue;
    const p = trackProject(k.x, k.y);
    k._proj = p;
    trackConstrain(k, (s) => widthAt(s), dt);
    // Advance cumulative track distance (odometer).
    k.s += k.speed * dt;
    // Wrong-way detection: moving backward fast.
    if (k === player && k.speed < -0.5 && Math.abs(k._proj.d) < 40) {
      state.wrongWay = true;
      state.wrongWayTimer = 1.0;
    } else if (k === player) {
      state.wrongWayTimer = Math.max(0, state.wrongWayTimer - dt);
      if (state.wrongWayTimer <= 0) state.wrongWay = false;
    }
  }

  // Kart-kart collisions.
  resolveKartCollisions(state.karts, audio);
  containWorld(state.karts, W * 4, H * 4);

  // Items update.
  items.update(state.karts, { spawnParticle }, dt);

  // Oil vs karts.
  for (const k of state.karts) {
    if (k.finished) continue;
    items.checkOil(k);
  }

  // Player item use.
  if (input.pressed('item') && player.item && !player.finished) {
    input.consume('item');
    items.useItem(player, state.karts, { spawnParticle });
  }

  // Lap counting: crossing the finish line forward.
  for (const k of state.karts) {
    if (k.finished) continue;
    const prevS = k._prevS === undefined ? k.s : k._prevS;
    k._prevS = k.s;
    const prevMod = ((prevS % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
    const curMod = ((k.s % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
    if (prevMod > TRACK_LENGTH * 0.82 && curMod < TRACK_LENGTH * 0.10 && k.speed > 0) {
      k.lap++;
      if (k.lap > 3) {
        finishKart(k);
      } else if (k === player) {
        lapBanner = k.lap;
        lapBannerTimer = 2.0;
        audio.cheer();
      }
    }
  }

  places();

  // Particles / confetti / camera.
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x += p.vx; p.y += p.vy; p.life -= dt * 1.2; p.r *= 0.94;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
  for (const c of state.confetti) {
    c.x += c.vx; c.y += c.vy; c.vy += 0.4; c.life -= dt * 0.9; c.a += 0.1;
  }
  state.confetti = state.confetti.filter((c) => c.life > 0);

  // Camera follows player.
  state.camera = { x: player.x, y: player.y };
}

function finishKart(k) {
  k.finished = true;
  k.finishTime = state.time;
  k.speed = 0;
  k.place = (state.karts.filter((x) => x.finished).length) + 1;
  if (k === state.player) {
    state.finished = true;
    state.win = k.place === 1;
    state.playerPlace = k.place;
    state.top3 = state.karts.slice().sort((a, b) => (a.place || 99) - (b.place || 99)).slice(0, 3);
    spawnConfetti();
    audio.cheer();
    state.screen = SCREEN_PODIUM;
  }
}

function widthAt(s) {
  let ss = ((s % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  const idx = Math.floor(ss / (TRACK_LENGTH / TRACK.length)) % TRACK.length;
  return TRACK[idx].width;
}

// ---- staged screenshot scenes ----
function stageShot(name, seed) {
  const s = createRandom(seed);
  state.screen = SCREEN_RACE;
  state.karts = createKarts();
  state.player = state.karts[0];
  const grids = gridPositions();
  for (let i = 0; i < state.karts.length; i++) {
    const g = grids[i];
    const k = state.karts[i];
    k.x = g.x; k.y = g.y; k.angle = g.angle; k.s = g.s; k.d = g.d;
    k.speed = 0; k.lap = 1; k.finished = false; k.item = null; k.spin = 0; k.boost = 0; k.invincible = 0;
    k._proj = { s: g.s, d: g.d, angle: g.angle, width: 46 };
  }
  state.time = 120; // mid-race timer
  state.particles = [];
  state.confetti = [];
  state.wrongWay = false;
  state.camera = { x: state.player.x, y: state.player.y };
  state.shot = true;
  items.crates = [];
  seedCratesReal();

  if (name === 'grid') {
    // 8 karts on grid, countdown showing, LAP 1/3 HUD.
    state.countdown = 2;
    state.screen = SCREEN_COUNTDOWN;
    lapBanner = 1;
    lapBannerTimer = 3;
    // Leave karts at grid.
  } else if (name === 'race') {
    // Mid-race: push karts around a corner, player drifting.
    // Advance player partway around the track.
    advanceKartTo(state.player, TRACK_LENGTH * 0.28);
    state.player.speed = 4.5;
    state.player.drifting = true;
    state.player.driftCharge = 0.85;
    state.player.item = 'star';
    state.player.boost = 1;
    lapBanner = 2;
    lapBannerTimer = 3;
    // Rivals around.
    placeRivalsAround(state.player, TRACK_LENGTH * 0.28);
  } else if (name === 'items') {
    // Item chaos: LAP 3/3.
    lapBanner = 3;
    lapBannerTimer = 3;
    state.player.item = 'star';
    state.player.invincible = 6;
    // Rocket homing toward player from ahead.
    const ahead = trackPosition(state.player.s + 200, 0);
    items.rockets.push(createRocket(ahead.x + 80, ahead.y - 60, state.player));
    // Oil slick behind player.
    const behind = trackPosition(state.player.s - 160, 0);
    items.oils.push(createOil(behind.x, behind.y));
    // Shield bubble visual handled by invincible.
    placeRivalsAround(state.player, TRACK_LENGTH * 0.62);
  } else if (name === 'finish') {
    // Player crossing finish first.
    advanceKartTo(state.player, 0);
    state.player.lap = 3;
    state.player.s = TRACK_LENGTH + 5;
    state.player.finished = true;
    state.player.place = 1;
    state.player.finishTime = state.time;
    state.win = true;
    state.finished = true;
    state.playerPlace = 1;
    spawnConfetti(90);
    state.top3 = [state.player, state.karts[1], state.karts[2]];
    state.karts[1].place = 2; state.karts[2].place = 3;
    // Rivals near finish too.
    placeRivalsAround(state.player, TRACK_LENGTH * 0.95);
  }
  state.shotReady = true;
}

function advanceKartTo(kart, s) {
  const p = trackPosition(s, 0);
  kart.x = p.x; kart.y = p.y; kart.s = s;
  const t = TRACK[Math.floor((s / TRACK_LENGTH) * TRACK.length) % TRACK.length];
  kart.angle = Math.atan2(t.ty, t.tx);
  kart._proj = { s, d: 0, angle: kart.angle, width: 46 };
}

function placeRivalsAround(player, s) {
  for (let i = 1; i < state.karts.length; i++) {
    const k = state.karts[i];
    const offset = -200 - i * 90 + (i % 2 === 0 ? 40 : -40);
    const p = trackPosition(s + offset, (i % 2 === 0 ? -18 : 18));
    k.x = p.x; k.y = p.y; k.s = s + offset; k.speed = 3 + i * 0.4;
    const t = TRACK[Math.floor(((s + offset) / TRACK_LENGTH) * TRACK.length) % TRACK.length];
    k.angle = Math.atan2(t.ty, t.tx);
    k._proj = { s: s + offset, d: (i % 2 === 0 ? -18 : 18), angle: k.angle, width: 46 };
    k.item = i === 1 ? 'rocket' : i === 2 ? 'oil' : null;
  }
}

function draw() {
  const now = performance.now();
  let dt = (now - lastTime) / 1000;
  lastTime = now;
  dt = Math.min(dt, 0.1);

  update(dt);

  ctx.save();
  render(ctx, W, H, state, state.camera, dt, state.time);
  ctx.restore();

  // Lap banner (screen space).
  if (lapBannerTimer > 0) {
    lapBannerTimer -= dt;
    const pct = lapBannerTimer / 2.0;
    const y = 140 + (1 - pct) * 60;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 56px sans-serif';
    ctx.fillStyle = '#ffd800';
    ctx.shadowColor = '#000000';
    ctx.shadowBlur = 14;
    ctx.globalAlpha = Math.min(1, pct * 2);
    ctx.fillText(`LAP ${lapBanner}/3`, W / 2, y);
    if (lapBanner === 3) {
      ctx.font = 'bold 30px sans-serif';
      ctx.fillStyle = '#ff2222';
      ctx.fillText('FINAL LAP', W / 2, y + 42);
    }
    ctx.restore();
  }

  // Shot hook: after warmup frames, mark ready.
  if (SHOT && !state.shotReady) {
    // run a couple warmup frames so particles exist
  }

  if (!SHOT) requestAnimationFrame(draw);
}

if (SHOT) {
  stageShot(SHOT, SHOT_SEED);
  // Warm up a few frames then freeze on a good frame.
  let frames = 0;
  function warm() {
    draw();
    frames++;
    if (frames < 6) { requestAnimationFrame(warm); }
    else { state.shotReady = true; draw(); }
  }
  warm();
} else {
  lastTime = performance.now();
  requestAnimationFrame(draw);
}

// Expose for screenshot harness / console debugging.
window.__state = state;
window.__shotReady = () => state.shotReady;
window.startRace = startRace;
