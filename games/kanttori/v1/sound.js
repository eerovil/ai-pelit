'use strict';
// Kanttori: the organ and the voices, made with Web Audio. Everything is soft (#337). Nothing sounds before the first tap.
const Sound = (() => {
  let A = null, out = null, organ = null, voices = null, solo = null, level = 0.5;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const wave = parts => { const n = 17, re = new Float32Array(n), im = new Float32Array(n); for (const k in parts) im[k] = parts[k]; return A.createPeriodicWave(re, im); };
  const gain = (v, to) => { const g = A.createGain(); g.gain.value = v; g.connect(to); return g; };
  const osc = (type, to) => { const o = A.createOscillator(); if (typeof type === 'string') o.type = type; else o.setPeriodicWave(type); o.connect(to); o.start(); return o; };

  // A stone room: noise that dies away in two seconds.
  function room(to) {
    const n = Math.floor(A.sampleRate * 1.9), b = A.createBuffer(2, n, A.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let low = 0; for (let i = 0; i < n; i++) { low += (Math.random() * 2 - 1 - low) * 0.35; d[i] = low * Math.pow(1 - i / n, 2.6); } }
    const v = A.createConvolver(); v.buffer = b; const g = gain(0.5, to); v.connect(g); return v;
  }
  // An "aa": a buzz through the three ringing places of a mouth.
  function mouth(to) { const inn = A.createGain(); for (const [f, q, v] of [[640, 7, 1], [1080, 9, 0.55], [2500, 9, 0.16]]) { const b = A.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; b.connect(gain(v, to)); inn.connect(b); } return inn; }

  function start() {
    if (A) { if (A.state !== 'running') A.resume().catch(() => {}); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    try { A = new C(); } catch (e) { return; }
    out = gain(0.5, A.destination); const wet = room(out), bus = v => { const g = gain(v, out); g.connect(wet); return g; };
    const soft = wave({ 1: 1, 2: 0.35, 3: 0.06, 4: 0.12 }), bright = wave({ 1: 0.5, 2: 0.7, 3: 0.25, 4: 0.6, 6: 0.3, 8: 0.35, 12: 0.12, 16: 0.1 });
    const flutes = bus(0.05), mixture = bus(0), pedal = bus(0.06);
    organ = { flutes, mixture, pedal, pipes: [0, 1, 2, 3].map(i => { const a = gain(0, flutes), b = gain(0, mixture), p = { now: 0, gates: [a, b], osc: [osc(soft, a), osc(bright, b)] }; p.osc[1].detune.value = 3; if (i === 3) { const c = gain(0, pedal); p.gates.push(c); p.osc.push(osc('sine', c)); } return p; }) };
    const crowd = bus(0);
    voices = { crowd, parts: [0, 1, 2, 3].map(i => { const g = gain(0, crowd), m = mouth(g); return { now: 0, gate: g, osc: [-9, 7, 15].map(d => { const o = osc('sawtooth', m); o.detune.value = d + i; return o; }) }; }) };
    const choir = bus(0.17);
    solo = Array.from({ length: 8 }, (_, i) => { const own = gain(1, choir), g = gain(0, own), o = osc('sawtooth', mouth(g)); o.detune.value = i % 2 ? 5 : -5; return { now: 0, own, gate: g, osc: [o], base: i % 2 ? 5 : -5 }; });
    volume(level);
  }
  const at = () => A.currentTime;
  // A pipe or a voice takes its note: a short dip between two notes, so a repeated one is heard again.
  function note(v, m, slow, gates, freq) {
    if (m < 0) return; const t = at(), up = slow ? 0.09 : 0.018, f = hz(m);
    for (const g of gates) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(m ? 0.25 : 0, t, slow ? 0.03 : 0.008); if (m) g.gain.setTargetAtTime(1, t + (slow ? 0.05 : 0.025), up); }
    if (m) v.osc.forEach((o, i) => o.frequency.setTargetAtTime(freq ? freq(f, i) : f, t, slow ? 0.022 : 0.004)); v.now = m;
  }
  function volume(v) {
    level = v; if (!organ) return; const t = at();
    organ.flutes.gain.setTargetAtTime(0.013 + 0.024 * v, t, 0.05); organ.mixture.gain.setTargetAtTime(0.022 * Math.max(0, v - 0.3), t, 0.05); organ.pedal.gain.setTargetAtTime(0.012 + 0.045 * v, t, 0.05);
  }
  const up = m => (m > 0 ? m + Sound.key : m < 0 ? m : 0);
  return {
    key: 0, start, volume,
    get on() { return !!A && A.state === 'running'; },
    sleep() { if (A && A.state === 'running') A.suspend().catch(() => {}); },
    // notes: soprano, alto, tenor, bass. Minus: goes on. Nought: silent.
    organ(notes) { if (organ) organ.pipes.forEach((p, i) => note(p, up(notes[i]), false, p.gates, (f, k) => (k === 2 ? f / 2 : f))); },
    organOff() { if (organ) organ.pipes.forEach(p => note(p, 0, false, p.gates)); },
    // share: how many of the people sing.
    sing(notes, share) { if (!voices) return; voices.crowd.gain.setTargetAtTime(0.13 * Math.pow(share, 0.8), at(), 0.08); voices.parts.forEach((p, i) => note(p, up(notes[i]), true, [p.gate])); },
    share(share) { if (voices) voices.crowd.gain.setTargetAtTime(0.13 * Math.pow(share, 0.8), at(), 0.12); },
    singOff() { if (voices) voices.parts.forEach(p => note(p, 0, true, [p.gate])); },
    choir(notes, singers) { if (solo) singers.forEach((s, i) => note(solo[i], up(notes[s.part]), true, [solo[i].gate])); },
    choirOff() { if (solo) solo.forEach(p => note(p, 0, true, [p.gate])); },
    // Each singer's own pitch, and the one held is heard over the others.
    tuneChoir(singers, held) { if (!solo) return; const t = at(); singers.forEach((s, i) => { solo[i].osc[0].detune.setTargetAtTime(solo[i].base + s.off, t, 0.03); solo[i].own.gain.setTargetAtTime(held === null ? (s.off ? 1.25 : 1) : held === i ? 1.9 : 0.3, t, 0.05); }); },
    off() { this.organOff(); this.singOff(); this.choirOff(); },
  };
})();
