'use strict';
// Tähtipaja v12: the list of special stars, which takes one to see them, and a star beside the Sun in their true sizes.

// ---- The special stars ----
// [name as on the chart, what is special, what to do there]. The stars themselves are in stars.js.
const BESIDE = 'Napauta tähteä ja vertaa sitä Aurinkoon.';
const SPECIAL = [
  ['Proxima Centauri', 'Aurinkoa lähin tähti, pieni ja himmeä', BESIDE],
  ['51 Pegasi', 'Täältä löytyi ensimmäinen Auringon kaltaisen tähden planeetta', 'Planeetan vuosi on vain neljä päivää: katso, kuinka vauhdilla se kiertää.'],
  ['TRAPPIST‑1', 'Seitsemän Maan kokoista planeettaa', 'Laskeudu jollekin planeetalle ja etsi naapurit taivaalta.'],
  ['Kepler‑16', 'Planeetta, jolla on kaksi aurinkoa', 'Katso, miten planeetta kiertää kahta tähteä yhtä aikaa.'],
  ['Kepler‑90', 'Kahdeksan planeettaa, yhtä monta kuin meillä', 'Mene lähemmäs: seitsemän planeettaa kiertää tähteä lähempänä kuin Venus Aurinkoa.'],
  ['HR 8799', 'Hehkuvia jättiläisplaneettoja, joista on otettu valokuva', 'Napauta planeettaa ja mene lähelle: se hehkuu kuumuudesta.'],
  ['HL Tauri', 'Vastasyntynyt tähti, jonka ympärillä syntyy planeettoja', 'Nopeuta aikaa ja katso, mitä pölystä syntyy.'],
  ['Betelgeuse', 'Punainen jättiläinen, joka räjähtää joskus', 'Napauta tähteä ja vertaa sitä Aurinkoon. Räjähdyksen näet, kun kasvatat sen Koon ihan suureksi.'],
  ['μ Cephei', 'Granaattitähti, yksi suurimmista tunnetuista', BESIDE],
  ['Mira', 'Ihmetähti, joka katoaa näkyvistä joka vuosi', BESIDE],
  ['Altair', 'Pyörii niin nopeasti, että on litistynyt', 'Napauta tähteä, mene lähelle ja katso sitä sivulta: se ei ole pyöreä.'],
  ['Algol', 'Paholaisen tähti, joka himmenee joka kolmas päivä', 'Hidasta aikaa ja katso matalalta: tähdet menevät toistensa eteen.'],
  ['Capella', 'Näyttää yhdeltä tähdeltä, mutta niitä on neljä', 'Kaksi kiertää tässä toisiaan. Loitonna ja etsi vielä Capella H ja L.'],
  ['Cygnus X‑1', 'Ensimmäinen taivaalta löydetty musta aukko', 'Napauta mustaa aukkoa ja mene lähelle.'],
  ['Sagittarius A*', 'Jättimäinen musta aukko oman galaksimme keskellä', 'Katso mustaa aukkoa läheltä. Loitonna sitten ja nopeuta aikaa: tähdet kiertävät sitä oikeilla radoillaan.'],
  ['M87*', 'Musta aukko, josta otettiin ensimmäinen valokuva', 'Näin iso se oikeasti on: Maan rata mahtuisi siihen yli sata kertaa vierekkäin.'],
  ['Pohjantähti', 'Näyttää aina pohjoiseen', BESIDE],
  ['η Carinae', 'Melkein räjähti 1840-luvulla', BESIDE],
];
let seen = load('erikoiset', []); if (!Array.isArray(seen)) seen = [];
function guideTo(n) {
  const s = SPECIAL.find(s => s[0] === starAt(n).name); guide = s ? s[2] : ''; if (!s || seen.includes(s[0])) return;
  seen.push(s[0]); store('erikoiset', JSON.stringify(seen));
}
function specialList() {
  sheet('Erikoiset tähdet ' + SPECIAL.filter(s => seen.includes(s[0])).length + '/' + SPECIAL.length, SPECIAL.map(([name, why]) => {
    const b = iconButton({ name: '', icon: seen.includes(name) ? '★' : '☆' }, () => goSee(name)), words = document.createElement('span'), small = document.createElement('small');
    small.textContent = why; words.append(name, small); b.append(words); b.className = 'tahtirivi' + (seen.includes(name) ? ' nahty' : ''); return b;
  }));
}
function goSee(name) {
  $('lehti').hidden = true; if (!map || map.fly) return; const n = Object.entries(HOLE_NAMES).filter(h => h[1] === name).map(h => centreOf(GALAXIES.find(g => g.name === h[0])).n)[0] ?? CHART.findIndex(s => s.name === name);
  if (n === place && !map.at) { look.to = world.view; closeMap(); guideTo(n); } else fly(n);
}
$('erikoiset').onclick = () => { if (map && !map.fly) specialList(); };

// ---- A star beside the Sun ----
// beside (ui.js): null, or { w: a world of its own with only the two, small, large (its bodies), was: the eye as it was, t: of the opening, null when over }.
// The real world stands still meanwhile and is not touched. The Sun is always on the side, wherever one looks from.
const many = ([k, word]) => +k.toPrecision(2) === 1 ? word : NUMBERS.format(+k.toPrecision(2)) + ' ' + word + 'a';
const SUN = startScene('aurinko').bodies[0], times = k => k >= 9.5e5 ? many(k >= 9.5e8 ? [k / 1e9, 'miljardi'] : [k / 1e6, 'miljoona']) : NUMBERS.format(+k.toPrecision(k < 1000 ? 2 : 1));
const comparable = b => !!b && b.kind === 'star' && (b.name !== SUN.name || Math.abs(b.r / SUN.r - 1) > 0.01);
function compare(b) {
  const w = newWorld('tyhja'), star = { ...b, id: 1, parent: 0, x: 0, y: 0, z: 0 }, sun = { ...SUN, id: 2, parent: 0 }, k = b.r / SUN.r, same = Math.abs(k - 1) < 0.05; w.bodies = [star, sun]; w.bare = true;
  const own = b.name === SUN.name ? 'Oma Aurinkosi' : b.name; star.name = own; guide = '';
  beside = { w, small: k < 1 ? star : sun, large: k < 1 ? sun : star, was: { ...look }, t: 0 };
  $('kumpi').textContent = same ? own + ' on Auringon kokoinen' : k > 1 ? own + ' on ' + times(k) + ' kertaa Auringon levyinen' : 'Aurinko on ' + times(1 / k) + ' kertaa niin leveä kuin ' + own;
  const fits = Math.max(k, 1 / k) ** 3 * (b.flat || 1) ** Math.sign(k - 1); $('mahtuu').textContent = same ? '' : fits < 2 ? 'Kokoero on pieni.' : (k > 1 ? 'Sen sisään mahtuisi ' + times(fits) + ' Aurinkoa.' : 'Auringon sisään mahtuisi ' + times(fits) + ' tällaista tähteä.');
  document.body.className = 'vertaa'; look.turn = null; look.dist = look.to = beside.small.r * 4; placeBoth(); sfx('suhahdus', 0.3, 0.6); awake = 2;
}
function endCompare() { const { was } = beside; beside = null; Object.assign(look, was); document.body.className = ''; awake = 2; card(true); }
// How far off both fit into what the panel leaves free.
function bothFit() {
  const { small, large } = beside, panel = W > H ? 0 : $('vertailu').offsetHeight + 110, side = W > H ? $('ala').offsetWidth : 0, scale = H / 2 / Math.tan((W > H ? 42 : 58) * TAU / 720);
  return Math.max((large.r * 1.15 + small.r) * 1.2 * scale / ((W - side) / 2), large.r * 1.35 * scale / ((H - panel) / 2));
}
// The eye looks at the small one when it is near, and at the middle of both when they fit in.
function placeBoth() {
  const { w, small, large } = beside, [star, sun] = w.bodies, apart = large.r * 1.15 + small.r, x = Math.cos(look.yaw), z = -Math.sin(look.yaw); sun.x = star.x + x * apart; sun.z = star.z + z * apart;
  const full = bothFit(), near = small.r * 4, k = clamp((look.dist - near) / Math.max(full - near, 1e-9), 0, 1), edge = (large.r + small.r + apart) / 2 - small.r, way = small === sun ? -1 : 1;
  look.x = small.x + x * edge * k * way; look.y = 0; look.z = small.z + z * edge * k * way;
}
function besideFrame(dt) {
  const b = beside, full = bothFit(), ease = 1 - Math.exp(-dt * 7);
  if (b.t == null && b.full) look.to *= full / b.full;   // the phone was turned: as much is in sight as before
  b.full = full;
  if (b.t != null) {   // from the small one out to both, by even powers of ten
    const near = b.small.r * 4, long = 1.5 + Math.log10(Math.max(full / near, 1)) * 1.2; b.t += dt / long; const k = clamp(b.t, 0, 1); look.dist = look.to = near * (full / near) ** (k * k * (3 - 2 * k)); if (k === 1) b.t = null;
  } else { look.to = clamp(look.to, b.small.r * 2.7, full * 3); look.dist *= (look.to / look.dist) ** ease; }
  const panel = W > H ? 0 : $('vertailu').offsetHeight, side = W > H ? $('ala').offsetWidth : 0; look.up += (panel / 2 - look.up) * ease; look.side += (side / 2 - look.side) * ease;
  placeBoth(); G3D.draw(b.w, look, dt, clock, null);
  cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.clearRect(0, 0, W, H); if (G3D.lost()) return;
  for (const o of b.w.bodies) {
    const p = G3D.project(o.x, o.y, o.z); if (!p) continue; const r = p[2] * o.r; if (r > W) continue;
    if (r < 6) { cx.strokeStyle = '#ffd45e'; cx.lineWidth = 2; cx.beginPath(); cx.arc(p[0], p[1], 13, 0, TAU); cx.stroke(); }
    cx.font = '600 14px system-ui,sans-serif'; const wide = cx.measureText(o.name).width / 2 + 8; const x = clamp(p[0], wide, W - wide), y = p[1] + Math.max(r * (o.flat || 1) + 20, 30); cx.lineWidth = 4; cx.lineJoin = 'round'; cx.textAlign = 'center'; cx.strokeStyle = 'rgba(8,12,24,.85)'; cx.strokeText(o.name, x, y); text(o.name, x, y, 14, '#ffd45e');
  }
}
$('vertaa').onclick = () => { const b = byId(world, picked); if (comparable(b)) compare(b); };
$('vertailukiinni').onclick = () => { if (beside) endCompare(); };
