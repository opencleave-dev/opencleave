// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
// Ambient sound, generated live with the Web Audio API (no recordings): a soft pad whose chord follows the time of day,
// wind that rises with the real wind speed, rain when it rains, crickets on warm nights and the odd bird after dawn.
// Off by default; browsers only allow sound after the visitor clicks something.

export function createSound() {
  let ctx = null, master = null, parts = null, on = false, birdTimer = 0, cricketTimer = 0;
  let state = { sunAlt: -20, wind: 8, rain: 0, temp: 20 };

  function noiseBuffer(c, seconds = 3, brown = false) {
    const b = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    return b;
  }
  function impulse(c, seconds = 3.5) {
    const b = c.createBuffer(2, c.sampleRate * seconds, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); }
    return b;
  }
  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
    const verb = ctx.createConvolver(); verb.buffer = impulse(ctx);
    const wet = ctx.createGain(); wet.gain.value = 0.35;
    verb.connect(wet).connect(master);

    // pad: three voices, each a pair of slightly detuned oscillators
    const padBus = ctx.createGain(); padBus.gain.value = 0.05;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    padBus.connect(lp); lp.connect(master); lp.connect(verb);
    const voices = [0, 1, 2].map(() => {
      const g = ctx.createGain(); g.gain.value = 0.33; g.connect(padBus);
      const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
      o1.type = 'sine'; o2.type = 'triangle'; o2.detune.value = 7;
      o1.connect(g); o2.connect(g); o1.start(); o2.start();
      return { o1, o2 };
    });
    const lfo = ctx.createOscillator(), lfoG = ctx.createGain();
    lfo.frequency.value = 0.05; lfoG.gain.value = 250; lfo.connect(lfoG).connect(lp.frequency); lfo.start();

    // wind: brown noise through a wandering band-pass
    const wsrc = ctx.createBufferSource(); wsrc.buffer = noiseBuffer(ctx, 4, true); wsrc.loop = true;
    const wbp = ctx.createBiquadFilter(); wbp.type = 'bandpass'; wbp.frequency.value = 400; wbp.Q.value = 0.7;
    const wg = ctx.createGain(); wg.gain.value = 0;
    wsrc.connect(wbp).connect(wg).connect(master); wsrc.start();
    const wl = ctx.createOscillator(), wlg = ctx.createGain(); wl.frequency.value = 0.09; wlg.gain.value = 220; wl.connect(wlg).connect(wbp.frequency); wl.start();

    // rain: white noise, high-passed
    const rsrc = ctx.createBufferSource(); rsrc.buffer = noiseBuffer(ctx, 3); rsrc.loop = true;
    const rhp = ctx.createBiquadFilter(); rhp.type = 'highpass'; rhp.frequency.value = 1400;
    const rg = ctx.createGain(); rg.gain.value = 0;
    rsrc.connect(rhp).connect(rg).connect(master); rsrc.start();
    parts = { voices, wg, rg, verb };
  }
  // night: A minor add9; dawn/dusk: F major 7; day: C major add9 (Hz, low and soft)
  const CHORDS = { night: [110, 164.81, 246.94], twilight: [87.31, 130.81, 164.81], day: [130.81, 196.0, 293.66] };
  function apply() {
    if (!ctx || !parts) return;
    const t = ctx.currentTime, s = state;
    const chord = s.sunAlt > 6 ? CHORDS.day : s.sunAlt > -8 ? CHORDS.twilight : CHORDS.night;
    parts.voices.forEach((v, i) => { v.o1.frequency.setTargetAtTime(chord[i], t, 4); v.o2.frequency.setTargetAtTime(chord[i] * 2, t, 4); });
    parts.wg.gain.setTargetAtTime(Math.min(0.22, 0.02 + s.wind / 180), t, 2);
    parts.rg.gain.setTargetAtTime(Math.min(0.12, s.rain * 0.12), t, 2);
  }
  function chirp(freq, dur, gain, dest) {
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * (0.8 + Math.random() * 0.6), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  function critters() {
    if (!on) return;
    const s = state;
    // crickets: warm, dark, dry
    if (s.sunAlt < -6 && s.temp > 14 && s.rain < 0.2) for (let i = 0; i < 3; i++) setTimeout(() => on && chirp(4400 + Math.random() * 300, 0.05, 0.012, master), i * 70);
    cricketTimer = setTimeout(critters, 700 + Math.random() * 900);
  }
  function birds() {
    if (!on) return;
    const s = state;
    if (s.sunAlt > -4 && s.sunAlt < 25 && s.rain < 0.3) { const n = 2 + Math.floor(Math.random() * 4), base = 2200 + Math.random() * 1800; for (let i = 0; i < n; i++) setTimeout(() => on && chirp(base * (1 + i * 0.06), 0.09, 0.02, parts.verb), i * 120); }
    birdTimer = setTimeout(birds, 5000 + Math.random() * 12000);
  }
  return {
    async toggle(force) {
      const want = force ?? !on;
      if (want && !ctx) build();
      on = want;
      if (on) { await ctx.resume(); apply(); master.gain.setTargetAtTime(0.9, ctx.currentTime, 1.5); critters(); birds(); }
      else if (ctx) { master.gain.setTargetAtTime(0, ctx.currentTime, 0.4); clearTimeout(birdTimer); clearTimeout(cricketTimer); }
      return on;
    },
    set(next) { state = { ...state, ...next }; apply(); },
    get on() { return on; },
  };
}
