// Procedural WebAudio: engine hum, drift screech, item chime, crowd cheer,
// countdown beeps. No external samples. Mute toggles the master gain.
export function createAudio() {
  const ctx = (window.AudioContext || window.webkitAudioContext)
    ? new (window.AudioContext || window.webkitAudioContext)()
    : null;
  const master = ctx ? ctx.createGain() : null;
  if (master) {
    master.gain.value = 0.35;
    master.connect(ctx.destination);
  }
  let muted = false;

  function tone(freq, dur, type = 'sine', gain = 0.25, start = 0) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.value = gain;
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
    o.connect(g);
    g.connect(master);
    o.start(ctx.currentTime + start);
    o.stop(ctx.currentTime + start + dur);
  }

  function noise(dur, gain = 0.1, start = 0) {
    if (!ctx || muted) return;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    src.buffer = buf;
    g.gain.value = gain;
    src.connect(g);
    g.connect(master);
    src.start(ctx.currentTime + start);
  }

  const engineNodes = [];
  function engineStart() {
    if (!ctx || muted) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.value = 55;
    g.gain.value = 0.08;
    o.connect(g);
    g.connect(master);
    o.start();
    engineNodes.push({ o, g });
  }
  function engineUpdate(speedRatio) {
    if (!ctx || muted || engineNodes.length === 0) return;
    const n = engineNodes[engineNodes.length - 1];
    n.o.frequency.value = 55 + speedRatio * 110;
    n.g.gain.value = 0.06 + speedRatio * 0.06;
  }

  return {
    get ctx() { return ctx; },
    get muted() { return muted; },
    setMuted(v) {
      muted = v;
      if (master) master.gain.value = v ? 0 : 0.35;
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.35;
      return muted;
    },
    beep(freq = 440, dur = 0.12) { tone(freq, dur, 'square', 0.2); },
    countdown() { tone(660, 0.15, 'square', 0.25); },
    go() { tone(880, 0.3, 'square', 0.3); },
    chime(freq = 784) { tone(freq, 0.18, 'triangle', 0.25); tone(freq * 1.25, 0.18, 'triangle', 0.2, 0.05); },
    screech() { noise(0.25, 0.18); tone(220, 0.2, 'sawtooth', 0.15); },
    cheer() { for (let i = 0; i < 5; i++) tone(520 + i * 80, 0.15, 'triangle', 0.15, i * 0.08); },
    pickup() { tone(660, 0.1, 'triangle', 0.2); tone(880, 0.12, 'triangle', 0.2, 0.08); },
    engineStart,
    engineUpdate,
    spin() { tone(180, 0.3, 'sawtooth', 0.2); noise(0.3, 0.15); },
  };
}
