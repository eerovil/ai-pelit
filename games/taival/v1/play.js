'use strict';

function playOpening(engine, reader, art, checkpoint, presence, t) {
  const walk = el('walk'), panel = el('panel'), combat = el('combat'), world = el('world');
  const speech = el('speech'), choices = el('choices'), letters = el('letters');
  let scene = reader.inspect(), shown, action, error, last = 0, budget = 0, ticks = 0;
  let idle = 0, waiting = 0, release = false, stable = 0, version = 0;
  const stick = walkingStick(el('stick'), () => {
    idle = 0;
    return scene.free && !error;
  }, () => { idle = 0; });

  function cancel() {
    action = null;
    stick.reset();
    last = budget = 0;
    version++;
    shown = null;
  }

  function save() {
    if (!error) checkpoint(engine);
  }

  function leave() {
    cancel();
    save();
  }
  window.addEventListener('blur',cancel);
  window.addEventListener('resize',cancel);
  document.addEventListener('visibilitychange',() => {
    if (document.hidden) leave();
    else cancel();
  });

  el('save').onclick = save;
  el('talk').onclick = () => {
    if (scene.free && scene.stationary && !action) {
      idle = 0;
      stick.reset();
      action = { prompt:undefined, key:'a' };
    }
  };

  function button(label, command, target = choices, primary = false) {
    const id = version;
    const element = document.createElement('button');
    element.textContent = label;
    if (primary) element.className = 'primary';
    element.onclick = () => {
      if (id !== version || action || document.hidden) return;
      if (typeof command === 'function') return command();
      action = { prompt:scene.prompt, ...command, attempts:0 };
      version++;
      shown = null;
    };
    target.appendChild(element);
  }

  function nextKey(s) {
    if (!action) return null;
    const { prompt,index,key } = action;
    if (s.prompt !== prompt || (!prompt && !s.free) || ++action.attempts > 20) {
      action = null;
      return null;
    }
    if (action.expected) {
      const expected = action.expected;
      if (Object.keys(expected).some(k => expected[k] !== s[k])) {
        action = null;
        return null;
      }
    }
    if (prompt === 'name' && index !== undefined) {
      const x = index%s.cols, y = Math.floor(index/s.cols);
      if (s.x !== x) {
        const d = Math.sign(x-s.x);
        action.expected = { x:s.x+d, page:s.page };
        return d>0 ? 'right' : 'left';
      }
      if (s.y !== y) {
        const d = Math.sign(y-s.y);
        action.expected = { x,y:s.y+d,page:s.page };
        return d>0 ? 'down' : 'up';
      }
    } else if (prompt === 'name' && key === 'start' && (s.x !== s.cols || s.y !== 2)) {
      action.expected = { x:s.cols,y:2 };
      return 'start';
    } else if (index !== undefined && s.cursor !== index) {
      const grid = prompt === 'action' || prompt === 'moves';
      const horizontal = grid && ((s.cursor^index)&1);
      const delta = Math.sign(index-s.cursor);
      action.expected = { cursor:grid ? s.cursor^(horizontal ? 1 : 2) : s.cursor+delta };
      if (horizontal) return index&1 ? 'right' : 'left';
      return delta>0 ? 'down' : 'up';
    }
    action = null;
    return key === 'start' ? 'a' : key || 'a';
  }

  function fighter(id, i) {
    const node = el(id), mon = reader.fighter(i);
    if (!mon) {
      node.replaceChildren();
      return;
    }
    const signature = [mon.species,mon.level,mon.hp,mon.max,mon.name].join('/');
    if (node.dataset.signature === signature && node.childElementCount) return;
    node.dataset.signature = signature;
    const stats = document.createElement('div'), health = document.createElement('meter');
    health.max = mon.max;
    health.value = mon.hp;
    stats.append(mon.name+' · '+mon.level,health,mon.hp+' / '+mon.max);
    if (Number(node.dataset.hp)>mon.hp) node.animate([{transform:'translateX(7px)',filter:'brightness(2)'},{}],260);
    node.dataset.hp = mon.hp;
    node.replaceChildren(stats,art.creature(mon.species,!i));
  }

  function display(now) {
    world.hidden = !scene.field;
    combat.hidden = !scene.battle;
    walk.hidden = !scene.free || !!error;
    if (scene.battle && !error) {
      fighter('hero',0);
      fighter('enemy',1);
    }
    if (scene.field && !error) art.draw(scene,now,presence(scene));
    else presence(null);
    const prompt = scene.prompt;
    const signature = [prompt,scene.result,scene.field,scene.battle,scene.map,scene.picture,
      scene.message,scene.name,scene.page,scene.cursor,error,!!action].join('|');
    if (signature === shown) return;
    shown = signature;
    version++;
    el('place').textContent = scene.battle ? t('Ottelu','Battle') :
      scene.field ? (scene.group === 3 ? t('Kotikylä','Home town') :
        scene.map === 3 ? t('Laboratorio','Lab') : t('Kylässä','Indoors')) : 'Taival';
    panel.hidden = !error && !prompt && !scene.result && !scene.message && !!(scene.field || scene.battle);
    letters.replaceChildren();
    choices.replaceChildren();
    el('portrait').replaceChildren();
    speech.textContent = scene.message || '';
    if (error) {
      speech.textContent = t('Peli pysähtyi tuntemattomaan kohtaan. Tallennus on turvassa.',
        'Game paused at an unfamiliar screen. Your save is safe.');
      button(t('Tarkista uudelleen','Check again'),() => {
        error = null;
        waiting = 0;
        cancel();
      });
      return;
    }
    if (scene.result) {
      speech.textContent = (scene.result === 1 ? t('Voitit!','You won!') : t('Hävisit ottelun.','You lost the battle.'))+
        t(' Kokeilu päättyy tähän.',' This is the end of the trial.');
      button(t('Tallenna','Save'),save);
      return;
    }
    if (scene.picture) el('portrait').append(art.creature(scene.picture));
    if (!prompt) {
      if (!speech.textContent) speech.textContent = t('Matka alkaa…','The journey begins…');
      return;
    }
    if (action) return;
    let labels;
    switch (prompt) {
      case 'continue': button(t('Jatka','Continue'),{key:'a'},choices,true); break;
      case 'yes': labels = [t('Kyllä','Yes'),t('Ei','No')]; break;
      case 'gender': labels = [t('Poika','Boy'),t('Tyttö','Girl')]; break;
      case 'rival': labels = [t('Oma nimi','Custom name'),...scene.names]; break;
      case 'name':
        speech.textContent = t('Nimi','Name')+' · '+(scene.name || '＿');
        letters.style.gridTemplateColumns = 'repeat('+scene.cols+',1fr)';
        scene.letters.forEach((c,index) => button(c.trim() || '␣',{index},letters));
        button(['ABC','abc','123'][scene.page],{key:'select'});
        button(t('Poista','Erase'),{key:'b'});
        button(t('Valmis','Done'),{key:'start'},choices,true);
        break;
      case 'action':
        speech.textContent = t('Mitä teet?','What will you do?');
        labels = [t('Taistele','Fight'),t('Reppu','Bag'),t('Joukkue','Team'),t('Pakene','Run')];
        break;
      case 'moves':
        speech.textContent = t('Valitse liike','Choose a move');
        labels = reader.fighter(0).moves.map(move => move.name+' · '+move.pp);
        break;
      case 'bag': speech.textContent = t('Reppu','Bag'); break;
      case 'party': speech.textContent = t('Joukkue','Team'); break;
    }
    labels?.forEach((label,index) => button(label,{index},choices,index === scene.cursor));
    if (['moves','bag','party'].includes(prompt)) button(t('Takaisin','Back'),{key:'b'});
  }

  function advance() {
    scene = reader.inspect();
    const direction = stick.direction(scene);
    if (scene.result) return false;
    if (scene.free && scene.stationary && !direction && !action) {
      if (++idle >= 299) return false;
    } else idle = 0;
    if (scene.prompt && stable >= 2 && !action && !release) return false;
    let key = null;
    if (release) release = false;
    else if (action) {
      key = nextKey(scene);
      release = !!key;
    } else if (scene.advance && ticks%8 === 2) key = 'a';
    else if (direction) key = direction;
    if (scene.prompt || scene.free) waiting = 0;
    else if (++waiting > 3600) throw Error('wait');
    const before = scene;
    engine.tick(key);
    ticks++;
    scene = reader.inspect();
    stable = scene.prompt && scene.prompt === before.prompt && !key ? stable+1 : 0;
    if (scene.result || (stable === 2 && !action && scene.prompt !== 'name')) save();
    return true;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || error && shown) return;
    try {
      budget = Math.min(100,budget+(last ? now-last : 17));
      last = now;
      const start = performance.now();
      while (budget >= 16.742 || scene.advance) {
        if (!advance()) {
          budget = 0;
          break;
        }
        if (!scene.advance) budget -= 16.742;
        if (performance.now()-start > 13) break;
      }
      display(now);
    } catch (e) {
      cancel();
      error = true;
      display(now);
    }
  }
  requestAnimationFrame(frame);
}
