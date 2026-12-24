'use strict';
// The bike and the ground, in plain numbers: metres, seconds, y up. Nothing here draws, so a test
// can drive a whole course without a screen.
//
// The bike is three bodies: the frame (with the rider on it) and two wheels, each held to the frame
// by a spring. The engine turns the back wheel and pushes the frame the other way, so gas alone
// lifts the front. Leaning turns the frame. Only the rider's head on the ground ends a run.
const BIKE = {
  g: 9.8, wheelR: 0.34, wheelM: 14, frameM: 110, frameI: 34,
  rear: [-0.68, -0.42], front: [0.70, -0.42],   // where the wheels rest, from the frame's middle
  kx: 60000, cx: 1100, ky: 13000, cy: 850,      // springs: stiff along the bike, soft up and down
  travel: 0.26, stop: 90000,                    // past this the spring hits its end
  drive: 330, topSpin: 38, brake: 420, frontBrake: 0.22, backSpin: 8,
  lean: 260, leanSpin: 3.6, airDamp: 5,
  grip: 1.5, bellyGrip: 0.25,
  head: [-0.08, 0.92], headR: 0.17, belly: [0, -0.30], bellyR: 0.17,
};
const DT = 1 / 480;                             // one small step; a frame of the game runs several

// lines: [[ [x, y], ... ], ...], each a chain of ground. Segments are kept by metre columns.
// A loop is two arcs that take turns: the way up is solid until the bike is over the top, the way
// down after it, so the bike can ride in from the left and out to the right. Each arc reaches a
// little past the top, so both wheels have ground there. Wet: { x0, x1, y } is water to fall in.
function makeGround(lines, loops = [], water = []) {
  const cells = new Map();
  const chains = lines.map(line => ({ line }));
  loops.forEach((o, loop) => {
    for (const arc of [0, 1]) {
      const line = [];
      for (let i = 0; i <= 44; i++) {
        const q = (arc ? 0.65 : 0) * Math.PI + i / 44 * 1.35 * Math.PI;
        line.push([o.x + o.r * Math.sin(q), o.y + o.r - o.r * Math.cos(q)]);
      }
      chains.push({ line, loop, arc });
    }
  });
  for (const { line, loop, arc } of chains) {
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, ay] = line[i], [bx, by] = line[i + 1];
      const s = { wood: line[i + 1].wood, ax, ay, dx: bx - ax, dy: by - ay, l2: (bx - ax) ** 2 + (by - ay) ** 2, loop, arc };
      if (!s.l2) continue;
      for (let c = Math.floor(Math.min(ax, bx) - 0.5); c <= Math.floor(Math.max(ax, bx) + 0.5); c++) {
        if (!cells.has(c)) cells.set(c, []);
        cells.get(c).push(s);
      }
    }
  }
  return { lines, loops, water, near: x => cells.get(Math.floor(x)) || [] };
}

function makeBike(x, y) {
  const wheel = ([ox, oy]) => ({ x: x + ox, y: y + oy, vx: 0, vy: 0, a: 0, w: 0, ground: false });
  return { x, y, a: 0, vx: 0, vy: 0, w: 0, rear: wheel(BIKE.rear), front: wheel(BIKE.front), crashed: false, wet: false, hit: 0, over: {} };
}

// A point given in the frame's own directions, in the world.
function onBike(b, [lx, ly]) {
  const c = Math.cos(b.a), s = Math.sin(b.a);
  return [b.x + lx * c - ly * s, b.y + lx * s + ly * c];
}

// Calls touch(nx, ny, depth) for every piece of ground a circle is into.
function contacts(b, ground, x, y, r, touch) {
  for (const s of ground.near(x)) {
    if (s.loop !== undefined && (b.over[s.loop] ? 1 : 0) !== s.arc) continue;
    const t = Math.max(0, Math.min(1, ((x - s.ax) * s.dx + (y - s.ay) * s.dy) / s.l2));
    const nx = x - s.ax - t * s.dx, ny = y - s.ay - t * s.dy, d = Math.hypot(nx, ny);
    if (d < r && d > 1e-9) touch(nx / d, ny / d, r - d, s.wood);
  }
}

function spring(b, w, rest) {
  const c = Math.cos(b.a), s = Math.sin(b.a), rx = w.x - b.x, ry = w.y - b.y;
  const lx = rx * c + ry * s - rest[0], ly = -rx * s + ry * c - rest[1];
  const ux = w.vx - (b.vx - b.w * ry), uy = w.vy - (b.vy + b.w * rx);
  const vx = ux * c + uy * s, vy = -ux * s + uy * c;
  let fy = -BIKE.ky * ly - BIKE.cy * vy;
  if (Math.abs(ly) > BIKE.travel) fy -= BIKE.stop * (ly - Math.sign(ly) * BIKE.travel);
  const fx = -BIKE.kx * lx - BIKE.cx * vx, wx = fx * c - fy * s, wy = fx * s + fy * c;
  w.vx += wx / BIKE.wheelM * DT; w.vy += wy / BIKE.wheelM * DT;
  // The same push the other way, at the wheel's middle, so nothing turns or flies by itself.
  b.vx -= wx / BIKE.frameM * DT; b.vy -= wy / BIKE.frameM * DT;
  b.w -= (rx * wy - ry * wx) / BIKE.frameI * DT;
}

function rollWheel(b, w, ground) {
  const m = BIKE.wheelM, r = BIKE.wheelR, I = m * r * r * 0.7;
  w.ground = false; w.wood = undefined;
  contacts(b, ground, w.x, w.y, r, (nx, ny, depth, wood) => {
    if (wood !== undefined) w.wood = wood;
    w.ground = true;
    w.x += nx * depth; w.y += ny * depth;
    const vn = w.vx * nx + w.vy * ny;
    const jn = vn < 0 ? -vn * m : 0;
    if (-vn > b.hit) b.hit = -vn;
    w.vx += nx * jn / m; w.vy += ny * jn / m;
    // Grip: the tyre's surface wants to stand still on the ground.
    const tx = ny, ty = -nx, slip = w.vx * tx + w.vy * ty + w.w * r;
    const most = BIKE.grip * jn, j = Math.max(-most, Math.min(most, -slip / (1 / m + r * r / I)));
    w.vx += tx * j / m; w.vy += ty * j / m; w.w += j * r / I;
  });
}

// A part of the frame against the ground: slides, does not end the run.
function scrape(b, at, r, ground) {
  const [px, py] = onBike(b, at);
  contacts(b, ground, px, py, r, (nx, ny, depth) => {
    b.x += nx * depth; b.y += ny * depth;
    const rx = px - nx * r - b.x, ry = py - ny * r - b.y;
    const push = (dx, dy, lo, hi) => {
      const v = (b.vx - b.w * ry) * dx + (b.vy + b.w * rx) * dy, arm = rx * dy - ry * dx;
      const j = Math.max(lo, Math.min(hi, -v / (1 / BIKE.frameM + arm * arm / BIKE.frameI)));
      b.vx += dx * j / BIKE.frameM; b.vy += dy * j / BIKE.frameM; b.w += arm * j / BIKE.frameI;
      return j;
    };
    const jn = push(nx, ny, 0, Infinity);
    push(ny, -nx, -jn * BIKE.bellyGrip, jn * BIKE.bellyGrip);
  });
}

// input: { gas, brake, lean } with lean -1 (back) to 1 (forward). One small step of DT.
function stepBike(b, input, ground) {
  const I = BIKE.wheelM * BIKE.wheelR ** 2 * 0.7;
  if (!b.crashed) {
    if (input.brake) {
      // Held at a standstill, the brake backs the bike up slowly, for a new run at an obstacle.
      const back = b.vx * Math.cos(b.a) + b.vy * Math.sin(b.a) < 0.4 && b.rear.ground ? BIKE.backSpin : 0;
      for (const w of [b.rear, b.front]) {
        const rel = w.w - b.w - back, most = BIKE.brake * (w === b.front ? BIKE.frontBrake : 1) * DT, t = Math.max(-most, Math.min(most, -rel / (1 / I + 1 / BIKE.frameI)));
        w.w += t / I; b.w -= t / BIKE.frameI;
      }
    } else if (input.gas) {
      // Forward is clockwise, so a negative spin; the pull fades out towards the top speed.
      const t = BIKE.drive * Math.max(0, Math.min(1, (BIKE.topSpin + b.rear.w) / 12)) * DT;
      b.rear.w -= t / I; b.w += t / BIKE.frameI;
    }
    const want = -input.lean * BIKE.leanSpin;
    if (input.lean) {
      const t = BIKE.lean / BIKE.frameI * DT;
      if (input.lean > 0 ? b.w > want : b.w < want) b.w += Math.max(-t, Math.min(t, want - b.w));
    } else if (!b.rear.ground && !b.front.ground) b.w -= b.w * BIKE.airDamp * DT;
  }
  b.vy -= BIKE.g * DT; b.rear.vy -= BIKE.g * DT; b.front.vy -= BIKE.g * DT;
  spring(b, b.rear, BIKE.rear); spring(b, b.front, BIKE.front);
  for (const p of [b, b.rear, b.front]) { p.x += p.vx * DT; p.y += p.vy * DT; p.a += p.w * DT; }
  rollWheel(b, b.rear, ground); rollWheel(b, b.front, ground);
  scrape(b, BIKE.belly, BIKE.bellyR, ground);
  ground.loops.forEach((o, i) => {
    if (b.y > o.y + o.r) b.over[i] = b.x < o.x;
    else if (b.x < o.x - o.r - 1) b.over[i] = false;
  });
  for (const p of ground.water) if (b.x > p.x0 && b.x < p.x1 && b.y < p.y) { b.crashed = b.wet = true; }
  if (!b.crashed) {
    const [hx, hy] = onBike(b, BIKE.head);
    contacts(b, ground, hx, hy, BIKE.headR, () => { b.crashed = true; });
  } else scrape(b, BIKE.head, BIKE.headR, ground);
}
