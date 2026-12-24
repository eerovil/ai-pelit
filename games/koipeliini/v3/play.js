const el = id => document.getElementById(id);
const stateKey = 'ai-pelit:koipeliini:state1';
let record = 0, fastest = 0, runner = startPose(), paused = false;
let access = 'waiting', snapshot, generation = 0, release;
function validRound(s) {
  if (!s || s.mode !== 'run' || ![s.time,s.x,s.best,s.bend,s.swing,s.spin,s.lean].every(Number.isFinite))
    return false;
  return s.time >= 0 && s.time < 1e9 && s.best >= Math.max(0,s.x) && s.best < 20 &&
    s.best <= record && Math.max(Math.abs(s.x),s.best) <= s.time*20 &&
    s.bend >= .04 && s.bend <= 2.85 && Math.abs(s.swing) <= .78 &&
    Math.abs(s.spin) <= 6 && Math.abs(s.lean) < 2 && pose(s).clearance > 0 &&
    Math.abs(s.stance) === 1 && typeof s.stance === 'number' &&
    typeof s.lifted === 'boolean' && (s.lifted ? s.bend > .78 : s.bend <= .94);
}

function decode(raw) {
  if (raw === null) return {};
  const data = JSON.parse(raw);
  if (!data || data.version !== 1) throw Error('Unknown save');
  return data;
}

function mergeRecords(data) {
  if (Number.isFinite(data.fastest) && data.fastest > 0)
    fastest = fastest ? Math.min(fastest,data.fastest) : data.fastest;
  if (Number.isFinite(data.record) && data.record >= 0 && data.record < 20)
    record = Math.max(record,data.record);
  if (fastest) record = 20;
}

// Publish a terminal result and clear its checkpoint in one replacement.
function checkpoint() {
  if (access !== 'active') return;
  try {
    let round = runner.mode === 'run' ? runner : null;
    if (!navigator.locks) {
      const current = localStorage.getItem(stateKey);
      if (current !== snapshot) {
        const data = decode(current);
        mergeRecords(data);
        round = data.round ?? null;
        access = 'memory';
      }
    }
    snapshot = JSON.stringify({version:1,record,fastest,round});
    localStorage.setItem(stateKey,snapshot);
  } catch { access = 'memory'; }
}

function openSave(owned) {
  access = owned ? 'active' : 'memory';
  try {
    const raw = localStorage.getItem(stateKey);
    if (raw !== snapshot) {
      const data = decode(raw);
      mergeRecords(data);
      runner = validRound(data.round) ? data.round : startPose();
      paused = runner.mode === 'run';
      remaining = 0;
      snapshot = raw;
    }
  } catch { access = 'memory'; }
  render();
}

// Only the visible owner can write. A contending tab stays in memory for
// its lifetime so its old runner can never replace a newer finish.
function acquire() {
  if (document.hidden || access === 'memory' || access === 'active' || access === 'opening') return;
  const ticket = ++generation;
  access = 'opening';
  if (!navigator.locks) return openSave(true);
  navigator.locks.request(stateKey,{ifAvailable:true},lock => {
    if (ticket !== generation) return;
    openSave(!!lock);
    if (access === 'active') return new Promise(resolve => { release = resolve; });
  }).catch(() => { if (ticket === generation) openSave(false); });
}
function relinquish(event) {
  suspend(event);
  generation++;
  if (access !== 'memory') access = 'waiting';
  if (release) release();
  release = null;
}
let last = 0, remaining = 0, frame = 0;
const fingers = new Map();
const held = id => Array.from(fingers.values()).includes(id);
const number = n => n.toFixed(2).replace('.',',');
const metres = n => number(n < 20 ? Math.min(n,19.99) : n);
const records = () => 'Ennätys '+metres(record)+' m'+(fastest ? ' · '+number(fastest)+' s' : '');

function render() {
  const s = runner;
  const over = s.mode === 'won' || s.mode === 'fell';
  el('meters').textContent = metres(s.x)+' / 20 m';
  el('clock').textContent = number(s.time)+' s';
  el('intro').hidden = s.mode !== 'ready' && !paused;
  el('records').textContent = paused ? 'Jatka painamalla nappia' : records();
  el('result').hidden = !over;
  if (over) {
    document.querySelector('h2').textContent = s.mode==='won' ? 'Maalissa!' : 'Kupsis!';
    document.querySelector('#result p').textContent = records();
  }
  const foot = held('red') - held('blue');
  const next = s.stance === 1 ? 'blue' : 'red';
  const ready = s.bend >= 1.2 && s.swing*foot > .26;
  el('hint').textContent = over ? 'Paras matka tällä yrityksellä '+metres(s.best)+' m' :
    paused ? 'Jatka painamalla jalkaa' :
    fingers.size && !foot ? 'Paina vain yhtä jalkaa kerrallaan' :
    foot ? (ready ? 'Päästä irti – jalka maahan!' : 'Pidä pohjassa – jalka nousee') :
    s.lifted ? 'Jalka laskeutuu…' :
    s.mode === 'ready' ? 'Pidä nappia pohjassa ja päästä irti.' : 'Vaihda jalkaa!';
  for (const b of document.querySelectorAll('section button')) {
    const prompt = !over && !fingers.size && !s.lifted && b.id === next;
    b.classList.toggle('next',prompt);
    b.querySelector('small').textContent = held(b.id) ? (ready ? 'Päästä irti' : 'Pidä') :
      prompt ? 'Paina tästä' : '';
    b.classList.toggle('held', held(b.id));
    b.disabled = over || !['active','memory'].includes(access);
  }
  el('warning').hidden = access !== 'memory';
  draw(s);
}

function advance(now) {
  if (runner.mode !== 'run' || paused || now < last) return;
  remaining += (now-last)/1000;
  last = now;
  const foot = held('red') - held('blue');
  const old = runner.time;
  while (remaining >= dt && runner.mode === 'run') {
    const {stance, lifted} = runner;
    step(runner, foot);
    if (lifted && !runner.lifted) window.AiPelitTausta?.effect('plant');
    else if (runner.stance !== stance) window.AiPelitTausta?.effect('shift');
    if (!lifted && runner.lifted) window.AiPelitTausta?.effect('lift');
    remaining -= dt;
  }
  const improved = runner.best > record;
  if (improved) record = runner.best;
  if (runner.mode !== 'run') {
    if (runner.mode === 'fell') window.AiPelitTausta?.effect();
    if (runner.mode === 'won' && (!fastest || runner.time < fastest)) {
      fastest = runner.time;
    }
    fingers.clear();
  }
  if (improved || runner.mode !== 'run' || Math.floor(old*4) !== Math.floor(runner.time*4)) checkpoint();
}

function tick(now) {
  frame = 0;
  advance(now);
  render();
  if (runner.mode === 'run' && !paused) frame = requestAnimationFrame(tick);
}

function touch(e) {
  e.preventDefault();
  advance(e.timeStamp);
  if (e.type === 'pointerdown' && ['ready','run'].includes(runner.mode)) {
    if (runner.mode === 'ready' || paused) {
      runner.mode = 'run';
      paused = false;
      last = e.timeStamp;
      checkpoint();
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId,e.currentTarget.id);
    if (!frame) frame = requestAnimationFrame(tick);
  } else fingers.delete(e.pointerId);
  render();
}
for (const b of document.querySelectorAll('section button')) {
  for (const event of ['pointerdown','pointerup','pointercancel','lostpointercapture'])
    b.addEventListener(event,touch);
  b.oncontextmenu = e => e.preventDefault();
}
el('retry').onclick = () => {
  runner = startPose();
  remaining = 0;
  render();
};
function suspend(event) {
  if (runner.mode !== 'run' || paused) return;
  advance(event.timeStamp);
  fingers.clear();
  paused = runner.mode === 'run';
  if (paused) checkpoint();
  render();
}
addEventListener('blur',suspend);
addEventListener('pagehide',relinquish);
addEventListener('pageshow',acquire);
document.addEventListener('visibilitychange',e => document.hidden ? relinquish(e) : acquire());
addEventListener('resize',render);
new ResizeObserver(render).observe(el('view'));
render();
acquire();
