// Kart-to-kart bump physics: circle collision with a bounce and a little spin,
// plus screen-edge containment so nothing leaves the world.
const RADIUS = 13;

export function resolveKartCollisions(karts, audio) {
  for (let i = 0; i < karts.length; i++) {
    const a = karts[i];
    if (a.finished && a.speed < 0.5) continue;
    for (let j = i + 1; j < karts.length; j++) {
      const b = karts[j];
      if (b.finished && b.speed < 0.5) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = RADIUS * 2;
      if (dist < min && dist > 0) {
        const nx = dx / dist, ny = dy / dist;
        const overlap = (min - dist) * 0.5;
        if (!a.finished) { a.x -= nx * overlap; a.y -= ny * overlap; }
        if (!b.finished) { b.x += nx * overlap; b.y += ny * overlap; }
        // Bounce along the normal, scaled by speed. Impulses are capped so
        // overlapping karts can't feed speed back into each other.
        const rvx = b.speed * Math.cos(b.angle) - a.speed * Math.cos(a.angle);
        const rvy = b.speed * Math.sin(b.angle) - a.speed * Math.sin(a.angle);
        const velNorm = rvx * nx + rvy * ny;
        if (velNorm < 0) {
          const impulse = Math.min(-velNorm * 0.55, 8);
          if (!a.finished) { a.speed += impulse * 0.6; a.spin = Math.max(a.spin, 0.5); }
          if (!b.finished) { b.speed -= impulse * 0.6; b.spin = Math.max(b.spin, 0.5); }
          if (audio && impulse > 1.5) audio.spin();
        }
        // Tangential rub spins them.
        // (removed: unconditional rub kept karts permanently spinning while
        // overlapping; spin now only comes from real impacts above)
        // a.spin = Math.max(a.spin, 0.3);
        // b.spin = Math.max(b.spin, 0.3);
      }
    }
  }
  // Keep speeds sane after impulses.
  for (const k of karts) {
    k.speed = Math.max(-2.5, Math.min(9.5, k.speed));
  }
}

// Keep karts inside the world bounds.
export function containWorld(karts, w, h) {
  const pad = 40;
  for (const k of karts) {
    if (k.x < pad) { k.x = pad; k.angle = Math.PI - k.angle; k.speed *= 0.5; }
    if (k.x > w - pad) { k.x = w - pad; k.angle = Math.PI - k.angle; k.speed *= 0.5; }
    if (k.y < pad) { k.y = pad; k.angle = -k.angle; k.speed *= 0.5; }
    if (k.y > h - pad) { k.y = h - pad; k.angle = -k.angle; k.speed *= 0.5; }
  }
}
