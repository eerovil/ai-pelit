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
