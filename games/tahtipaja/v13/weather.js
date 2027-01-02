'use strict';
// Tähtipaja v13: what happens in the sky over one who has landed: rain, snow, storms, northern lights, shooting stars, things that hit
// the planet, and the clouds of a gas planet. It all runs in true seconds, whatever the pace of the sky, and stands when the time stands.
// On land (ground.js): there (seconds on the ground), storm (0..1), boom (0..1, a flash), at (where from), shake, bolt [x, z, how bright], star (a shooting star).
const SPELL = 90;
const eased = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
// What falls or blows at a spot: 'sade', 'lumi', 'metaani' (Titan), 'poly' (dust), or '' where there is no air or nothing to fall.
function weatherOf(b, dir) {
  if (b.kind !== 'rock') return ''; const T = warmAt(b, dir), s = scapeOf(b);
  if (b.water > 0.1) return s.air < 0.2 || T < -100 || T > 90 ? '' : T < 0 ? 'lumi' : 'sade';
  return b.name === 'Titan' ? 'metaani' : s.air > 0.3 && !s.thick ? 'poly' : '';
}
// How hard, 0..1, after t seconds: the first spell comes soon, and there is clear sky between two.
const stormAt = (b, t) => { const u = t % SPELL, n = Math.floor(t / SPELL); return eased(12, 20, u) * eased(62, 52, u) * (0.65 + 0.35 * ((b.seed * 7 + n * 0.618) % 1)); };
// How strong northern lights are at a spot: by the poles of a planet with air and a sea, and of a gas planet.
const auroraOf = (b, dir) => b.kind === 'gas' || b.water > 0.1 && scapeOf(b).air > 0.3 ? eased(0.52, 0.72, Math.abs(dir.y)) : 0;
// Speed of fall and wind (m/s), width and length of one piece (m), how many of them, the box they are in, colour, how much is seen through.
const FALLS = { sade: [[1.5, -14, 0.8], [0.02, 0.7], 1, 15, [0.95, 1, 1.1], 0.6], lumi: [[0.9, -1.3, 0.5], [0.045, 0.045], 1, 9.5, [1, 1, 1], 0.9], metaani: [[0.3, -1.7, 0.2], [0.03, 0.09], 0.8, 12, [1, 0.72, 0.36], 0.8], poly: [[17, -0.6, 5], [0.02, 0.6], 1, 16, [0.9, 0.7, 0.5], 0.4] };

// A thing came down at a place of the world (x, y, z), or a star exploded there.
function boom(x, y, z, size, near) {
  const b = byId(world, land.id), to = [x - b.x, y - b.y, z - b.z], l = Math.hypot(...to) || 1, up = outward(b, land.dir), far = Math.acos(clamp(dotted(up, to) / l, -1, 1)), E = crossed([-Math.sin(b.tilt), Math.cos(b.tilt), 0], up), e = Math.hypot(...E), east = E.map(v => v / e), south = crossed(east, up);
  let rise = near ? 0.02 : dotted(to, up) / l; const d = [dotted(to, east) / l, rise, dotted(to, south) / l], k = Math.hypot(d[0], d[2]) || 1; if (near) { d[0] /= k; d[2] /= k; }
  if (!near && rise < 0) return; land.at = d; land.boom = near ? clamp(0.35 + size * 2 - far * 0.2, 0.25, 1) : 1; land.long = near ? 1.8 : 4; land.shake = near ? clamp(size * 2 + 0.3 - far * 0.3, 0.15, 1) : 0;
  return far;
}
function struck(f) {   // the planet one stands on was hit
  const b = f.now, far = boom(f.x, f.y, f.z, f.size / b.r, true), pit = b.pits[0]; if (far < pit.s * 1.9) land.dug = true;   // the crater is in sight: the ground is made again under the flash
  tell(f.b.name + ' putosi tänne: ' + b.name + ' tärisee');
}

let hum = null, humming = '';
function hush(name, vol, rate) {
  if (name !== humming) { hum?.stop(); humming = name; hum = name ? S?.loop?.(name, { vol: 0, rate }) : null; } if (name) hum?.set({ vol, rate });
}
function weatherTick(dt) {
  const b = land && !map && !beside && byId(world, land.id); if (!b || land.k < 0.5) { hush(''); return; }
  for (const [k, long] of [['boom', land.long || 1], ['shake', 2.2]]) if (land[k] > 0) { land[k] = Math.max(0, land[k] - dt / long); awake = 2; }
  const kind = land.falls = weatherOf(b, land.dir), gas = b.kind === 'gas'; if (!speed) { hush(''); return; } if (land.k === 1) land.there += dt; land.storm = kind ? stormAt(b, land.there) : 0;
  hush(gas ? 'tuuli' : land.storm > 0.02 ? kind === 'sade' || kind === 'metaani' ? 'sade' : 'tuuli' : '', gas ? 0.1 : land.storm * (kind === 'lumi' ? 0.06 : 0.16), gas ? 0.6 : kind === 'metaani' ? 0.7 : 1);
  const s = land.star; if (s) { if ((s.t += dt / s.long) >= 1) land.star = null; } else if (Math.random() < dt / 5) { const a = Math.random() * TAU, h = 0.35 + Math.random() * 0.8, c = a + Math.random() * 1.2 - 0.6; land.star = { from: [a, h], to: [c, h * 0.35], t: 0, long: 0.5 + Math.random() * 0.6 }; }
  if (!gas) return; const o = land.bolt;
  if (o[2] > 0) o[2] = Math.max(0, o[2] - dt * 2.2); else if (Math.random() < dt / 1.8) { const a = land.yaw + Math.random() * 2.4 - 1.2, d = 350 + Math.random() * 1900; land.bolt = [land.x - Math.sin(a) * d, land.z - Math.cos(a) * d, 1]; if (d < 1100) sfx('rajahdys', 0.07, 0.4); }
}

// ---- Its part of the picture ----
const LIGHT = `uniform vec3 uSd[3], uLc[3]; uniform float uDark;
vec3 lit(vec3 n, vec3 sky) { vec3 s = sky * 0.45 + vec3(0.035, 0.045, 0.07) + uDark; for (int i = 0; i < 3; i++) s += uLc[i] * max(dot(n, uSd[i]), 0.0) * smoothstep(-0.06, 0.08, uSd[i].y); return s; }`;
// Pieces that fall, in a box that goes with the eye: c is the corner of each.
const FALL_V = `attribute vec2 c; uniform vec3 uGo; uniform vec2 uBit; uniform float uBox, uFell, uMany; varying vec2 vC; varying float vK; void main() {
  vec3 base = position, p = base * uBox + uGo * uFell; if (uBit.x == uBit.y) p.xz += 0.35 * sin(uFell * 1.3 + base.yx * 40.0);
  p = mod(p - cameraPosition, uBox) - uBox * 0.5; vec3 along = uBit.x == uBit.y ? normalize(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1])) : normalize(uGo), side = normalize(cross(along, p));
  float far = length(p); vC = c; vK = smoothstep(uBox * 0.5, uBox * 0.3, far) * smoothstep(0.5, 1.5, far) * step(fract(base.x * 91.7), uMany); p += side * c.x * uBit.x * (0.6 + far * 0.1) + along * c.y * uBit.y * 0.5;
  gl_Position = projectionMatrix * viewMatrix * vec4(p + cameraPosition, 1.0); }`;
const FALL_F = 'uniform vec3 uTint; uniform float uSeen; varying vec2 vC; varying float vK; void main() { gl_FragColor = vec4(uTint, uSeen * vK * max(1.0 - dot(vC, vC), 0.0));' + END;
// The clouds under one who is at a gas planet: heaps whose shape comes from the grain, lit from the side, dark and deep between.
const DECK = `uniform sampler2D uG; float even(vec2 p) { vec2 u = p * 128.0 + 0.5, i = floor(u), f = fract(u); return texture2D(uG, (i + f * f * (3.0 - 2.0 * f) - 0.5) / 128.0).g; } float heap(vec2 p) { float a = even(p * 0.00011), b = even(p * vec2(0.00032, 0.0005) + 0.3), c = even(p * 0.0013);
  return -190.0 + 260.0 * smoothstep(0.3, 0.72, a * 0.6 + b * 0.4) + 70.0 * sqrt(smoothstep(0.3, 0.75, b)) + 50.0 * sqrt(smoothstep(0.25, 0.8, c)); }`;
const DECK_V = DECK + 'varying vec3 vP, vN; void main() { vec2 p = position.xz + cameraPosition.xz; float h = heap(p), e = 14.0 + length(position.xz) * 0.03; vP = vec3(p.x, h - 190.0, p.y); vN = vec3(h - heap(p + vec2(e, 0.0)), e * 1.3, h - heap(p + vec2(0.0, e))); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }';
const DECK_F = LIGHT + `uniform sampler2D uG; uniform vec3 uA, uB, uSky, uHaze, uBolt; uniform float uFog; varying vec3 vP, vN; void main() {
  float far = length(vP - cameraPosition), h = vP.y + 190.0, deep = smoothstep(-190.0, 130.0, h), puff = texture2D(uG, vP.xz * 0.006 + vP.y * 0.004).g * 0.6 + texture2D(uG, vP.xz * 0.017 - vP.y * 0.01).g * 0.4; vec3 n = normalize(vN);
  vec3 col = mix(uA * 0.55, mix(uB, vec3(1.0), 0.25), deep) * (lit(n, uSky) * 0.55 + uSky * (0.3 + 0.35 * deep)) * (0.78 + 0.4 * puff);
  float d = length(vP.xz - uBolt.xy); col += vec3(0.65, 0.75, 1.3) * uBolt.z * exp(-d * d / 90000.0) * (1.6 - deep);
  col = mix(col, uHaze * 0.72, 0.55 * (1.0 - deep)); gl_FragColor = vec4(mix(col, uHaze, 1.0 - exp(-far / uFog)), 1.0);   // mist in the deep places` + END;
// What the sky's dome has besides the air: northern lights, a shooting star, the flash of something far off, and an overcast sky.
const SKY_HEAD = 'uniform sampler2D uG; uniform vec3 uHaze, uStarA, uStarB, uBoomAt; uniform float uAurora, uStarK, uBoom, uCast, uTime;';
const SKY_MORE = `
  if (uAurora > 0.0 && d.y > 0.03) for (int i = 0; i < 6; i++) { float k = float(i) / 5.0; vec2 q = d.xz / (d.y + 0.12) * (1.0 + k * 0.45); float w = textureLod(uG, q * 0.035 + vec2(uTime * 0.0016, 0.1), 0.0).g, a = smoothstep(0.05, 0.0, abs(w - 0.5)); if (a == 0.0) continue;
    more += uAurora * a * (0.25 + textureLod(uG, q * 0.3 + uTime * 0.006, 0.0).g) * mix(vec3(0.08, 0.5, 0.2), vec3(0.22, 0.06, 0.34), k) * (1.0 - k * 0.6) * 0.48 * smoothstep(0.03, 0.25, d.y); }
  if (uStarK > 0.0) { vec3 s = uStarB - uStarA; float k = clamp(dot(d - uStarA, s) / dot(s, s), 0.0, 1.0), e = length(d - uStarA - s * k); more += vec3(1.1, 1.15, 1.3) * uStarK * k * k * smoothstep(0.0035, 0.0008, e); }
  more *= 1.0 - uCast; more += vec3(3.2, 2.4, 1.6) * uBoom * uBoom * (0.25 + 2.2 * pow(max(dot(d, uBoomAt), 0.0), 7.0));`;
