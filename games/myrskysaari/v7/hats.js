'use strict';
// Myrskysaari v6: the hats one earns by winning and the dances after a round. A player carries
// their numbers (`hat`, `dance`); 0 is no hat.
const HATS = [{ name: 'Ei hattua', icon: '🚫', need: 0 }, { name: 'Juhlahattu', icon: '🥳', need: 1 }, { name: 'Lippis', icon: '🧢', need: 2 },
  { name: 'Kokinhattu', icon: '🧑‍🍳', need: 4 }, { name: 'Viikinki', icon: '🛡️', need: 6 }, { name: 'Merirosvo', icon: '🏴‍☠️', need: 9 },
  { name: 'Propelli', icon: '🚁', need: 12 }, { name: 'Velho', icon: '🪄', need: 16 }, { name: 'Sädekehä', icon: '😇', need: 20 }];
const DANCES = [{ name: 'Pomppu', icon: '🤸' }, { name: 'Pyörre', icon: '🌪️' }, { name: 'Robotti', icon: '🤖' }, { name: 'Twisti', icon: '🕺' }];
const pickOf = (list, v) => Number.isInteger(v) && list[v] ? v : 0;   // anything odd is the first one
// A costume's own headgear makes room for a hat: the same face with plain hair.
const underHat = o => ['witch', 'pukki', 'tonttu', 'poro', 'lumiukko'].includes(o.head) || o.pipo ? Object.assign({}, o, { head: o.pipo ? o.head : null, pipo: null }) : o;
const headSize = o => o && o.head === 'pumpkin' ? 1.22 : o && (o.head === 'ghost' || o.head === 'naamio') ? 1.13 : 1.03;

// A hat for a head of radius 1 centred at 0, the face towards +z. `spin` turns by itself.
function hatParts(T, n) {
  const cyl = (a, b, h, at, color, more) => Object.assign({ geo: new T.CylinderGeometry(a, b, h, 24), at, color }, more);
  const ball = (r, at, color, size) => ({ geo: new T.SphereGeometry(r, 16, 12), at, color, size });
  const cone = (r, h, at, color, more) => Object.assign({ geo: new T.ConeGeometry(r, h, 24, 6), at, color }, more);
  const dome = (r, at, color, size) => ({ geo: new T.SphereGeometry(r, 24, 10, 0, TAU, 0, Math.PI / 2), at, color, size });
  const ring = (r, t, at, color) => ({ geo: new T.TorusGeometry(r, t, 10, 32).rotateX(Math.PI / 2), at, color });
  const stripes = (...cols) => { const c = cols.map(x => new T.Color(x)); return (C, x, y, z) => C.copy(c[Math.floor((Math.atan2(z, x) / TAU + 1 + y * 0.12) * 8) % c.length]); };
  switch (n) {
    case 1: return { still: [cone(0.62, 1.5, [0, 1.5, 0], '#ff5a8a', { paint: stripes('#ff5a8a', '#ffe14a') }), ball(0.2, [0, 2.28, 0], '#ffffff'), ring(0.6, 0.09, [0, 0.8, 0], '#ffffff')] };
    case 2: return { still: [dome(1.06, [0, 0.25, -0.03], '#2f7fe0', [1, 0.95, 1]), ball(0.13, [0, 1.27, -0.03], '#ffffff'), cyl(0.75, 0.75, 0.1, [0, 0.36, 0.95], '#ffffff', { size: [1, 1, 0.95] }), ball(0.24, [0, 0.8, 0.86], '#ffe14a', [1, 1, 0.35])] };
    case 3: return { still: [cyl(0.88, 0.92, 0.75, [0, 0.95, 0], '#ffffff'), ...[0, 1, 2, 3, 4, 5].map(i => ball(0.55, [Math.sin(i / 6 * TAU) * 0.6, 1.6, Math.cos(i / 6 * TAU) * 0.6], i % 2 ? '#ffffff' : '#eceaf6')), ball(0.75, [0, 1.8, 0], '#ffffff')] };
    case 4: return { still: [dome(1.07, [0, 0.25, 0], '#a9b4c6', [1, 1.05, 1]), ring(1.05, 0.12, [0, 0.32, 0], '#d99a2b'), ...[-1, 1].flatMap(s => [{ geo: new T.TorusGeometry(0.62, 0.17, 10, 14, Math.PI * 0.55), at: [s * 1.02, 1.28, 0], rot: [0, s > 0 ? 0 : Math.PI, -Math.PI / 2 * s * s], color: '#fff3d6' }, ball(0.22, [s * 1.03, 0.66, 0], '#d99a2b')])] };
    case 5: return { still: [dome(1, [0, 0.4, 0], '#2b2540', [1, 0.95, 0.95]), cyl(1.55, 1.4, 0.14, [0, 0.45, 0], '#2b2540', { size: [1, 1, 0.8] }), { geo: softBox(T, 2.3, 0.85, 0.16, 0.07), at: [0, 0.85, 0.98], rot: [-0.15, 0, 0], color: '#2b2540' },
      { geo: softBox(T, 2.34, 0.1, 0.18, 0.04), at: [0, 1.27, 0.92], rot: [-0.15, 0, 0], color: '#ffc21f' }, ball(0.24, [0, 0.95, 1.06], '#ffffff', [1, 0.9, 0.35]), ...[-1, 1].map(s => ({ geo: softBox(T, 0.75, 0.1, 0.06, 0.025), at: [0, 0.68, 1.1], rot: [0, 0, s * 0.35], color: '#ffffff' })), ...[-1, 1].map(s => ball(0.06, [s * 0.09, 0.97, 1.14], '#2b2540'))] };
    case 6: return { still: [Object.assign(dome(1.06, [0, 0.25, 0], '#ff5a8a'), { paint: stripes('#ff5a8a', '#ffe14a', '#3ecf62', '#2f9fe8') }), cyl(0.06, 0.06, 0.45, [0, 1.45, 0], '#3a3550')],
      spin: [ball(0.13, [0, 1.7, 0], '#ff9d2e'), ...[-1, 1].map(s => ({ geo: softBox(T, 1.05, 0.06, 0.3, 0.025), at: [s * 0.58, 1.7, 0], rot: [s * 0.35, 0, 0], color: s > 0 ? '#ff4d6d' : '#2f9fe8' }))] };
    case 7: return { still: [cyl(1.65, 1.65, 0.1, [0, 0.55, 0], '#4b2fa8'), cone(0.98, 2.3, [0, 1.7, -0.12], '#5d3bc9', { rot: [-0.1, 0, 0] }), cyl(0.92, 0.97, 0.24, [0, 0.72, 0], '#ffc21f'),
      ...[[0.05, 1.3, 0.62], [-0.5, 1.15, 0.45], [0.42, 1.75, 0.2], [-0.2, 2.05, 0.2], [-0.62, 1.4, -0.3], [0.3, 1.4, -0.75]].map(p => ball(0.1, p, '#ffe14a'))] };
    case 8: return { spin: [ring(0.72, 0.13, [0, 1.62, 0], '#ffd84a')], still: [], glow: true };
  }
  return null;
}

// How a dancer stands at `t` seconds: J is the figure's joints. Returns [height, turn].
function dancePose(J, n, t) {
  const b = t * TAU, s = Math.sin(b), c2 = Math.abs(Math.sin(b)), set = (j, x, z) => { j.rotation.x = x; j.rotation.z = z || 0; };
  for (const j of [J.armL, J.armR, J.elbL, J.elbR, J.legL, J.legR, J.kneeL, J.kneeR, J.body, J.head]) j.rotation.set(0, 0, 0);
  J.body.position.y = 0;
  if (n === 0) {   // star jumps, the hands meeting overhead
    set(J.armL, 0, -0.3 - 2.4 * c2); set(J.armR, 0, 0.3 + 2.4 * c2); set(J.legL, 0, -0.5 * c2); set(J.legR, 0, 0.5 * c2);
    return [0.4 * c2, 0];
  }
  if (n === 1) {   // round and round on one leg
    set(J.armL, 0, -1.5 + 0.25 * s); set(J.armR, 0, 1.5 + 0.25 * s); set(J.legL, -0.9); J.kneeL.rotation.x = 1.6; J.head.rotation.z = 0.15 * s;
    return [0.12 * c2, t * 5.5];
  }
  if (n === 2) {   // a robot: from pose to pose in quick jerks
    const step = Math.floor(t * 2.5), q = Math.min(1, (t * 2.5 % 1) * 5), P = [[-1.5, 0, 0.3], [-1.5, -1.5, -0.3], [0, -1.5, 0.3], [-2.8, 0, -0.3]], at = i => P[(i % 4 + 4) % 4], mix = i => at(step - 1)[i] + (at(step)[i] - at(step - 1)[i]) * q;
    set(J.armL, mix(0), -0.1); set(J.armR, mix(1), 0.1); J.elbL.rotation.x = -1.3; J.elbR.rotation.x = -1.3; J.head.rotation.y = mix(2) * 1.6; J.body.rotation.y = mix(2);
    J.kneeL.rotation.x = J.kneeR.rotation.x = 0.35; J.legL.rotation.x = J.legR.rotation.x = -0.2;
    return [-0.03, 0];
  }
  // the twist: knees bent, hips one way and arms the other
  J.body.rotation.y = 0.55 * s; J.body.rotation.z = 0.1 * Math.sin(b / 2);
  set(J.armL, -1.2 - 0.6 * s, -0.35); set(J.armR, -1.2 + 0.6 * s, 0.35); J.elbL.rotation.x = J.elbR.rotation.x = -1;
  set(J.legL, -0.45 + 0.25 * s, -0.12); set(J.legR, -0.45 - 0.25 * s, 0.12); J.kneeL.rotation.x = 0.8 - 0.3 * s; J.kneeR.rotation.x = 0.8 + 0.3 * s;
  return [-0.09, 0];
}
