// Ralli v1 (#784): the co-driver. The next corners are always shown at the top, and said aloud in
// good time when the phone has a Finnish voice of its own.
'use strict';

const Kartturi = {
  next: 0, said: -1, on: true, voice: null, shown: '',
  reset() { this.next = 0; this.said = -1; this.shown = ''; this.hush(); },
  hush() { try { speechSynthesis.cancel(); } catch (e) { /* no voice on this phone */ } },
  // The phone may list its voices late, so this is asked for each time.
  finnish() {
    try { return this.voice || (this.voice = speechSynthesis.getVoices().find(v => /^fi/i.test(v.lang)) || null); } catch (e) { return null; }
  },
  speak(text, fast) {
    const voice = this.on && this.finnish(); if (!voice) return false;
    try { const u = new SpeechSynthesisUtterance(text); u.voice = voice; u.lang = voice.lang; u.rate = fast ? 1.4 : 1.2; u.volume = 0.9; speechSynthesis.speak(u); return true; } catch (e) { return false; }
  },
  // Moves on with the car: `s` metres along the road at `v` m/s.
  follow(notes, s, v) {
    while (this.next < notes.length - 1 && s > notes[this.next].to - 4) this.next++;
    while (this.next > 0 && s < notes[this.next - 1].to - 30) this.next--;   // put back on the road further behind
    const ahead = Math.max(0, v) * 3.5 + 25;
    for (let i = this.said + 1; i < notes.length && notes[i].s - s < ahead; i++) { this.said = i; if (notes[i].to > s) this.speak(notes[i].say, v > 25); }
  },
};

// A corner as an arrow that bends the more the tighter it is.
const TINT = ['#e9eef3', '#ff5a48', '#ff8a3c', '#ffc23c', '#d8e04a', '#7fdc6a', '#6fd3b0'];
function noteIcon(n) {
  const c = TINT[n.grade], open = `<svg viewBox="-20 -20 40 40" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">`;
  if (n.tail === 'maali') return `<svg viewBox="-20 -20 40 40"><path d="M-13 17V-15H13V3H-13" fill="none" stroke="#fff" stroke-width="3"/><path d="M-13-15h9v9h-9zM5-15h8v9h-8zM-4-6h9v9h-9z" fill="#fff"/></svg>`;
  if (!n.dir) return open + '<path d="M-16 10Q0-22 16 10M0-4V-17M-5-13L0-18L5-13"/></svg>';
  const turn = [0, 165, 112, 88, 62, 40, 22][n.grade] * RAD, r = 11, pts = [[0, 17], [0, 7]];
  for (let i = 1; i <= 8; i++) { const a = turn * i / 8; pts.push([r * (1 - Math.cos(a)), 7 - r * Math.sin(a) - i * (n.grade > 3 ? 1.4 : 0.4)]); }
  const [x, y] = pts[pts.length - 1], end = [x + Math.sin(turn) * 5, y - Math.cos(turn) * 5], tip = s => [end[0] - Math.sin(turn + s) * 8, end[1] + Math.cos(turn + s) * 8];
  const line = [...pts, end], shift = r * (1 - Math.cos(turn)) / 2 + 1, path = p => p.map(q => q.map(v => v.toFixed(1)).join(' ')).join('L');
  return open + `<g transform="scale(${n.dir} 1) translate(${-shift} 0)"><path d="M${path(line)}M${path([tip(0.7), end, tip(-0.7)])}"/></g></svg>`;
}
