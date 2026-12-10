'use strict';
// Raksa v1 (#691): the bigger buildings' jobs (jobs2.js) in 3D: what is in the hand and what it
// has done so far. buildProps2 makes them once, drawJob2 moves them each frame.
function instanced(P, geo, m, n, shadow = true) {
  const q = new T3.InstancedMesh(geo, m, n); q.castShadow = shadow; q.receiveShadow = true; q.frustumCulled = false; P.add(q); return q;
}
const MX = () => W3.mx || (W3.mx = new T3.Matrix4());
// A surface from a grid of heights, coloured point by point.
function heightMesh(P, w, d, nx, nz) {
  const geo = new T3.PlaneGeometry(w, d, nx - 1, nz - 1); geo.rotateX(-Math.PI / 2); geo.setAttribute('color', new T3.BufferAttribute(new Float32Array(nx * nz * 3), 3));
  return add(P, geo, mat('heights', '#ffffff', { vertexColors: true, side: T3.DoubleSide }), 0, 0, 0, false);
}
function buildProps2(b, job) {
  const P = W3.props, def = BUILDINGS[b.id], hw = def.w / 2, hd = def.d / 2, top = wallTop(def);
  if (job.kind === 'antura') {
    const f = job.foot, z = hd - 0.125, y0 = -f.deep, w = f.wide, form = mat('form', '#e0bd85'), n = job.N, pos = new Float32Array(n * 4 * 3), idx = [];
    box(P, job.span + 0.1, FOOT + 0.1, 0.03, form, 0, y0 + FOOT / 2 + 0.05, z - w / 2 - 0.02); for (const s of [-1, 1]) box(P, 0.03, FOOT + 0.1, w, form, s * (job.span / 2 + 0.03), y0 + FOOT / 2 + 0.05, z);
    const clear1 = box(P, job.span + 0.1, FOOT + 0.1, 0.02, mat('formC', '#e0bd85', { transparent: true, opacity: 0.22, depthWrite: false }), 0, y0 + FOOT / 2 + 0.05, z + w / 2 + 0.02); clear1.castShadow = false; clear1.renderOrder = 3;
    box(P, job.span, 0.014, 0.01, mat('line', '#e5322d'), 0, y0 + FOOT, z + w / 2 + 0.034); box(P, job.span, 0.014, 0.01, mat('line', '#e5322d'), 0, y0 + FOOT, z - w / 2);
    // The wet concrete: a top and a front along the form.
    for (let i = 0; i < n - 1; i++) { const a = i * 4; idx.push(a + 2, a + 3, a + 7, a + 2, a + 7, a + 6, a, a + 4, a + 5, a, a + 5, a + 1); }
    const geo = new T3.BufferGeometry(); geo.setAttribute('position', new T3.BufferAttribute(pos, 3)); geo.setIndex(idx);
    const wet = add(P, geo, mat('wet', '#a9a9a4', { side: T3.DoubleSide }), 0, 0, 0, false); wet.frustumCulled = false;
    const hose = new T3.Group(); add(hose, new T3.CylinderGeometry(0.06, 0.06, 0.6, 14), mat('hose', '#3a3f45'), 0, 0.3, 0); P.add(hose);
    const flow = add(P, new T3.CylinderGeometry(0.035, 0.05, 1, 10), CONCRETE(), 0, 0, 0, false), bar = new T3.Group(); box(bar, 0.05, 0.12, w + 0.12, WOOD(), 0, 0.06, 0); P.add(bar);
    W3.prop = { wet, hose, flow, bar };
  } else if (job.kind === 'routa') {
    const g = mat('grid', '#f7fbff', { transparent: true, opacity: 0.75 }), h = job.rows * CELL; box(P, COLS * CELL, 0.01, h, mat('slot', '#7f8d96'), 0, 0.012, job.z0 + h / 2).castShadow = false;
    for (let i = 0; i <= COLS; i++) box(P, 0.014, 0.012, h, g, job.x0 + i * CELL, 0.016, job.z0 + h / 2).castShadow = false; for (let j = 0; j <= job.rows; j++) box(P, COLS * CELL, 0.012, 0.014, g, 0, 0.016, job.z0 + j * CELL).castShadow = false;
    W3.prop = { boards: job.pieces.map((p, i) => add(P, new T3.BoxGeometry(1, job.thick, 1), mat('board' + i % 3, ['#8fc8e8', '#a9d8f0', '#7bb9dd'][i % 3]), 0, 0, 0)) };
  } else if (job.kind === 'kerrokset') {
    const lv = floorLevels(b), W = job.W, D = job.D, cw = W / job.nx, cd = D / job.nz, net = i => def.own === TALO && i === 1;
    const piles = job.piles.map(p => {
      const g = new T3.Group(), m = LAYERMAT(def, p.i), s = Math.min(0.6 * job.big, (def.w + 0.6) / 4 * 0.42), h = FLOOR / 5;
      for (let k = 0; k < 5; k++) { if (net(p.i)) { for (let q = -3; q <= 3; q++) { box(g, 0.02, 0.02, s * 2, m, q * s / 3.2, (k + 0.5) * h, 0); box(g, s * 2, 0.02, 0.02, m, 0, (k + 0.5) * h + 0.02, q * s / 3.2); } } else box(g, s * 2 - (k % 2) * 0.05, h * 0.86, s * 2 - (k % 2) * 0.04, m, 0, (k + 0.5) * h, 0); }
      label(g, p.l.short, 0, FLOOR + 0.2, s * 0.5, 0.2 * job.big); P.add(g); return g;
    });
    const cells = lv.map(([y0, y1], i) => { const list = net(i) ? [new T3.BoxGeometry(0.02, 0.02, cd), new T3.BoxGeometry(cw, 0.02, 0.02)] : [new T3.BoxGeometry(cw, y1 - y0, cd)]; return list.map(q => { const m = instanced(P, q, LAYERMAT(def, i), job.nx * job.nz, false); m.count = 0; return m; }); });
    W3.prop = { piles, cells, lv, cw, cd, seen: -1 };
  } else if (job.kind === 'villa') {
    const bays = job.bays.map(() => { const m = add(P, new T3.BoxGeometry(1, 1, job.thick), WOOL()); m.visible = false; return m; }), roll = add(P, new T3.CylinderGeometry(0.11, 0.11, 1, 18), mat('roll', '#d8b240')); roll.rotation.z = Math.PI / 2;
    const puffs = Array.from({ length: 5 }, () => { const m = add(P, new T3.SphereGeometry(0.13, 18, 12), mat('puff', '#f7dc7c')); m.visible = false; return m; });
    const aim = box(P, 1, 0.1, 0.01, mat('aimOn', '#5dff7a', { transparent: true, opacity: 0.8, side: T3.DoubleSide }), 0, FLOOR - 0.05, -hd + job.thick + 0.02); aim.castShadow = false;
    W3.prop = { bays, roll, puffs, aim, dents: 0 };
  } else if (job.kind === 'teippi') {
    const z = job.pick.z, out = job.out ? -1 : 1, red = mat('mark', '#e5322d'), [ox, oy, q] = job.box;
    for (const s of job.seams) for (let i = 1; i < s.length; i++) { const [a, c] = [s[i - 1], s[i]]; beam(P, [...a, z], [...c, z], 0.018, 0.004, red).castShadow = false; }
    box(P, q * 2 - 0.1, q * 2 - 0.1, 0.05, mat('socket', '#dfe3e6'), ox, oy, z + out * 0.02);
    const roll = new T3.Group(); add(roll, new T3.TorusGeometry(0.07, 0.03, 10, 20), mat('tape', '#f6f2e4'), 0, 0, 0); P.add(roll);
    const dots = instanced(P, new T3.BoxGeometry(0.075, 0.075, 0.004), mat('tape', '#f6f2e4'), job.points.length, false); dots.count = 0;
    W3.prop = { z, out, roll, tapes: new T3.Group(), dots, n: 0 }; P.add(W3.prop.tapes);
  } else if (job.kind === 'puhallus') {
    const mesh = heightMesh(P, job.w, job.d, job.nx, job.nz), hose = new T3.Group(); const tip = add(hose, new T3.CylinderGeometry(0.1, 0.12, 0.9, 14), mat('hose', '#3a3f45'), 0.2, 0.8, 0.25); tip.rotation.set(0.5, 0, -0.4); P.add(hose);
    const fluff = Array.from({ length: 18 }, () => add(P, new T3.SphereGeometry(0.07, 6, 5), WOOL(), 0, 0, 0, false));
    W3.prop = { mesh, hose, fluff, t: 0 };
  } else if (job.kind === 'laudat') {
    const o = cladOut(b), m = CLAD(b), L = job.x1 - job.x0, o1 = hd + o + 0.011, gap = b.stages.ulkovuori.pick.rako;
    for (const x of job.marksAt) box(P, 0.05, def.h + 0.1, o - 0.022, gap ? WOOD() : mat('stripe', '#d8d2b8'), x, FLOOR - 0.1 + (def.h + 0.1) / 2, hd + 0.022 + (o - 0.022) / 2);
    const boards = Array.from({ length: job.n }, () => { const q = new T3.Group(); box(q, L, BOARD - 0.012, 0.022, m, L / 2, 0, 0); P.add(q); return q; });
    const nails = instanced(P, new T3.CylinderGeometry(0.016, 0.016, 0.012, 10).rotateX(Math.PI / 2), STEEL(), job.n * 4, false); nails.count = 0;
    const marks = job.marksAt.map(x => { const r = add(P, new T3.TorusGeometry(0.06, 0.012, 8, 20), mat('aimOn', '#5dff7a', { transparent: true, opacity: 0.8, side: T3.DoubleSide }), x, 0, o1 + 0.03, false); return r; });
    W3.prop = { boards, nails, marks, o1 };
  }
}
function drawJob2(b, job, p, def, top) {
  const hd = def.d / 2, M = MX();
  if (job.kind === 'antura') {
    const a = p.wet.geometry.attributes.position, z = hd - 0.125, w = job.foot.wide / 2, y0 = -job.foot.deep, pour = job.phase === 'valu'; setCut(z - w - 0.06);
    for (let i = 0; i < job.N; i++) { const x = -job.span / 2 + job.span * i / (job.N - 1), y = y0 + Math.max(0.002, job.h[i] * FOOT); a.setXYZ(i * 4, x, y0, z + w); a.setXYZ(i * 4 + 1, x, y, z + w); a.setXYZ(i * 4 + 2, x, y, z + w); a.setXYZ(i * 4 + 3, x, y, z - w); }
    a.needsUpdate = true; p.wet.geometry.computeVertexNormals();
    p.hose.visible = pour; p.hose.position.set(job.x, y0 + FOOT + 0.35, z); const at = y0 + FOOT * job.h[clamp(Math.round((job.x / job.span + 0.5) * job.N), 0, job.N - 1)], y1 = y0 + FOOT + 0.36;
    p.flow.visible = pour && job.flow > 0.03; p.flow.scale.set(job.flow, Math.max(0.01, y1 - at), job.flow); p.flow.position.set(job.x, (y1 + at) / 2, z);
    p.bar.visible = !pour; p.bar.position.set(job.x, y0 + FOOT, z);
  } else if (job.kind === 'routa') {
    job.pieces.forEach((q, i) => { const m = p.boards[i], up = q === job.sel && job.moved > 0.1; m.scale.set(q.w * CELL - 0.015, 1, q.h * CELL - 0.015); m.position.set(q.x, job.thick / 2 + 0.02 + (up ? 0.12 : 0), q.z); });
  } else if (job.kind === 'kerrokset') {
    job.piles.forEach((q, i) => { const g = p.piles[i]; g.visible = !q.used; g.position.set(q.x, q === job.sel ? 0.25 : 0, q.z); });
    for (let i = 0; i < job.layers.length; i++) {
      const c = job.cover[i], [y0, y1] = p.lv[i], net = p.cells[i].length > 1; let n = 0;
      if (i < job.i && p.seen > i) continue;
      for (let k = 0; k < c.length; k++) if (c[k]) { M.makeTranslation((k % job.nx + 0.5) * p.cw - job.W / 2, net ? y0 + 0.012 : (y0 + y1) / 2, (Math.floor(k / job.nx) + 0.5) * p.cd - job.D / 2); for (const m of p.cells[i]) m.setMatrixAt(n, M); n++; }
      for (const m of p.cells[i]) { m.count = n; m.instanceMatrix.needsUpdate = true; }
    }
    p.seen = job.i;
  } else if (job.kind === 'villa') {
    const z = -hd + job.thick, roll = job.phase === 'veto' && job.next <= 0 && job.i < job.hand;
    job.bays.forEach((q, i) => { const m = p.bays[i], end = q.end != null ? Math.max(FLOOR, q.end) : i === job.i ? job.y : null; m.visible = end != null && job.top - end > 0.01; if (m.visible) { m.scale.set(q.x1 - q.x0, job.top - end, 1); m.position.set((q.x0 + q.x1) / 2, (job.top + end) / 2, z - job.thick / 2 - 0.002); } });
    const bay = job.bays[Math.min(job.i, job.hand - 1)], cx = (bay.x0 + bay.x1) / 2; p.roll.visible = p.aim.visible = roll; p.roll.scale.y = bay.x1 - bay.x0; p.roll.position.set(cx, job.y, z + 0.08); p.roll.rotation.x = -job.y * 8;
    p.aim.scale.x = bay.x1 - bay.x0; p.aim.position.x = cx;
    p.puffs.forEach((m, i) => { const q = job.puffs[i]; m.visible = !!q; if (q) { m.position.set(q.x, q.y, z); m.scale.set(q.t, q.t, q.t * 0.75); } });
    const n = job.bays.reduce((a, q) => a + q.dents.length, 0); if (n > p.dents) { p.dents = n; const [x, y] = job.bays[job.i].dents.at(-1); add(W3.props, new T3.CircleGeometry(0.1, 18), mat('dent', '#b58f2c'), x, y, z + 0.003, false); }
  } else if (job.kind === 'teippi') {
    for (; p.n < job.strips.length; p.n++) { const s = job.strips[p.n], m = beam(p.tapes, [s[0], s[1], p.z + p.out * 0.006], [s[2], s[3], p.z + p.out * 0.006], 0.07, 0.003, mat('tape', '#f6f2e4')); m.castShadow = false; }
    let n = 0; for (const s of job.points) if (s.on) { M.makeTranslation(s.x, s.y, p.z + p.out * 0.007); p.dots.setMatrixAt(n++, M); } p.dots.count = n; p.dots.instanceMatrix.needsUpdate = true;
    p.roll.visible = job.held && !!job.p; if (job.p) p.roll.position.set(job.p.x, job.p.y, p.z + p.out * 0.06);
  } else if (job.kind === 'puhallus') {
    const a = p.mesh.geometry.attributes.position, c = p.mesh.geometry.attributes.color, t = p.tmp || (p.tmp = [new T3.Color(), new T3.Color('#3f74a8'), new T3.Color('#ecc95a'), new T3.Color('#fff0b8'), new T3.Color('#c9a273')]);
    for (let i = 0; i < a.count; i++) { const h = job.h[i]; a.setY(i, top + 0.012 + h * job.deep); t[0].copy(t[4]).lerp(t[1], clamp(h * 8, 0, 1)); if (h > 0.5) t[0].lerp(t[2], clamp((h - 0.5) / 0.42, 0, 1)); if (h > 1.05) t[0].lerp(t[3], clamp((h - 1.05) * 2, 0, 1)); c.setXYZ(i, t[0].r, t[0].g, t[0].b); }
    a.needsUpdate = c.needsUpdate = true; p.mesh.geometry.computeVertexNormals(); p.t += 0.05;
    p.hose.visible = !job.wait; p.hose.position.set(job.x, top + job.deep, job.z);
    p.fluff.forEach((m, i) => { const k = (p.t + i / 18) % 1, r = k * 0.7; m.visible = job.flow > 0.03; m.position.set(job.x + Math.cos(i * 2.4) * r, top + job.deep + 0.45 * (1 - k) * (1 + k * 2), job.z + Math.sin(i * 2.4) * r); });
  } else if (job.kind === 'laudat') {
    let n = 0; const put = (i, list, slip) => { for (const q of list) { const x = q.x - job.x0, a = -slip * 0.22; M.makeTranslation(job.x0 + x * Math.cos(a), FLOOR - 0.1 + (i + 0.5) * BOARD + x * Math.sin(a), p.o1 + 0.014); p.nails.setMatrixAt(n++, M); } };
    p.boards.forEach((g, i) => { const q = job.boards[i], now = i === job.i && !q, slip = q ? q.slip : job.slip; g.visible = !!q || now; g.position.set(job.x0, FLOOR - 0.1 + (i + 0.5) * BOARD, p.o1 + (q ? 0 : 0.004)); g.rotation.z = -(q || now ? slip : 0) * 0.22; if (q) put(i, q.nails, slip); else if (now) put(i, job.nails, slip); });
    p.nails.count = n; p.nails.instanceMatrix.needsUpdate = true;
    p.marks.forEach((m, k) => { m.visible = job.next <= 0 && !job.nails.some(q => q.k === k); m.position.y = job.y; });
  }
}
