'use strict';
// The menu, the knob and the clock.
const $ = id => document.getElementById(id), SND = window.AiPelitAanet;
if (SND) SND.load(['kupla', 'naksu', 'suhahdus']);
const sound = (name, vol, rate = 1) => { if (SND) SND.play(name, { vol, rate }); };
let topic = null, S = null, knob = 0, slow = false, trail = { m: null, path: [] }, last = 0, said = '', frames = 0;

for (const a of AIHEET) {
  const b = document.createElement('button');
  b.dataset.id = a.id;
  b.innerHTML = `<i>${a.emoji}</i><b>${a.nimi}</b><span>${a.kysymys}</span>`;
  b.onclick = () => { openTopic(a.id); sound('naksu', 0.3); };
  $('kortit').append(b);
}
drawMolecule(fit($('malli'), 84, 84), 'w', 38, 42, 0, 2.5);

function openTopic(id) {
  topic = AIHEET.find(a => a.id === id);
  const [name, min, max, start] = topic.saadin;
  $('valikko').hidden = true; $('nakyma').hidden = false;
  $('otsikko').textContent = topic.nimi; $('saadinnimi').textContent = name;
  $('saadin').min = min; $('saadin').max = max; $('saadin').value = start;
  $('selite').replaceChildren(...topic.selite.map(([k, text]) => {
    const s = document.createElement('span'), c = document.createElement('canvas');
    drawMolecule(fit(c, 24, 24), k, 12, 12, k === 'w' ? Math.PI / 2 : 0, k === 'co2' ? 0.46 : 0.6);
    s.append(c, text); return s;
  }));
  restart();
}

function restart() {
  S = topic.id === 'palaa' ? newFire() : newWater(topic.id);
  knob = +$('saadin').value; trail = { m: null, path: [] }; said = '';
  show();
}

function toMenu() { topic = S = null; $('nakyma').hidden = true; $('valikko').hidden = false; }

function act() {
  if (topic.id === 'palaa') { spark(S); sound('suhahdus', 0.3, 1.3); show(); } else { restart(); sound('naksu', 0.3); }
}

function step(dt) {
  if (!S) return;
  const popped = S.popped, burned = S.burned;
  if (topic.id === 'palaa') stepFire(S, knob, dt); else stepWater(S, knob, dt);
  if (S.popped !== popped) sound('kupla', 0.25, rnd(0.8, 1.2));
  if (S.burned !== burned) sound('suhahdus', 0.08, 0.8);
  // The followed molecule keeps a tail; one that burned or flew away is let go.
  if (trail.m && !S.mols.includes(trail.m)) trail = { m: null, path: [] };
  if (trail.m) {
    const p = trail.path, q = p[p.length - 1];
    if (q && Math.hypot(q[0] - trail.m.x, q[1] - trail.m.y) > 60) p.length = 0;   // came in again elsewhere
    p.push([trail.m.x, trail.m.y]); if (p.length > 90) p.shift();
  }
}

// Text and buttons, written only when they change.
function show() {
  const text = topic.teksti(S, knob);
  if (text !== said) $('teksti').textContent = said = text;
  const v = topic.id === 'kiehuu' ? `${knob} % · vesi ${Math.floor(S.T + 0.1)} °C` : String(knob).replace('-', '−') + topic.saadin[4];
  if ($('arvo').textContent !== v) $('arvo').textContent = v;
  const empty = topic.id === 'palaa' ? S.heat <= LIT : !S.mols.some(m => m.s !== 'g') && topic.id !== 'tiivistyy' || topic.id === 'suola' && !count(S, 'c');
  const b = topic.toiminto || 'Alusta';
  if ($('toiminto').textContent !== b) $('toiminto').textContent = b;
  $('toiminto').classList.toggle('kutsu', empty);
}

function draw(now) {
  const box = $('simlaatikko'), side = Math.floor(Math.min(box.clientWidth, box.clientHeight));
  if (side < 20) return;
  if ($('sim').style.width !== side + 'px') $('sim').style.width = $('sim').style.height = side + 'px';
  S.knob = knob;
  drawWorld($('sim'), side, S, trail);
  if (frames++ % 3 === 0) { drawReal($('tosi'), S, now / 1000); show(); }
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (S) { if (dt > 0) step(slow ? dt / 4 : dt); draw(now); }
  requestAnimationFrame(frame);
}

$('saadin').oninput = () => { knob = +$('saadin').value; show(); };
$('toiminto').onclick = act;
$('listaan').onclick = () => { toMenu(); sound('naksu', 0.3); };
$('hidas').onclick = () => { slow = !slow; $('hidas').setAttribute('aria-pressed', slow); };
// A tap on a molecule follows it with a yellow tail; a tap beside them lets go.
$('sim').addEventListener('pointerdown', e => {
  const r = $('sim').getBoundingClientRect(), x = (e.clientX - r.x) * W / r.width, y = (e.clientY - r.y) * W / r.height;
  const m = S.mols.map(o => [Math.hypot(o.x - x, o.y - y), o]).sort((a, b) => a[0] - b[0])[0];
  trail = { m: m && m[0] < 28 ? m[1] : null, path: [] };
});
requestAnimationFrame(frame);
