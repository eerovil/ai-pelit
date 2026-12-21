const el = id => document.getElementById(id);
const prefix = 'ai-pelit:koipeliini:';
function read(key) {
  try { return JSON.parse(localStorage.getItem(prefix+key)); } catch { return null; }
}
function save(key, value) {
  try { localStorage.setItem(prefix+key, JSON.stringify(value)); } catch {}
}
let record = Number(read('distance')) || 0;
let fastest = Number(read('time')) || 0;
let runner = read('round1');
if (!runner || runner.mode !== 'run' ||
    !Object.keys(startPose()).every(k => typeof runner[k] === typeof startPose()[k])) runner = startPose();
let paused = runner.mode === 'run';
let last = 0, remaining = 0, frame = 0;
const fingers = new Map();
const held = id => Array.from(fingers.values()).includes(id);
const number = n => n.toFixed(2).replace('.',',');
const records = () => 'Ennätys '+number(record)+' m'+(fastest ? ' · '+number(fastest)+' s' : '');

function render() {
  const s = runner;
  const over = s.mode === 'won' || s.mode === 'fell';
  el('meters').textContent = number(s.x)+' / 20 m';
  el('clock').textContent = number(s.time)+' s';
  el('intro').hidden = s.mode !== 'ready' && !paused;
  el('records').textContent = paused ? 'Jatka painamalla nappia' : records();
  el('result').hidden = !over;
  if (over) {
    document.querySelector('h2').textContent = s.mode==='won' ? 'Maalissa!' : 'Kupsis!';
    document.querySelector('#result p').textContent = records();
  }
  const next = s.stance === 1 ? 'Sininen' : 'Oranssi';
  el('hint').textContent = over ? 'Paras matka tällä yrityksellä '+number(s.best)+' m' :
    s.mode === 'ready' ? 'Aloita painamalla Sininen eteen ja Koukista.' :
    s.lifted ? 'Pidä reisi pohjassa ja ojenna polvet.' : next+' eteen ja polvet koukkuun!';
  for (const b of document.querySelectorAll('section button')) {
    b.classList.toggle('held', held(b.id));
    b.disabled = over;
  }
  draw(s);
}

function advance(now) {
  if (runner.mode !== 'run' || paused || now < last) return;
  remaining += (now-last)/1000;
  last = now;
  const hips = held('red') - held('blue');
  const knees = held('bend') - held('extend');
  const old = runner.time;
  while (remaining >= dt && runner.mode === 'run') {
    step(runner, hips, knees);
    remaining -= dt;
  }
  if (runner.best > record) {
    record = runner.best;
    save('distance',record);
  }
  if (runner.mode !== 'run') {
    if (runner.mode === 'won' && (!fastest || runner.time < fastest)) {
      fastest = runner.time;
      save('time',fastest);
    }
    fingers.clear();
    save('round1',null);
  } else if (Math.floor(old*4) !== Math.floor(runner.time*4)) save('round1',runner);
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
      save('round1',runner);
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
function suspend() {
  if (runner.mode !== 'run') return;
  fingers.clear();
  paused = true;
  save('round1',runner);
  render();
}
addEventListener('pagehide',suspend);
document.addEventListener('visibilitychange',() => { if (document.hidden) suspend(); });
addEventListener('resize',render);
new ResizeObserver(render).observe(el('view'));
render();
