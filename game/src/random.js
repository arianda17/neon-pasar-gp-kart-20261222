// A small seeded RNG so screenshot scenes are deterministic: same seed, same frame.
export function createRandom(seed) {
  let s = seed >>> 0;
  if (s === 0) s = 0x9e3779b9;
  return {
    next() {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 0xffffffff;
    },
    range(min, max) {
      return min + this.next() * (max - min);
    },
    pick(list) {
      return list[Math.floor(this.next() * list.length)];
    },
    chance(p) {
      return this.next() < p;
    },
  };
}
