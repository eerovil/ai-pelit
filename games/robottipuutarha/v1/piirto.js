// Draws a garden seen from above. The robot turns towards where it goes, so its eyes show the
// direction. Nothing here moves by itself: peli.js asks for a picture when something changes.
const Piirto = (() => {
  'use strict';
  const canvas = document.getElementById('puutarha'), ctx = canvas.getContext('2d');
  let mitat = { x: 0, y: 0, s: 1, w: 1, h: 1 };
  const ympyra = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
  const laatikko = (x, y, w, h, r, c) => {
    ctx.fillStyle = c; ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.fill();
  };
  const lehti = (x, y, rx, ry, a, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, a, 0, 7); ctx.fill(); };

  function porkkana(x, y, s) {
    [[-0.12, -0.3], [0, 0], [0.12, 0.3]].forEach(([dx, a]) => lehti(x + dx * s, y - 0.24 * s, 0.05 * s, 0.14 * s, a, '#2f8f3a'));
    ctx.fillStyle = '#f58220'; ctx.beginPath();
    ctx.moveTo(x - 0.17 * s, y - 0.12 * s); ctx.quadraticCurveTo(x, y - 0.24 * s, x + 0.17 * s, y - 0.12 * s);
    ctx.quadraticCurveTo(x + 0.1 * s, y + 0.2 * s, x, y + 0.36 * s); ctx.quadraticCurveTo(x - 0.1 * s, y + 0.2 * s, x - 0.17 * s, y - 0.12 * s); ctx.fill();
    ctx.strokeStyle = '#c8600f'; ctx.lineWidth = Math.max(1, 0.03 * s); ctx.beginPath();
    ctx.moveTo(x - 0.1 * s, y); ctx.lineTo(x + 0.01 * s, y + 0.01 * s); ctx.moveTo(x + 0.08 * s, y + 0.12 * s); ctx.lineTo(x, y + 0.12 * s); ctx.stroke();
  }
  // How many are in the pile, drawn over the robot too: it stands on the pile it picks from.
  function maara(x, y, s, n) {
    ympyra(x + 0.3 * s, y - 0.3 * s, 0.18 * s, '#fff');
    teksti(n, x + 0.3 * s, y - 0.29 * s, 0.29 * s, '#a34a08');
  }
  function teksti(t, x, y, koko, c) {
    ctx.fillStyle = c; ctx.font = '800 ' + koko + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(t, x, y);
  }
  function kasvi(x, y, s, kuiva) {
    laatikko(x - 0.2 * s, y + 0.08 * s, 0.4 * s, 0.26 * s, 0.06 * s, '#b5563a');
    ctx.strokeStyle = kuiva ? '#a08040' : '#2f8f3a'; ctx.lineWidth = 0.06 * s; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y + 0.08 * s);
    if (kuiva) ctx.quadraticCurveTo(x, y - 0.24 * s, x + 0.2 * s, y - 0.1 * s); else ctx.lineTo(x, y - 0.16 * s);
    ctx.stroke();
    if (kuiva) {
      lehti(x + 0.22 * s, y - 0.02 * s, 0.06 * s, 0.12 * s, 0.2, '#b3924a');
      lehti(x - 0.12 * s, y + 0.02 * s, 0.05 * s, 0.11 * s, 0.6, '#b3924a');
      // A drop with a line through its place: this one is thirsty.
      ctx.fillStyle = '#3d9be0'; ctx.beginPath(); ctx.moveTo(x - 0.24 * s, y - 0.4 * s); ctx.quadraticCurveTo(x - 0.1 * s, y - 0.2 * s, x - 0.24 * s, y - 0.16 * s);
      ctx.quadraticCurveTo(x - 0.38 * s, y - 0.2 * s, x - 0.24 * s, y - 0.4 * s); ctx.fill();
    } else {
      lehti(x - 0.12 * s, y - 0.02 * s, 0.05 * s, 0.12 * s, -0.9, '#3aa648'); lehti(x + 0.12 * s, y - 0.02 * s, 0.05 * s, 0.12 * s, 0.9, '#3aa648');
      for (let i = 0; i < 5; i++) ympyra(x + Math.cos(i * 1.257) * 0.1 * s, y - 0.24 * s + Math.sin(i * 1.257) * 0.1 * s, 0.075 * s, '#ff7fb2');
      ympyra(x, y - 0.24 * s, 0.07 * s, '#ffe066');
    }
  }
  function lippu(x, y, s) {
    lehti(x, y + 0.32 * s, 0.22 * s, 0.07 * s, 0, 'rgba(60,40,20,.25)');
    ctx.fillStyle = '#6b4a2a'; ctx.fillRect(x - 0.14 * s, y - 0.38 * s, 0.06 * s, 0.7 * s);
    ctx.fillStyle = '#e23b4e'; ctx.beginPath(); ctx.moveTo(x - 0.08 * s, y - 0.38 * s); ctx.lineTo(x + 0.3 * s, y - 0.22 * s); ctx.lineTo(x - 0.08 * s, y - 0.05 * s); ctx.fill();
  }
  function pensas(x, y, s, i) {
    ympyra(x, y + 0.06 * s, 0.4 * s, '#2c7a3a');
    [[-0.18, -0.1], [0.18, -0.08], [0, 0.14], [0.02, -0.2]].forEach(([dx, dy]) => ympyra(x + dx * s, y + dy * s, 0.23 * s, '#3b9449'));
    if (i % 3 === 0) [[-0.16, -0.12], [0.16, 0.06], [0, 0.2]].forEach(([dx, dy]) => ympyra(x + dx * s, y + dy * s, 0.05 * s, '#e8465a'));
  }
  function robotti(x, y, s, kulma, x0, rikki) {
    ctx.save(); ctx.translate(x, y);
    lehti(0.02 * s, 0.05 * s, 0.38 * s, 0.38 * s, 0, 'rgba(40,30,20,.22)');
    ctx.rotate(kulma);
    laatikko(-0.37 * s, -0.26 * s, 0.14 * s, 0.52 * s, 0.05 * s, '#39424e'); laatikko(0.23 * s, -0.26 * s, 0.14 * s, 0.52 * s, 0.05 * s, '#39424e');
    laatikko(-0.27 * s, -0.32 * s, 0.54 * s, 0.62 * s, 0.14 * s, rikki ? '#e0705f' : '#3f8fd6');
    laatikko(-0.2 * s, -0.02 * s, 0.4 * s, 0.26 * s, 0.07 * s, '#dff0ff');
    ympyra(-0.12 * s, -0.19 * s, 0.1 * s, '#fff'); ympyra(0.12 * s, -0.19 * s, 0.1 * s, '#fff');
    ympyra(-0.12 * s, -0.23 * s, 0.05 * s, '#1c2733'); ympyra(0.12 * s, -0.23 * s, 0.05 * s, '#1c2733');
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(-0.09 * s, -0.33 * s); ctx.lineTo(0, -0.46 * s); ctx.lineTo(0.09 * s, -0.33 * s); ctx.fill();
    ctx.restore();
    if (x0 !== null) {
      const a = kulma;
      teksti(x0, x - Math.sin(a) * 0.11 * s, y + Math.cos(a) * 0.11 * s, 0.24 * s, '#1c4d7a');
    }
  }

  // `t` is what to show: { g (the garden, its cells as they are now), r, k, kulma, x, rikki, valittu, merkki }
  function piirra(t) {
    const box = canvas.getBoundingClientRect(), dpr = Math.min(3, window.devicePixelRatio || 1);
    if (!box.width || !box.height) return;
    const W = Math.round(box.width * dpr), H = Math.round(box.height * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, box.width, box.height);
    const g = t.g, s = Math.min((box.width - 16) / g.w, (box.height - 16) / g.h, 72);
    const x0 = (box.width - s * g.w) / 2, y0 = (box.height - s * g.h) / 2;
    mitat = { x: x0, y: y0, s, w: g.w, h: g.h };
    laatikko(x0 - 6, y0 - 6, s * g.w + 12, s * g.h + 12, 8, '#8a5a33');
    laatikko(x0 - 2, y0 - 2, s * g.w + 4, s * g.h + 4, 4, '#6fb85a');
    g.s.forEach((c, i) => {
      const x = x0 + (i % g.w) * s, y = y0 + Math.floor(i / g.w) * s, mx = x + s / 2, my = y + s / 2;
      if (c.este) { pensas(mx, my, s, i); return; }
      laatikko(x + 1, y + 1, s - 2, s - 2, 0.12 * s, '#e3c491');
      laatikko(x + 2, y + 2, s - 4, s - 4, 0.1 * s, '#edd3a5');
      if (c.lippu) lippu(mx, my, s);
      if (c.p) porkkana(mx, my, s);
      if (c.kuiva !== undefined) kasvi(mx, my, s, c.kuiva);
    });
    [[t.valittu, '#3f8fd6'], [t.merkki, '#e23b4e']].forEach(([v, c]) => {
      if (!v) return;
      ctx.strokeStyle = c; ctx.lineWidth = 4; ctx.strokeRect(x0 + v.k * s + 3, y0 + v.r * s + 3, s - 6, s - 6);
    });
    robotti(x0 + (t.k + 0.5) * s, y0 + (t.r + 0.5) * s, s, t.kulma, t.x, t.rikki);
    g.s.forEach((c, i) => { if (c.p > 1) maara(x0 + (i % g.w + 0.5) * s, y0 + (Math.floor(i / g.w) + 0.5) * s, s, c.p); });
  }
  function ruutu(cx, cy) {
    const box = canvas.getBoundingClientRect(), k = Math.floor((cx - box.left - mitat.x) / mitat.s), r = Math.floor((cy - box.top - mitat.y) / mitat.s);
    return k >= 0 && r >= 0 && k < mitat.w && r < mitat.h ? { r, k } : null;
  }
  function kohta(r, k) {
    const box = canvas.getBoundingClientRect();
    return [box.left + mitat.x + (k + 0.5) * mitat.s, box.top + mitat.y + (r + 0.5) * mitat.s];
  }
  return { piirra, ruutu, kohta, canvas };
})();
