// Metres, seconds, positive y down. Each leg has two 48 cm segments.
const dt = 1 / 120;
function startPose() {
  return {x:0, time:0, best:0, swing:0, bend:.32, lean:.04, spin:0,
          stance:1, lifted:false, mode:'ready'};
}

function leg(s, side) {
  // The unweighted knee folds further so the boot clears the trail.
  const flex = side === s.stance ? s.bend : Math.min(2.85, s.bend * 1.65 + .04);
  const buckle = Math.min(1, Math.max(0, (Math.abs(s.lean)-1.2) / .75));
  const a = (side * s.swing + flex / 2)*(1-buckle) + Math.PI/2*buckle;
  const kx = .48 * Math.sin(a), ky = .48 * Math.cos(a);
  return {kx, ky, x:kx + .48 * Math.sin(a-flex*(1-buckle)), y:ky + .48 * Math.cos(a-flex*(1-buckle))};
}

function pose(s) {
  const foot = leg(s, s.stance), free = leg(s, -s.stance);
  const height = Math.max(foot.y+.065, foot.ky+.065, free.ky+.065, free.y+.065);
  const shoulder = Math.cos(s.lean) * .55;
  const clearance = Math.min(height-.12, height+shoulder-.13,
                             height+.78*Math.cos(s.lean)-.145);
  return {foot, free, height, clearance};
}

function approach(value, target, rate) {
  return value + Math.max(-rate*dt, Math.min(rate*dt, target-value));
}

function step(s, foot) {
  if (s.mode !== 'run') return;

  // The other boot bears the weight while this leg swings. On release
  // finish reaching forward as the knee unfolds and takes the load.
  if (foot) s.stance = -foot;
  const before = pose(s), x = s.x;
  const drive = foot || (s.lifted ? -s.stance : 0);
  if (drive) s.swing = approach(s.swing, drive*.78, 3.6);
  s.bend = approach(s.bend, foot ? 2.85 : .04, foot ? 5 : 8);
  const p = pose(s);
  // Roll around the planted boot, or the knee when kneeling.
  const onKnee = p.foot.ky > p.foot.y;
  s.x += onKnee ? before.foot.kx-p.foot.kx : before.foot.x-p.foot.x;
  // A new step needs a lifted foot, then extension under load.
  if (s.bend > .94) s.lifted = true;
  if (s.lifted && s.bend <= .78) {
    s.stance *= -1;
    if (s.stance*s.swing > .18 && Math.abs(s.lean) < 1.15) {
      s.spin = .12*s.spin - 2.8*s.lean;
    }
    s.lifted = false;
  }
  // Body pitches away from the support. A well-timed plant catches it.
  const offset = onKnee ? p.foot.kx : p.foot.x;
  const torque = Math.abs(s.lean)>1.2 ? 6*Math.sign(s.lean) : 3.6*Math.sin(s.lean) - 4*offset;
  s.spin += (torque - 2.5*s.spin)*dt;
  s.lean += s.spin*dt;
  judge(s, x, before.clearance, pose(s).clearance);
}

function judge(s, x, previousGap, gap) {
  const finish = s.x >= 20 ? (20-x)/(s.x-x) : Infinity;
  const fall = gap <= 0 ? previousGap/(previousGap-gap) : Infinity;
  const fraction = Math.min(1, finish, fall);
  s.time += dt*fraction;
  s.x = x + (s.x-x)*fraction;
  if (finish <= 1 && finish <= fall) {
    s.x = 20;
    s.mode = 'won';
  } else if (fall <= 1) s.mode = 'fell';
  s.best = Math.max(s.x, s.best);
}
