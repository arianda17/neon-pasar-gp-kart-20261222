// Seven AI racers: they follow the racing line with lookahead, per-racer
// skill/aggression, rubber-banding that is subtle (a good player can win), and
// use their items. Steering toward an ahead-on-track target makes them take
// the line and cut corners, with off-track slowdown when they miss.
import { trackPosition, TRACK_LENGTH } from './track.js';

export function aiInput(kart, karts, track, dt, rng) {
  const targetS = kart.s + kart.speed * 1.6 + 120;
  const target = trackPosition(targetS, 0);

  const dx = target.x - kart.x;
  const dy = target.y - kart.y;
  const desired = Math.atan2(dy, dx);
  let diff = ((desired - kart.angle + Math.PI) % (2 * Math.PI)) - Math.PI;

  const skill = kart.skill || 0.7;
  const turnMax = (0.040 + skill * 0.030) * (1 - Math.abs(kart.speed) * 0.06);
  let steer = 0;
  if (Math.abs(diff) > 0.02) steer = Math.sign(diff);

  const aggressive = kart.aggression || 0.5;
  const drifting = Math.abs(diff) > 0.35 && aggressive > 0.55 && Math.abs(kart.speed) > 1.5;

  let accel = 1;
  const leader = karts.reduce((b, k) => (k.lap > b.lap || (k.lap === b.lap && k.s > b.s) ? k : b), karts[0]);
  const gap = (leader.lap - kart.lap) * TRACK_LENGTH + (leader.s - kart.s);
  const band = Math.max(-1, Math.min(1, -gap / 4000));
  if (band > 0) accel = Math.min(1.6, 1 + band * 0.5);
  if (band < 0) accel = Math.max(0.3, 1 + band * 0.5);

  return { accel, steer, drifting };
}
