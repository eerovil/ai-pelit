// A test driver for Ralli: reads the road and gives the car the same inputs a player's thumbs do.
// `pace` is the share of the grip it dares to use (0.8 is a careful driver).
function kuski(stage, c, pace = 0.8) {
  const speed = Math.hypot(c.vx, c.vy), look = 5 + speed * 0.42, pts = stage.pts, i = c.at.i;
  const p = pts[Math.min(pts.length - 1, i + Math.round(look / STEP))];
  const dx = p.x - c.x, dz = p.z - c.z, along = dx * Math.sin(c.h) - dz * Math.cos(c.h), side = dx * Math.cos(c.h) + dz * Math.sin(c.h);
  const drift = c.vx > 4 ? Math.atan2(c.vy, c.vx) : 0;
  const mu = stage.def.grip * pace, k = 2 * side / (along * along + side * side);
  const steer = clamp((Math.atan(2.55 * k) - drift * 0.5) / Math.min(0.6, Math.atan(2.55 * G * stage.def.grip / Math.max(9, speed * speed)) + 0.13) * 1.15, -1, 1);
  let limit = 60;
  for (let j = i; j < Math.min(pts.length, i + 70); j++) {
    const v = Math.sqrt(mu * G / Math.max(0.002, Math.abs(pts[j].k)));
    limit = Math.min(limit, Math.sqrt(v * v + 2 * mu * G * 0.6 * Math.max(0, (j - i) * STEP - 10)));
  }
  // Sliding wide or sideways: wait before pressing the gas again.
  const loose = clamp(1.4 - Math.abs(drift) * 3 - Math.max(0, Math.abs(c.at.lat) - 1.2) * 0.5, 0.15, 1), over = speed - limit;
  return { steer, gas: (over < -1 ? 1 : over < 0 ? -over : 0) * loose, brake: over > 0.5 ? clamp(over / 3, 0, 1) * (Math.abs(drift) > 0.25 ? 0.3 : 1) : 0, hand: false };
}
function ajaPatka(stage, pace, input, max = 200) {
  const c = makeCar(stage); let t = 0, off = 0, worst = 0, top = 0, air = 0, hits = 0;
  while (c.at.s < stage.finish && t < max) {
    stepCar(stage, c, input ? input(c, t) : kuski(stage, c, pace)); t += DT;
    if (Math.abs(c.at.lat) > stage.def.half) off += DT;
    if (c.hit) { hits++; c.hit = 0; }
    worst = Math.max(worst, Math.abs(c.at.lat)); top = Math.max(top, c.vx); air = Math.max(air, c.air);
  }
  return { t: +t.toFixed(2), done: c.at.s >= stage.finish, s: Math.round(c.at.s), off: +off.toFixed(2), worst: +worst.toFixed(1), top: Math.round(top * 3.6), air: +air.toFixed(2), hits, damage: Math.round(c.damage) };
}
// A clumsy player, for "can a person stay on the road" (the owner could not): sees the road late,
// moves the thumb in jerks that are too big or too small, never catches a slide, and is slow off
// the gas. `lift`: whether it lets go of the gas for a corner it can see, holds it flat,
// or brakes only when the game's "Jarruta!" sign shows ('merkki').
function peukalo(stage, seed, { late = 0.3, gain = 2.2, sloppy = 0.25, lift = true, brave = 0.62 } = {}) {
  const roll = dice(seed), seen = [], pts = stage.pts; let next = 0, want = 0, thumb = 0, gas = 1, brake = 0;
  return (c, t) => {
    if (t >= next) {
      next = t + 0.12 + roll() * 0.1; seen.push({ t, x: c.x, z: c.z, h: c.h, v: c.vx, i: c.at.i, fast: tooFast(stage, c) });
      while (seen.length > 1 && seen[1].t <= t - late) seen.shift();
      const o = seen[0], p = pts[Math.min(pts.length - 1, o.i + Math.round((7 + o.v * 0.8) / STEP))], dx = p.x - o.x, dz = p.z - o.z;
      const aside = Math.atan2(dx * Math.cos(o.h) + dz * Math.sin(o.h), dx * Math.sin(o.h) - dz * Math.cos(o.h));
      want = Math.abs(aside) < 0.03 ? 0 : clamp(aside * gain * (1 + (roll() * 2 - 1) * sloppy * 1.6) + (roll() * 2 - 1) * sloppy * 0.4, -1, 1);
      // The co-driver has told of the bends of the next seconds. The player slows down for them in
      // good time but guesses the right speed only roughly: `brave` is the share of the grip it uses.
      let over = -9;
      for (let j = o.i; j < Math.min(pts.length, o.i + Math.round((10 + o.v * 3) / STEP)); j++)
        over = Math.max(over, o.v - Math.sqrt(brave * stage.def.grip * G / Math.max(0.002, Math.abs(pts[j].k)) + 2 * 0.35 * stage.def.grip * G * Math.max(0, (j - o.i) * STEP - o.v * 0.5)));
      over += (roll() * 2 - 1) * sloppy * 6;
      gas = !lift || over < 0 ? 1 : 0; brake = lift && over > 2 ? 0.7 : 0;
      if (lift === 'merkki') { gas = o.fast ? 0 : 1; brake = o.fast ? 0.8 : 0; }
    }
    thumb += clamp(want - thumb, -6 * DT, 6 * DT);
    return { steer: Math.sign(thumb) * Math.abs(thumb) ** 1.35, gas, brake, hand: false };
  };
}
// Drives a stage as that player would, with the game's own return to the road. `backs` is how many
// times it was needed, `off` the share of the time spent off the road.
function ajaPeukalolla(stage, seed, how, max = 400) {
  const c = makeCar(stage), hand = peukalo(stage, seed, how); let t = 0, off = 0, outs = 0, was = false, backs = 0, stuck = 0, safe = stage.start, hits = 0;
  while (c.at.s < stage.finish && t < max) {
    stepCar(stage, c, hand(c, t)); t += DT; const d = Math.abs(c.at.lat) - stage.def.half, out = d > 0.6;
    if (d < 0) safe = Math.max(safe, c.at.s); if (d > 0) off += DT; if (out && !was) outs++; was = out;
    if (c.hit > 2) hits++; c.hit = 0;
    stuck = d > 1.2 || c.vx < 1 ? stuck + DT : 0;
    if (stuck > 3 || Math.abs(d) > 20) { putOnRoad(stage, c, safe); backs++; stuck = 0; }
  }
  return { t: Math.round(t + backs * 5), done: c.at.s >= stage.finish, off: +(100 * off / t).toFixed(1), outs, backs, hits, damage: Math.round(c.damage) };
}
