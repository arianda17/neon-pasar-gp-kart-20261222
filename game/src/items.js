// Items: pickup crates on the track, the sambal rocket, oil slicks, shield,
// starfruit and magnet. Weighted by position: trailing racers get stronger items.
import { trackPosition } from './track.js';

export const ITEM_KINDS = ['rocket', 'shield', 'oil', 'magnet', 'star'];

// Item weights by position (1 = leader). Trailing racers get stronger items.
const WEIGHTS = {
  1: { rocket: 20, shield: 30, oil: 30, magnet: 10, star: 5 },
  2: { rocket: 20, shield: 30, oil: 25, magnet: 15, star: 5 },
  3: { rocket: 25, shield: 25, oil: 20, magnet: 20, star: 5 },
  4: { rocket: 25, shield: 20, oil: 20, magnet: 20, star: 10 },
  5: { rocket: 25, shield: 15, oil: 15, magnet: 25, star: 15 },
  6: { rocket: 20, shield: 10, oil: 15, magnet: 25, star: 20 },
  7: { rocket: 15, shield: 5, oil: 10, magnet: 25, star: 30 },
  8: { rocket: 10, shield: 5, oil: 5, magnet: 20, star: 40 },
};

function pickItem(kindWeights, rng) {
  const total = Object.values(kindWeights).reduce((a, b) => a + b, 0);
  let r = rng.next() * total;
  for (const [kind, w] of Object.entries(kindWeights)) {
    r -= w;
    if (r <= 0) return kind;
  }
  return 'oil';
}

export function randomItem(position, total, rng) {
  const pos = Math.min(total, Math.max(1, Math.round(position)));
  return pickItem(WEIGHTS[pos] || WEIGHTS[4], rng);
}

export function createCrate(x, y) {
  return { x, y, active: true, angle: 0, bob: 0 };
}

export function createRocket(x, y, target) {
  return { x, y, target, alive: true, age: 0, trail: [], turned: false };
}

export function createOil(x, y, life = 12) {
  return { x, y, radius: 22, life };
}

export class ItemManager {
  constructor(rng) {
    this.rng = rng;
    this.crates = [];
    this.rockets = [];
    this.oils = [];
    this.sfx = null;
  }
  setSfx(sfx) { this.sfx = sfx; }

  // Seed crate rows across the track from track crateRows().
  seed(rows) {
    this.crates = [];
    for (const row of rows) {
      const step = row.width / Math.max(1, row.count - 1);
      for (let i = 0; i < row.count; i++) {
        const d = -row.width / 2 + i * step;
        const pos = trackPosition(row.s, d);
        this.crates.push(createCrate(pos.x, pos.y));
      }
    }
  }

  update(karts, race, dt) {
    // Crate pickups.
    for (const crate of this.crates) {
      if (!crate.active) continue;
      crate.bob += dt * 6;
      for (const kart of karts) {
        if (kart.finished || kart.item) continue;
        if (Math.hypot(kart.x - crate.x, kart.y - crate.y) < 18) {
          crate.active = false;
          const kind = randomItem(kart.place || 1, karts.length, this.rng);
          kart.item = kind;
          if (this.sfx) this.sfx.pickup();
        }
      }
    }

    // Rockets home in on the kart ahead.
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.age += dt;
      r.trail.push({ x: r.x, y: r.y });
      if (r.trail.length > 10) r.trail.shift();
      if (!r.target || r.target.finished) {
        r.alive = false;
        continue;
      }
      const tx = r.target.x - r.x, ty = r.target.y - r.y;
      const dist = Math.hypot(tx, ty);
      const ang = Math.atan2(ty, tx);
      const turn = 4.5 * dt;
      let cur = r.ang === undefined ? ang : r.ang;
      let diff = ((ang - cur + Math.PI) % (2 * Math.PI)) - Math.PI;
      cur += Math.max(-turn, Math.min(turn, diff));
      r.ang = cur;
      const spd = 7.5;
      r.x += Math.cos(cur) * spd * dt;
      r.y += Math.sin(cur) * spd * dt;
      if (dist < 16) {
        r.alive = false;
        this.hitRocket(r.target, race);
      }
      if (r.age > 3) r.alive = false;
    }
    this.rockets = this.rockets.filter((r) => r.alive);

    // Oil slicks fade.
    for (let i = this.oils.length - 1; i >= 0; i--) {
      if (--this.oils[i].life <= 0) this.oils.splice(i, 1);
    }
  }

  hitRocket(kart, race) {
    if (!vulnerable(kart)) return;
    kart.spin = 1.6;
    if (this.sfx) this.sfx.spin();
    for (let i = 0; i < 14; i++) race.spawnParticle(kart.x, kart.y, '#ffd800');
  }

  dropOil(kart) {
    this.oils.push(createOil(kart.x, kart.y));
  }

  // Apply the held item for a kart (player or AI).
  useItem(kart, karts, race) {
    const kind = kart.item;
    if (!kind) return false;
    kart.item = null;
    if (kind === 'shield') {
      kart.invincible = 10;
      if (this.sfx) this.sfx.chime(660);
      return true;
    }
    if (kind === 'star') {
      kart.invincible = 6;
      kart.boost = 4;
      if (this.sfx) this.sfx.chime(880);
      return true;
    }
    if (kind === 'magnet') {
      kart.boost = 3;
      const leader = karts.reduce((b, k) => (k.s > b.s && !k.finished ? k : b), karts[0]);
      if (leader && leader !== kart) {
        const dx = leader.x - kart.x, dy = leader.y - kart.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0) {
          kart.x += (dx / dist) * 60;
          kart.y += (dy / dist) * 60;
        }
      }
      if (this.sfx) this.sfx.beep(440);
      return true;
    }
    if (kind === 'oil') {
      this.dropOil(kart);
      if (this.sfx) this.sfx.pickup();
      return true;
    }
    if (kind === 'rocket') {
      const ahead = karts.reduce((b, k) => {
        if (k === kart || k.finished) return b;
        const ahead = k.s > kart.s;
        return ahead && (!b || k.s < b.s) ? k : b;
      }, null);
      if (ahead) {
        this.rockets.push(createRocket(kart.x, kart.y, ahead));
        if (this.sfx) this.sfx.beep(880);
      } else {
        kart.item = 'oil'; // no target: turn into oil
        this.dropOil(kart);
      }
      return true;
    }
    return false;
  }

  checkOil(kart) {
    if (!vulnerable(kart)) return;
    for (const oil of this.oils) {
      if (Math.hypot(kart.x - oil.x, kart.y - oil.y) < oil.radius + 14) {
        kart.spin = 1.5;
        if (this.sfx) this.sfx.spin();
        for (let i = 0; i < 10; i++) race.spawnParticle(kart.x, kart.y, '#222222');
      }
    }
  }

  render(ctx) {
    // Crates: glowing gift crates bobbing above the track.
    for (const crate of this.crates) {
      if (!crate.active) continue;
      const bob = Math.sin(crate.bob) * 6;
      ctx.save();
      ctx.translate(crate.x, crate.y - 12 + bob);
      ctx.rotate(crate.bob * 0.5);
      ctx.shadowColor = '#00f2ff';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#ffd800';
      ctx.fillRect(-8, -8, 16, 16);
      ctx.fillStyle = '#ff2222';
      ctx.fillRect(-2, -10, 4, 12);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-10, -2, 20, 4);
      ctx.shadowBlur = 0;
      ctx.restore();
    }
    // Rockets: homing with flame trail.
    for (const r of this.rockets) {
      ctx.save();
      for (const t of r.trail) {
        ctx.globalAlpha = 0.4;
        ctx.fillStyle = '#ff7700';
        ctx.beginPath();
        ctx.arc(t.x, t.y, 3 + r.age * 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.translate(r.x, r.y);
      ctx.rotate(r.ang === undefined ? 0 : r.ang);
      ctx.fillStyle = '#ff0044';
      ctx.fillRect(-4, -9, 8, 12);
      ctx.fillStyle = '#ffd800';
      ctx.fillRect(-2, -6, 4, 6);
      ctx.restore();
    }
    // Oil slicks: dark puddle.
    for (const oil of this.oils) {
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = '#111111';
      ctx.beginPath();
      ctx.arc(oil.x, oil.y, oil.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.7;
      ctx.strokeStyle = '#333333';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
  }
}

function vulnerable(kart) { return kart.invincible <= 0 && !kart.finished; }
