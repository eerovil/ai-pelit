// The faces, drawn in face units: 400 wide, 520 high, the middle of the face at x = 200.
// Order matters: freckles and wrinkles lie under the make-up, eyes, lips and hair on top of it.
const FACE_W = 400, FACE_H = 520, MID = 200, EYE_X = 66, EYE_Y = 262, LASHES = 10;

const FACES = [
  { id: 'aino', name: 'Aino', skin: '#f6d3bd', shade: '#d9977c', lip: '#d98880', eye: '#4f8a5b', hair: '#b4532a', light: '#e08a4c', style: 'long', shirt: '#4f9d94', w: 124, jaw: 92, chin: 432, brow: 6, freckles: true },
  { id: 'samira', name: 'Samira', skin: '#9a6242', shade: '#6b3a24', lip: '#8f4a44', eye: '#4a2a18', hair: '#241814', light: '#54392c', style: 'curly', shirt: '#e0a13a', w: 122, jaw: 88, chin: 430, brow: 8 },
  { id: 'onni', name: 'Onni', skin: '#f3cba6', shade: '#cf9166', lip: '#cf8a78', eye: '#3f7fb5', hair: '#d9a849', light: '#f3d48a', style: 'short', shirt: '#5b78c9', w: 128, jaw: 104, chin: 434, brow: 9 },
  { id: 'kerttu', name: 'Kerttu-mummo', skin: '#f2d2c2', shade: '#c9907e', lip: '#c98a86', eye: '#6b8fa8', hair: '#c9c9d4', light: '#f2f2f8', style: 'bun', shirt: '#8e6bb0', w: 126, jaw: 98, chin: 430, brow: 5, old: true },
  { id: 'veikko', name: 'Veikko', skin: '#e3aa84', shade: '#b06d48', lip: '#b87264', eye: '#6b4a2c', hair: '#4b3226', light: '#7a5844', style: 'beard', shirt: '#b5483c', w: 130, jaw: 112, chin: 438, brow: 13 },
  { id: 'mohko', name: 'Möhkö-peikko', skin: '#9fc08a', shade: '#5f8553', lip: '#7d8f5c', eye: '#c98a1c', hair: '#5a3f6b', light: '#8a659e', style: 'troll', shirt: '#7a5a3c', w: 138, jaw: 116, chin: 436, brow: 15, big: true },
];

// A closed shape from its right half: `start` on the middle line, then curves [c1x, c1y, c2x, c2y, x, y]
// given as distances from that line. The left half is its mirror image.
function mirrored(start, curves) {
  const p = new Path2D(), pts = [[0, start]];
  p.moveTo(MID, start);
  for (const c of curves) { p.bezierCurveTo(MID + c[0], c[1], MID + c[2], c[3], MID + c[4], c[5]); pts.push([c[4], c[5]]); }
  for (let i = curves.length - 1; i >= 0; i--) {
    const c = curves[i];
    p.bezierCurveTo(MID - c[2], c[3], MID - c[0], c[1], MID - pts[i][0], pts[i][1]);
  }
  p.closePath();
  return p;
}

const facePath = f => mirrored(84, [
  [f.w * 0.72, 84, f.w, 150, f.w, 236],
  [f.w, 300, f.jaw + 14, 340, f.jaw, 374],
  [f.jaw - 18, 410, 46, f.chin, 0, f.chin],
]);
const neckPath = () => mirrored(380, [[60, 380, 62, 420, 60, 452], [60, 486, 96, 500, 116, 512], [90, 530, 40, 530, 0, 530]]);
const LIPS = mirrored(364, [[7, 358, 14, 355, 20, 357], [30, 360, 40, 368, 49, 374], [38, 388, 20, 397, 0, 397]]);

function earPath(f) {
  const p = new Path2D();
  for (const s of [-1, 1]) {
    const x = MID + s * (f.w - 4);
    if (f.big) {
      p.moveTo(x, 232); p.bezierCurveTo(x + s * 26, 190, x + s * 52, 184, x + s * 62, 176);
      p.bezierCurveTo(x + s * 62, 236, x + s * 38, 306, x - s * 4, 306);
    } else {
      p.moveTo(x, 240); p.bezierCurveTo(x + s * 26, 222, x + s * 30, 262, x + s * 20, 290);
      p.bezierCurveTo(x + s * 14, 312, x, 312, x - s * 4, 300);
    }
    p.closePath();
  }
  return p;
}

// Everything make-up sticks to.
function skinPath(f) { const p = facePath(f); p.addPath(neckPath()); p.addPath(earPath(f)); return p; }

function line(ctx, color, width, draw) {
  ctx.beginPath(); draw(ctx); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = 'round'; ctx.stroke();
}
function glow(ctx, x, y, r, color, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color); g.addColorStop(1, color + '00');
  ctx.globalAlpha = alpha; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); ctx.globalAlpha = 1;
}
// Draws on both halves; +x points away from the middle line.
function halves(ctx, draw) {
  for (const s of [-1, 1]) { ctx.save(); ctx.translate(MID, 0); ctx.scale(s, 1); draw(ctx, s); ctx.restore(); }
}

// --- the eyes ---
// `open` is 1 open, 0 closed. Both lids are curves from the inner corner to the outer one.
const upperLid = open => ({ a: [-35, 5], c1: [-20, 18 - 46 * open], c2: [18, 20 - 48 * open], b: [37, -3] });
const CREASE = { a: [-31, -12], c1: [-18, -42], c2: [20, -44], b: [40, -15] };
function along(l, t) {
  const u = 1 - t, q = i => u * u * u * l.a[i] + 3 * u * u * t * l.c1[i] + 3 * u * t * t * l.c2[i] + t * t * t * l.b[i];
  return [q(0), q(1)];
}
const lashT = i => 0.12 + 0.86 * i / (LASHES - 1);
// Where lash i of an eye grows, in face units: the mascara looks for these.
function lashRoot(side, i) { const p = along(upperLid(1), lashT(i)); return [MID + side * (EYE_X + p[0]), EYE_Y + p[1]]; }

// An opening lid folds up and takes its make-up along: what was painted on the closed lid is squeezed
// between the crease and the open eye, the part by the lashes (the liner) in its own size.
const LAYER = 3; // the make-up canvases' pixels per face unit
const LID = { x: -36, y: -50, w: 74, h: 70 };
const LIDS = [0, 1].map(() => Object.assign(document.createElement('canvas'), { width: LID.w * LAYER, height: LID.h * LAYER, key: '' }));
// The lid's curve at every second pixel column.
const LID_T = Array.from({ length: LIDS[0].width / 2 }, (_, i) => {
  let a = 0, b = 1;
  for (let k = 0; k < 12; k++) { const m = (a + b) / 2; if (along(upperLid(1), m)[0] < LID.x + (i * 2 + 1) / LAYER) a = m; else b = m; }
  return a;
});
function foldLid(ctx, f, skin, side, open) {
  const lid = LIDS[side < 0 ? 0 : 1], key = `${f.id} ${open} ${skin.touched}`;
  if (lid.key !== key) { lid.key = key; fold(lid, f, skin, side, open); }
  ctx.save(); ctx.translate(MID + side * EYE_X, EYE_Y); ctx.scale(side, 1); ctx.drawImage(lid, LID.x, LID.y, LID.w, LID.h); ctx.restore();
}
function fold(lid, f, skin, side, open) {
  const up = upperLid(open), shut = upperLid(0), c = lid.getContext('2d'), eye = (MID + side * EYE_X) * LAYER;
  c.clearRect(0, 0, lid.width, lid.height); c.fillStyle = f.skin;
  LID_T.forEach((t, i) => {
    const y = curve => along(curve, t)[1] * LAYER, top = y(CREASE), from = y(shut) + LAYER, to = y(up) + LAYER;
    if (to - top < 1) return;
    const edge = Math.min(7 * LAYER, (to - top) / 2), x = i * 2, left = side < 0 ? eye - LID.x * LAYER - x - 2 : eye + LID.x * LAYER + x;
    c.fillRect(x, top - LID.y * LAYER, 2, to - top);
    const piece = (sy, sh, dy, dh) => c.drawImage(skin, left, EYE_Y * LAYER + sy, 2, sh, x, dy - LID.y * LAYER, 2, dh);
    piece(top, from - edge - top, top, to - edge - top);
    piece(from - edge, edge, to - edge, edge);
  });
}

function drawEye(ctx, f, s, open, look, lashes, joy) {
  ctx.save(); ctx.translate(EYE_X, EYE_Y);
  const up = upperLid(open), low = 22 - 7 * joy;
  const eye = new Path2D();
  eye.moveTo(...up.a); eye.bezierCurveTo(...up.c1, ...up.c2, ...up.b); eye.bezierCurveTo(24, low - 4, -14, low, ...up.a);
  if (open > 0.05) {
    ctx.save(); ctx.clip(eye);
    ctx.fillStyle = f.big ? '#fff6d2' : '#fdfbf8'; ctx.fillRect(-45, -45, 90, 90);
    const x = look[0] * s * 9, y = look[1] * 6 - 3;
    const g = ctx.createRadialGradient(x, y + 5, 2, x, y, 18);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, f.eye); g.addColorStop(0.85, f.eye); g.addColorStop(1, '#1c1512');
    ctx.fillStyle = f.eye; ctx.beginPath(); ctx.arc(x, y, 18, 0, 7); ctx.fill();
    ctx.globalAlpha = 0.75; ctx.fillStyle = g; ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = '#120d0c'; ctx.beginPath(); ctx.arc(x, y, 8.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + s * 6, y - 7, 4.6, 0, 7); ctx.arc(x - s * 6, y + 6, 2, 0, 7); ctx.fill();
    line(ctx, 'rgba(40,20,20,.22)', 9, c => { c.moveTo(...up.a); c.bezierCurveTo(...up.c1, ...up.c2, ...up.b); });
    ctx.restore();
    line(ctx, f.shade, 1.4, c => { c.moveTo(...up.b); c.bezierCurveTo(24, low - 4, -14, low, ...up.a); });
  }
  line(ctx, '#3a231e', 2.6, c => { c.moveTo(...up.a); c.bezierCurveTo(...up.c1, ...up.c2, ...up.b); });
  ctx.globalAlpha = 0.55 * open;
  line(ctx, f.shade, 2, c => { c.moveTo(...CREASE.a); c.bezierCurveTo(...CREASE.c1, ...CREASE.c2, ...CREASE.b); });
  ctx.globalAlpha = 1;
  lashes.forEach((l, i) => {
    const t = lashT(i), [x, y] = along(up, t), len = 6 + 15 * l.g, lean = (t - 0.42) * 1.5;
    const dir = open * 2 - 1, ex = x + lean * len, ey = y - dir * len * 0.85;
    const color = l.g ? l.c : '#3a231e';
    line(ctx, color, 1.1 + 1.6 * l.g, c => { c.moveTo(x, y); c.quadraticCurveTo(x + lean * len * 0.25, y - dir * len * 0.6, ex, ey); });
    if (open > 0.3 && i % 2) {
      const lx = -26 + 56 * t, ly = low * 0.72 - Math.abs(t - 0.45) * 12;
      line(ctx, color, 0.8 + 0.8 * l.g, c => { c.moveTo(lx, ly); c.lineTo(lx + lean * 5, ly + 3 + 5 * l.g); });
    }
  });
  ctx.restore();
}

// --- the mouth ---
const mouth = document.createElement('canvas'); mouth.width = 480; mouth.height = 320; // 120 x 80 face units
function drawMouth(ctx, f, lips, joy) {
  const c = mouth.getContext('2d'), left = MID - 60, top = 338;
  c.setTransform(4, 0, 0, 4, -4 * left, -4 * top); c.clearRect(left, top, 120, 80);
  c.fillStyle = f.lip; c.fill(LIPS);
  c.save(); c.clip(LIPS); c.drawImage(lips, 0, 0, FACE_W, FACE_H);
  glow(c, MID, 358, 34, '#000000', 0.14);
  for (const s of [-1, 1]) glow(c, MID + s * 15, 386, 13, '#ffffff', 0.3);
  c.restore();
  halves(c, () => line(c, 'rgba(70,20,25,.75)', 2.2, () => { c.moveTo(0, 375); c.bezierCurveTo(12, 372, 24, 377, 50, 373); }));
  // A smile lifts the corners: the finished mouth, lipstick and all, is drawn in thin upright strips.
  for (let i = 0; i < 120; i++) {
    const d = (i + 0.5 - 60) / 50, wide = 1 + 0.16 * joy;
    ctx.drawImage(mouth, i * 4, 0, 4, 320, MID + (i - 60) * wide, top + joy * (4 - 13 * d * d), wide + 0.3, 80);
  }
}

// --- hair ---
function strands(ctx, f, list, width = 3) {
  list.forEach((d, i) => { ctx.strokeStyle = i % 2 ? f.light : 'rgba(30,10,10,.25)'; ctx.globalAlpha = 0.5; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.stroke(new Path2D(d)); });
  ctx.globalAlpha = 1;
}
function curls(ctx, f, list) {
  for (const [x, y, r] of list) { ctx.fillStyle = f.hair; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
  for (const [x, y, r] of list) {
    ctx.globalAlpha = 0.6;
    line(ctx, f.light, 2.5, c => c.arc(x, y, r * 0.62, 3.4, 5.4));
    line(ctx, f.light, 2, c => c.arc(x + r * 0.1, y + r * 0.1, r * 0.3, 0.4, 3));
    ctx.globalAlpha = 1;
  }
}
const HAIR = {
  long: {
    back(ctx, f) {
      ctx.fillStyle = f.hair; ctx.fill(mirrored(36, [[120, 32, 168, 120, 166, 230], [166, 330, 190, 420, 172, 508], [150, 530, 60, 530, 0, 530]]));
      strands(ctx, f, [-1, 1].flatMap(s => [148, 158, 136].map((x, i) => `M${MID + s * (x - 14)},${170 + i * 20} C${MID + s * x},300 ${MID + s * (x + 20)},400 ${MID + s * x},515`)), 4);
    },
    front(ctx, f) {
      ctx.fillStyle = f.hair;
      ctx.fill(new Path2D('M232,38 C150,26 66,70 58,210 C54,300 60,360 48,440 C88,400 92,330 88,262 C92,190 150,150 232,92 C268,150 308,180 313,262 C310,330 314,400 352,440 C340,360 346,300 342,210 C334,90 290,40 232,38Z'));
      strands(ctx, f, ['M226,50 C150,60 92,110 76,230', 'M228,64 C170,80 110,120 88,200', 'M222,80 C180,100 130,130 102,178', 'M238,52 C290,70 320,130 327,230', 'M240,76 C270,120 300,150 312,210', 'M70,250 C68,320 72,370 62,410', 'M331,250 C333,320 330,370 339,410']);
    },
  },
  curly: {
    back(ctx, f) {
      const list = [];
      for (let i = 0; i < 22; i++) { const a = Math.PI * (0.86 + 1.28 * i / 21); list.push([MID + Math.cos(a) * 148, 208 + Math.sin(a) * 138, 40 + (i * 7) % 9]); }
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) list.push([MID + s * (146 - i * 4), 290 + i * 36, 38 - i * 3]);
      curls(ctx, f, list);
    },
    front(ctx, f) {
      const list = [];
      for (let i = 0; i < 13; i++) { const a = Math.PI * (1.04 + 0.92 * i / 12); list.push([MID + Math.cos(a) * 124, 196 + Math.sin(a) * 104, 25 + (i * 5) % 7]); }
      curls(ctx, f, list);
    },
  },
  short: {
    back(ctx, f) { ctx.fillStyle = f.hair; ctx.fill(mirrored(44, [[90, 44, 146, 100, 138, 250], [120, 250, 60, 250, 0, 250]])); },
    front(ctx, f) {
      ctx.fillStyle = f.hair;
      ctx.fill(new Path2D('M66,244 C50,120 96,46 170,52 C186,24 214,34 208,46 C244,26 268,40 256,54 C322,64 350,130 334,244 C326,214 322,190 306,164 C286,160 270,148 262,130 C244,152 212,156 190,138 C172,160 128,158 104,160 C84,186 76,214 66,244Z'));
      strands(ctx, f, ['M180,62 C130,70 96,100 86,160', 'M196,60 C160,84 140,110 134,148', 'M212,56 C204,90 200,110 206,140', 'M240,60 C262,84 264,104 272,136', 'M262,66 C300,90 314,120 322,176', 'M150,64 C110,80 84,120 78,190']);
    },
  },
  bun: {
    back(ctx, f) {
      ctx.fillStyle = f.hair; ctx.fill(mirrored(54, [[96, 54, 148, 110, 138, 262], [120, 280, 60, 280, 0, 280]]));
      ctx.beginPath(); ctx.arc(MID, 46, 44, 0, 7); ctx.fill();
      strands(ctx, f, ['M166,40 C180,10 224,12 236,40', 'M172,58 C190,28 222,34 230,58', 'M182,70 C194,52 210,54 218,70']);
    },
    front(ctx, f) {
      ctx.fillStyle = f.hair;
      ctx.fill(mirrored(64, [[90, 60, 150, 110, 134, 262], [122, 222, 116, 176, 76, 142], [50, 124, 20, 122, 0, 134]]));
      strands(ctx, f, [-1, 1].flatMap(s => [`M${MID + s * 8},76 C${MID + s * 70},80 ${MID + s * 120},130 ${MID + s * 128},220`, `M${MID + s * 8},94 C${MID + s * 60},96 ${MID + s * 104},130 ${MID + s * 120},180`, `M${MID + s * 8},112 C${MID + s * 40},110 ${MID + s * 70},120 ${MID + s * 92},146`]));
    },
  },
  beard: {
    back(ctx, f) { ctx.fillStyle = f.hair; ctx.fill(mirrored(150, [[120, 150, 144, 190, 138, 300], [100, 300, 50, 300, 0, 300]])); },
    front(ctx, f) {
      ctx.fillStyle = f.hair;
      // The chin and the lips stay free, so there is room for make-up.
      const beard = new Path2D('M68,262 C66,350 84,462 200,476 C316,462 334,350 332,262 C322,310 312,340 292,352 C264,338 226,332 200,342 C174,332 136,338 108,352 C88,340 78,310 68,262Z M200,350 C236,344 268,352 272,374 C268,402 236,410 200,410 C164,410 132,402 128,374 C132,352 164,344 200,350Z');
      ctx.fill(beard, 'evenodd');
      strands(ctx, f, [-1, 1].flatMap(s => [0, 1, 2, 3, 4, 5, 6].map(i => `M${MID + s * (118 - i * 17)},${362 + i * 9} q${-s * 4},24 ${-s * 14},${40 - i}`)).concat([-1, 1].flatMap(s => [`M${MID + s * 8},345 q${s * 30},-6 ${s * 62},6`, `M${MID + s * 128},290 q${-s * 2},30 ${-s * 12},50`])));
    },
  },
  troll: {
    back(ctx, f) {
      ctx.fillStyle = f.hair;
      ctx.fill(new Path2D('M62,240 L30,170 L62,172 L44,104 L88,116 L90,48 L134,76 L158,10 L192,58 L226,4 L250,64 L304,34 L306,92 L356,86 L336,152 L372,160 L338,240Z'));
    },
    front(ctx, f) {
      ctx.fillStyle = f.hair;
      ctx.fill(new Path2D('M70,196 C76,120 130,62 200,62 C270,62 324,120 330,196 L296,138 L284,176 L254,120 L232,164 L204,112 L178,160 L152,118 L122,174 L108,136Z'));
      strands(ctx, f, ['M190,56 L176,120', 'M226,54 L232,126', 'M140,82 L128,136', 'M270,80 L280,140', 'M100,112 L88,158', 'M304,112 L316,160', 'M160,30 L168,70', 'M224,24 L220,70']);
    },
  },
};

// --- the whole picture ---
// look: { skin, lips } the make-up's canvases, lashes [left, right], open [left, right], gaze [x, y], joy 0-1.
function drawFace(ctx, f, look) {
  const face = facePath(f), { joy } = look;
  HAIR[f.style].back(ctx, f);

  ctx.fillStyle = f.shirt; ctx.fill(mirrored(470, [[70, 474, 170, 476, 210, 540], [250, 700, 250, 900, 250, 900], [150, 900, 50, 900, 0, 900]]));
  ctx.fillStyle = f.skin; ctx.fill(neckPath()); ctx.fill(earPath(f));
  halves(ctx, c => line(c, f.shade, 2.5, () => { c.moveTo(f.w + 6, 250); c.quadraticCurveTo(f.w + (f.big ? 30 : 14), 256, f.w + 4, 290); }));
  ctx.save(); ctx.clip(neckPath()); ctx.translate(0, 14); ctx.globalAlpha = 0.45; ctx.fillStyle = f.shade; ctx.fill(face); ctx.restore();
  ctx.fillStyle = f.skin; ctx.fill(face);

  if (f.freckles) {
    ctx.fillStyle = '#b9693f'; ctx.globalAlpha = 0.55;
    for (let i = 0; i < 46; i++) {
      const s = i % 2 ? 1 : -1, x = MID + s * (12 + (i * 37) % 84), y = 296 + (i * 23) % 40;
      ctx.beginPath(); ctx.arc(x, y, 1.3 + (i % 3) * 0.5, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if (f.old) {
    ctx.globalAlpha = 0.5;
    for (const y of [168, 184]) line(ctx, f.shade, 2, c => { c.moveTo(150, y + 3); c.bezierCurveTo(175, y - 5, 225, y - 5, 250, y + 3); });
    halves(ctx, c => {
      for (const d of [-8, 1, 10]) line(c, f.shade, 1.8, () => { c.moveTo(106, 262 + d * 0.5); c.lineTo(117, 260 + d * 1.6); });
      line(c, f.shade, 2, () => { c.moveTo(44, 290); c.quadraticCurveTo(66, 302, 90, 288); });
      line(c, f.shade, 2.4, () => { c.moveTo(34, 334); c.quadraticCurveTo(58, 350, 62, 378); });
    });
    ctx.globalAlpha = 1;
  }

  ctx.save(); ctx.clip(skinPath(f)); ctx.drawImage(look.skin, 0, 0, FACE_W, FACE_H); ctx.restore();
  look.open.forEach((open, i) => { if (open > 0.02) foldLid(ctx, f, look.skin, i ? 1 : -1, open); });

  // Light and shadow lie over the make-up, so the face keeps its shape under any colour.
  ctx.save(); ctx.clip(face);
  halves(ctx, c => {
    glow(c, f.w + 6, 300, 74, f.shade, 0.55);
    glow(c, f.jaw, 420, 80, f.shade, 0.4);
    glow(c, 74, 316, 40, '#ffffff', 0.2);
    glow(c, 16, 300, 20, f.shade, 0.35);
  });
  glow(ctx, MID, 160, 70, '#ffffff', 0.18);
  glow(ctx, MID, 408, 26, f.shade, 0.4);
  ctx.restore();
  const n = f.big ? 1.7 : 1;
  glow(ctx, MID, 318, 16 * n, '#ffffff', 0.35);
  halves(ctx, c => {
    line(c, f.shade, 2.6, () => { c.moveTo(13 * n, 322); c.quadraticCurveTo(24 * n, 334, 12 * n, 340); });
    c.fillStyle = f.shade; c.beginPath(); c.ellipse(7 * n, 339, 4.6 * n, 2.4 * n, 0.25, 0, 7); c.fill();
  });

  drawMouth(ctx, f, look.lips, joy);

  halves(ctx, (c, s) => {
    const i = s < 0 ? 0 : 1;
    drawEye(c, f, s, look.open[i], look.gaze, look.lashes[i], joy);
    const lift = -5 * joy;
    c.fillStyle = f.hair; c.globalAlpha = 0.92;
    c.fill(new Path2D(`M28,${224 + lift} C50,${208 - f.brow / 2 + lift} 84,${204 - f.brow / 2 + lift} 108,${226 + lift} C84,${211 + f.brow / 2 + lift} 52,${215 + f.brow / 2 + lift} 30,${226 + f.brow * 0.8 + lift}Z`));
    c.globalAlpha = 1;
  });
  HAIR[f.style].front(ctx, f);
}
