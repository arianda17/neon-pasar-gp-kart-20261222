// Rendering: neon night-market circuit, karts, particles, HUD, title, countdown,
// pause, podium. All procedural, no external assets. Camera follows the player
// with a tilt (scaleY 0.55) for a pseudo-3D oblique view.
import { trackPosition, TRACK, TRACK_LENGTH } from './track.js';
import { KART_COLOURS, driftColour } from './karts.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_RACE = 'race';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_PODIUM = 'podium';

export function render(ctx, W, H, state, camera, dt, time) {
  // Background sky gradient (indigo night).
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#06041a');
  g.addColorStop(0.4, '#0d0830');
  g.addColorStop(1, '#1a0b2e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Stars.
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 60; i++) {
    const x = (i * 127.3) % W;
    const y = (i * 89.1) % (H * 0.35);
    const tw = 0.4 + 0.6 * Math.sin(time * 2 + i);
    ctx.globalAlpha = tw * 0.8;
    ctx.beginPath();
    ctx.arc(x, y, 0.6 + (i % 3) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Ferris wheel (decor) in the corner.
  drawFerrisWheel(ctx, W * 0.85, H * 0.18, 110, time);

  // Camera transform: tilt + follow player.
  const cx = camera ? camera.x : W / 2;
  const cy = camera ? camera.y : H / 2;
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(1, 0.55);
  ctx.translate(-cx, -cy);
  ctx.rotate(0);

  // Track surface: wide teal ribbon.
  drawTrack(ctx, time);

  // Decor (stalls, carts, lanterns) along the track.
  drawDecor(ctx, time);

  // Boost pads (chevron strips).
  drawBoostPads(ctx, time);

  // Item crates.
  if (state.items) state.items.render(ctx);

  // Oil slicks already rendered by items.

  // Karts (sorted by y for painter's order).
  const sorted = [...state.karts].sort((a, b) => a.y - b.y);
  for (const k of sorted) drawKart(ctx, k, time);

  // Particles.
  drawParticles(ctx, state, time);

  // Confetti.
  if (state.confetti) state.confetti.forEach((c) => {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.a);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
    ctx.restore();
  });

  ctx.restore();

  // Headlight cones: drawn in screen space for the player and a couple rivals.
  drawHeadlights(ctx, W, H, state, camera);

  // HUD overlay (screen space).
  if (state.screen === SCREEN_RACE || state.screen === SCREEN_COUNTDOWN || state.screen === SCREEN_PAUSED) {
    drawHUD(ctx, W, H, state, time);
  }
  if (state.screen === SCREEN_COUNTDOWN) drawCountdown(ctx, W, H, state);
  if (state.screen === SCREEN_PAUSED) drawPause(ctx, W, H);
  if (state.screen === SCREEN_TITLE) drawTitle(ctx, W, H, state, time);
  if (state.screen === SCREEN_PODIUM) drawPodium(ctx, W, H, state, time);
  if (state.wrongWay) drawWrongWay(ctx, W, H, time);
}

function drawTrack(ctx, time) {
  // Road surface: teal ribbon along the centerline.
  const w = TRACK.length;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Asphalt base
  ctx.strokeStyle = '#0a3a3a';
  ctx.lineWidth = 96;
  ctx.beginPath();
  ctx.moveTo(TRACK[0].x, TRACK[0].y);
  for (let i = 1; i < w; i++) ctx.lineTo(TRACK[i].x, TRACK[i].y);
  ctx.closePath();
  ctx.stroke();
  // Teal surface
  ctx.strokeStyle = '#0f6b6b';
  ctx.lineWidth = 72;
  ctx.beginPath();
  ctx.moveTo(TRACK[0].x, TRACK[0].y);
  for (let i = 1; i < w; i++) ctx.lineTo(TRACK[i].x, TRACK[i].y);
  ctx.closePath();
  ctx.stroke();
  // Centre line (dashed, glowing)
  ctx.setLineDash([14, 14]);
  ctx.strokeStyle = 'rgba(0, 242, 255, 0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(TRACK[0].x, TRACK[0].y);
  for (let i = 1; i < w; i++) ctx.lineTo(TRACK[i].x, TRACK[i].y);
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  // Edge lines (glowing magenta/cyan)
  ctx.strokeStyle = 'rgba(255, 0, 119, 0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(TRACK[0].x + TRACK[0].nx * 36, TRACK[0].y + TRACK[0].ny * 36);
  for (let i = 1; i < w; i++) ctx.lineTo(TRACK[i].x + TRACK[i].nx * 36, TRACK[i].y + TRACK[i].ny * 36);
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0, 242, 255, 0.9)';
  ctx.beginPath();
  ctx.moveTo(TRACK[0].x - TRACK[0].nx * 36, TRACK[0].y - TRACK[0].ny * 36);
  for (let i = 1; i < w; i++) ctx.lineTo(TRACK[i].x - TRACK[i].nx * 36, TRACK[i].y - TRACK[i].ny * 36);
  ctx.closePath();
  ctx.stroke();
  // Kerbs: red-white strips at the apexes every 80 units.
  for (let i = 0; i < w; i += 6) {
    const seg = TRACK[i];
    const side = (i % 12 === 0) ? 1 : -1;
    ctx.fillStyle = (i % 12 === 0) ? '#ff2222' : '#ffffff';
    ctx.fillRect(seg.x + seg.nx * side * 38, seg.y + seg.ny * side * 38, 8, 8);
  }
  // Start/finish checkered line at s=0.
  const p0 = trackPosition(0, 0);
  const t0 = TRACK[0];
  const n = t0.nx, nn = t0.ny;
  const tw = t0.width + 8;
  for (let j = -Math.ceil(tw / 8); j <= Math.ceil(tw / 8); j++) {
    ctx.fillStyle = (j % 2 === 0) ? '#ffffff' : '#000000';
    ctx.fillRect(p0.x + n * (j * 8), p0.y + nn * (j * 8) - 2, 8, 4);
  }
  // Direction arrows: every 150 units.
  for (let i = 0; i < w; i += 12) {
    const seg = TRACK[i];
    ctx.save();
    ctx.translate(seg.x, seg.y);
    ctx.rotate(Math.atan2(seg.ty, seg.tx));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-10, -6);
    ctx.lineTo(-10, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawDecor(ctx, time) {
  // Lanterns, stalls, carts along the track.
  for (let i = 0; i < TRACK.length; i += 14) {
    const seg = TRACK[i];
    const side = (i % 28 === 0) ? -1 : 1;
    const off = side * (seg.width + 18);
    const x = seg.x + seg.nx * off;
    const y = seg.y + seg.ny * off;
    if (i % 42 === 0) {
      // Stall awning (striped).
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(seg.ty, seg.tx));
      ctx.fillStyle = '#ff0077';
      ctx.fillRect(-14, -6, 28, 12);
      for (let j = -14; j < 14; j += 7) {
        ctx.fillStyle = (j % 14 === 0) ? '#ffd800' : '#ffffff';
        ctx.fillRect(j, -6, 7, 12);
      }
      // String light above.
      ctx.strokeStyle = '#ffd800';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-14, -10);
      ctx.lineTo(14, -10);
      ctx.stroke();
      ctx.restore();
    } else if (i % 28 === 0) {
      // Lantern.
      ctx.save();
      ctx.translate(x, y);
      const sway = Math.sin(time * 2 + i) * 0.15;
      ctx.rotate(sway);
      ctx.fillStyle = '#ff7700';
      ctx.shadowColor = '#ff7700';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();
    } else {
      // Food cart (small).
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = '#00f2ff';
      ctx.fillRect(-6, -4, 12, 8);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-4, -6, 8, 2);
      ctx.restore();
    }
  }
}

function drawBoostPads(ctx, time) {
  // Boost pads as chevron strips across the track.
  const pads = [
    { s: 600, width: 60, count: 5 },
    { s: 1400, width: 60, count: 5 },
    { s: 2600, width: 60, count: 5 },
    { s: 3600, width: 60, count: 5 },
  ];
  for (const pad of pads) {
    for (let i = 0; i < pad.count; i++) {
      const d = -pad.width / 2 + (i / (pad.count - 1)) * pad.width;
      const pos = trackPosition(pad.s, d);
      const t = TRACK[Math.floor((pad.s / TRACK_LENGTH) * TRACK.length) % TRACK.length];
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(Math.atan2(t.ty, t.tx));
      ctx.fillStyle = '#00ff88';
      ctx.shadowColor = '#00ff88';
      ctx.shadowBlur = 8;
      ctx.fillRect(-6, -3, 12, 6);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-4, -2);
      ctx.lineTo(4, 0);
      ctx.lineTo(-4, 2);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();
    }
  }
}

function drawKart(ctx, kart, time) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  ctx.rotate(kart.angle + (kart.flip || 0));
  // Shadow.
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.ellipse(2, 3, 14, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  // Body.
  ctx.shadowColor = kart.colour;
  ctx.shadowBlur = kart.boost > 0 ? 22 : 12;
  ctx.fillStyle = kart.colour;
  // Rounded body.
  ctx.beginPath();
  ctx.roundRect(-13, -8, 26, 16, 6);
  ctx.fill();
  // Cockpit.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.ellipse(2, 0, 5, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Helmet.
  ctx.fillStyle = kart.isPlayer ? '#ffffff' : kart.colour;
  ctx.beginPath();
  ctx.arc(6, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#111111';
  ctx.fillRect(-10, -10, 5, 3);
  ctx.fillRect(-10, 7, 5, 3);
  ctx.fillRect(6, -10, 5, 3);
  ctx.fillRect(6, 7, 5, 3);
  ctx.shadowBlur = 0;
  // Drift sparks.
  if (kart.drifting && kart.driftCharge > 0) {
    const col = driftColour(kart.driftCharge);
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = col;
    ctx.shadowColor = col;
    ctx.shadowBlur = 10;
    for (let i = 0; i < 6; i++) {
      const a = time * 12 + i * 1.0;
      ctx.beginPath();
      ctx.arc(-8 + Math.cos(a) * 4, Math.sin(a) * 8, 2 + (i % 2), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  // Boost flames.
  if (kart.boost > 0) {
    ctx.save();
    ctx.globalAlpha = 0.85;
    const flame = ctx.createLinearGradient(-14, 0, -30, 0);
    flame.addColorStop(0, '#ff7700');
    flame.addColorStop(1, 'rgba(255,0,0,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-13, -5);
    ctx.lineTo(-28 - Math.random() * 6, 0);
    ctx.lineTo(-13, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Smoke.
  if (kart.smoke > 0) {
    ctx.save();
    ctx.globalAlpha = 0.35 * (kart.smoke / 8);
    ctx.fillStyle = '#888888';
    ctx.beginPath();
    ctx.arc(-16, 0, 6 + (8 - kart.smoke) * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Item icon floating above.
  if (kart.item) {
    ctx.save();
    ctx.translate(0, -16);
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(itemIcon(kart.item), 0, 0);
    ctx.restore();
  }
  // Invincible rainbow trail (starfruit).
  if (kart.invincible > 0 && kart.item === null) {
    ctx.save();
    ctx.globalAlpha = 0.4;
    ctx.strokeStyle = '#ff00ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-13, 0);
    ctx.lineTo(-22, 0);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function itemIcon(kind) {
  return { rocket: '🚀', shield: '🛡', oil: '🛢', magnet: '🧲', star: '⭐' }[kind] || '?';
}

function drawParticles(ctx, state, time) {
  for (const p of state.particles || []) {
    ctx.save();
    ctx.globalAlpha = p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawFerrisWheel(ctx, x, y, r, time) {
  ctx.save();
  ctx.translate(x, y);
  // Silhouette.
  ctx.strokeStyle = '#2a1a4a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  // Spokes + cabins.
  const cabins = 8;
  for (let i = 0; i < cabins; i++) {
    const a = (i / cabins) * Math.PI * 2 + time * 0.4;
    const cx = Math.cos(a) * r;
    const cy = Math.sin(a) * r;
    ctx.strokeStyle = '#2a1a4a';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(cx, cy);
    ctx.stroke();
    // Cabin (lit).
    ctx.fillStyle = ['#ff0077', '#ffd800', '#00f2ff', '#00ff88'][i % 4];
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 8;
    ctx.fillRect(cx - 4, cy - 4, 8, 8);
    ctx.shadowBlur = 0;
  }
  ctx.restore();
}

function drawHeadlights(ctx, W, H, state, camera) {
  // Subtle cones from the player kart toward its heading.
  if (!state.player) return;
  const k = state.player;
  const cx = camera ? camera.x : W / 2;
  const cy = camera ? camera.y : H / 2;
  const sx = (k.x - cx) + W / 2;
  const sy = (k.y - cy) * 0.55 + H / 2;
  const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, 120);
  grad.addColorStop(0, 'rgba(255,255,200,0.18)');
  grad.addColorStop(1, 'rgba(255,255,200,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.arc(sx, sy, 120, k.angle - 0.5, k.angle + 0.5);
  ctx.closePath();
  ctx.fill();
}

function drawHUD(ctx, W, H, state, time) {
  // Top-left: LAP
  ctx.save();
  ctx.font = 'bold 34px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = '#000000';
  ctx.shadowBlur = 6;
  const lap = state.player ? Math.min(3, state.player.lap) : 1;
  ctx.fillText(`LAP ${lap}/3`, 16, 40);
  // Top: position.
  const pos = state.player ? (state.player.place || 1) : 1;
  const ord = ordinal(pos);
  ctx.font = 'bold 30px sans-serif';
  ctx.fillStyle = '#ffd800';
  ctx.fillText(`${pos}${ord}`, W / 2 - 30, 40);
  // Timer top-right.
  ctx.font = 'bold 24px monospace';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'right';
  ctx.fillText(formatTime(state.time || 0), W - 16, 36);
  // Speedometer bottom-right above minimap.
  ctx.textAlign = 'left';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillStyle = '#00f2ff';
  const speed = state.player ? Math.round(state.player.speed * 12) : 0;
  ctx.fillText(`${speed} km/h`, W - 180, H - 120);
  // Minimap bottom-right.
  drawMinimap(ctx, W, H, state);
  // Held item bottom-left.
  drawHeldItem(ctx, W, H, state);
  ctx.restore();
}

function ordinal(n) {
  if (n === 1) return 'st';
  if (n === 2) return 'nd';
  if (n === 3) return 'rd';
  return 'th';
}

function formatTime(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t % 1) * 100);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
}

function drawMinimap(ctx, W, H, state) {
  const size = 110;
  const x = W - size - 16;
  const y = H - size - 16;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x, y, size, size);
  ctx.strokeStyle = '#00f2ff';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, size, size);
  // Track dots.
  ctx.fillStyle = '#0f6b6b';
  const step = Math.max(1, Math.floor(TRACK.length / 80));
  for (let i = 0; i < TRACK.length; i += step) {
    const seg = TRACK[i];
    const mx = x + ((seg.x + 600) / 1600) * size;
    const my = y + ((seg.y + 600) / 1600) * size;
    ctx.fillRect(mx, my, 1, 1);
  }
  // Racer dots.
  for (const k of state.karts) {
    const mx = x + ((k.x + 600) / 1600) * size;
    const my = y + ((k.y + 600) / 1600) * size;
    ctx.fillStyle = k.isPlayer ? '#ffffff' : k.colour;
    ctx.beginPath();
    ctx.arc(mx, my, k.isPlayer ? 3.5 : 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawHeldItem(ctx, W, H, state) {
  const k = state.player;
  const kind = k ? k.item : null;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(16, H - 80, 70, 70);
  ctx.strokeStyle = '#00f2ff';
  ctx.lineWidth = 2;
  ctx.strokeRect(16, H - 80, 70, 70);
  ctx.font = 'bold 14px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('ITEM', 26, H - 88);
  ctx.font = '36px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(kind ? itemIcon(kind) : '—', 51, H - 30);
  ctx.textAlign = 'left';
  ctx.restore();
}

function drawCountdown(ctx, W, H, state) {
  const t = state.countdown;
  const txt = t > 0 ? String(Math.ceil(t)) : 'GO!';
  ctx.save();
  ctx.font = 'bold 96px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = t > 0 ? '#ffd800' : '#00ff88';
  ctx.shadowColor = '#000000';
  ctx.shadowBlur = 12;
  ctx.fillText(txt, W / 2, H / 2);
  ctx.restore();
}

function drawPause(ctx, W, H) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, 0, W, H);
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('PAUSED', W / 2, H / 2);
  ctx.font = '22px sans-serif';
  ctx.fillText('Press Esc to resume', W / 2, H / 2 + 40);
  ctx.restore();
}

function drawTitle(ctx, W, H, state, time) {
  // String lights above.
  ctx.save();
  ctx.strokeStyle = '#ffd800';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 60) {
    const y = 60 + Math.sin(x * 0.02 + time) * 8;
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  for (let x = 20; x <= W; x += 60) {
    const y = 60 + Math.sin(x * 0.02 + time) * 8;
    ctx.fillStyle = ['#ff0077', '#ffd800', '#00f2ff', '#00ff88'][Math.floor(x / 60) % 4];
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.restore();
  // Title.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = 'bold 88px sans-serif';
  ctx.fillStyle = '#00f2ff';
  ctx.shadowColor = '#00f2ff';
  ctx.shadowBlur = 24;
  ctx.fillText('NEON PASAR GP', W / 2, 170);
  ctx.font = 'bold 28px sans-serif';
  ctx.fillStyle = '#ffd800';
  ctx.shadowBlur = 0;
  ctx.fillText('Night market grand prix — 3 laps, 8 racers', W / 2, 210);
  // Grid of karts under the title.
  for (let i = 0; i < 8; i++) {
    const x = W / 2 - 180 + (i % 4) * 120;
    const y = 260 + Math.floor(i / 4) * 60;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = KART_COLOURS[i];
    ctx.shadowColor = KART_COLOURS[i];
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.roundRect(-18, -8, 36, 16, 6);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();
  }
  // How to play panel.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(W / 2 - 260, 400, 520, 230);
  ctx.strokeStyle = '#00f2ff';
  ctx.lineWidth = 2;
  ctx.strokeRect(W / 2 - 260, 400, 520, 230);
  ctx.font = 'bold 22px sans-serif';
  ctx.fillStyle = '#ffd800';
  ctx.textAlign = 'center';
  ctx.fillText('How to play', W / 2, 430);
  ctx.font = '18px sans-serif';
  ctx.fillStyle = '#ffffff';
  const lines = [
    'Arrows / WASD — drive',
    'Shift — drift (blue → orange sparks, release = boost)',
    'Space — use item   M — mute   R — restart   Esc — pause',
    'Pick up glowing gift crates for items. Cross the finish first!',
  ];
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 465 + i * 30));
  // Start button.
  ctx.fillStyle = '#00ff88';
  ctx.shadowColor = '#00ff88';
  ctx.shadowBlur = 14;
  ctx.fillRect(W / 2 - 90, 650, 180, 50);
  ctx.shadowBlur = 0;
  ctx.font = 'bold 26px sans-serif';
  ctx.fillStyle = '#000000';
  ctx.fillText('START', W / 2, 683);
  ctx.restore();
}

function drawPodium(ctx, W, H, state, time) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.font = 'bold 72px sans-serif';
  ctx.fillStyle = '#ffd800';
  ctx.shadowColor = '#ffd800';
  ctx.shadowBlur = 18;
  ctx.fillText(state.win ? 'YOU WIN!' : `FINISHED ${ordinal(state.playerPlace)}!`, W / 2, 120);
  ctx.shadowBlur = 0;
  ctx.font = 'bold 30px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`Time: ${formatTime(state.finishTime || 0)}`, W / 2, 170);
  ctx.fillText(`Best lap: ${formatTime(state.bestLap || 0)}`, W / 2, 210);
  // Podium blocks.
  const top3 = state.top3 || [];
  const heights = [120, 90, 70];
  const xs = [W / 2, W / 2 - 160, W / 2 + 160];
  const order = [0, 1, 2];
  order.forEach((rank) => {
    const k = top3[rank];
    if (!k) return;
    const h = heights[rank];
    const x = xs[rank];
    const y = H - 200;
    ctx.fillStyle = k.isPlayer ? '#00f2ff' : k.colour;
    ctx.shadowColor = k.isPlayer ? '#00f2ff' : k.colour;
    ctx.shadowBlur = 12;
    ctx.fillRect(x - 60, y - h, 120, h);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(`${rank + 1}${ordinal(rank + 1)}`, x, y - h - 10);
    ctx.font = '18px sans-serif';
    ctx.fillText(k.isPlayer ? 'YOU' : `Rival ${k.id}`, x, y - h - 36);
  });
  // Play Again button.
  ctx.fillStyle = '#00ff88';
  ctx.shadowColor = '#00ff88';
  ctx.shadowBlur = 14;
  ctx.fillRect(W / 2 - 100, H - 80, 200, 50);
  ctx.shadowBlur = 0;
  ctx.font = 'bold 24px sans-serif';
  ctx.fillStyle = '#000000';
  ctx.fillText('PLAY AGAIN', W / 2, H - 48);
  ctx.restore();
}

function drawWrongWay(ctx, W, H, time) {
  ctx.save();
  ctx.font = 'bold 48px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff2222';
  ctx.shadowColor = '#ff2222';
  ctx.shadowBlur = 12;
  const pulse = 0.7 + 0.3 * Math.sin(time * 8);
  ctx.globalAlpha = pulse;
  ctx.fillText('WRONG WAY', W / 2, H - 60);
  ctx.restore();
}
