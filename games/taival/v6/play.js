'use strict';

function playOpening(engine, reader, art, checkpoint, presence, t) {
  const walk = el('walk'), panel = el('panel'), combat = el('combat'), world = el('world');
  const speech = el('speech'), choices = el('choices'), letters = el('letters');
  let scene = reader.inspect(), shown, action, error, last = 0, budget = 0, ticks = 0;
  const controls = backupControls(engine), roam = freeWalk(engine);
  let backup = false, quiet = 0, forced = 0, seen;
  let idle = 0, release = false, stable = 0, version = 0;
  const stick = walkingStick(el('stick'), () => {
    idle = 0;
    return scene.free && !error;
  }, () => { idle = 0; });

  function cancel() {
    action = null;
    stick.reset();
    controls.reset();
    last = budget = 0;
    version++;
    shown = null;
  }

  function save() {
    if (!error) checkpoint(engine);
  }

  let left = false;
  function leave() {
    cancel();
    if (!left) save();
    left = true;
  }
  window.addEventListener('pagehide',leave);
  window.addEventListener('blur',cancel);
  window.addEventListener('resize',cancel);
  document.addEventListener('visibilitychange',() => {
    if (document.hidden) leave();
    else { left = false; cancel(); }
  });

  el('save').onclick = save;
  el('talk').onclick = () => {
    if (!error && !document.hidden && scene.free && !action) {
      idle = 0;
      stick.reset();
      action = { prompt:undefined, key:'a', attempts:0 };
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
    if (scene.strange && !backup && !error) return;
    el('backup').hidden = !backup;
    world.hidden = backup || !scene.field;
    combat.hidden = backup || !scene.battle;
    walk.hidden = backup || !scene.free || !!error;
    if (backup) {
      panel.hidden = true;
      el('place').textContent = t('Alkuperäinen näkymä','Original screen');
      presence(null);
      controls.draw();
      return;
    }
    if (scene.battle && !error) {
      fighter('hero',0);
      fighter('enemy',1);
    }
    if (scene.field && !error) art.draw({ ...scene, point:roam.view() },now,presence(scene));
    else presence(null);
    const prompt = stable >= 2 ? scene.prompt : null;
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
      case 'level': {
        const names = t(['HP','Hyökkäys','Puolustus','Nopeus','Erik.hyök.','Erik.puol.'],
          ['HP','Attack','Defense','Speed','Sp. Atk','Sp. Def']);
        const start = scene.page === 6 ? 0 : 3;
        speech.textContent = t('Taso nousi!','Level up!')+'\n'+names.slice(start,start+3)
          .map((label,i) => label+' '+scene.stats[start+i]).join(' · ');
        button(t('Jatka','Continue'),{key:'a'},choices,true);
        break;
      }
      case 'action':
        speech.textContent = t('Mitä teet?','What will you do?');
        labels = [t('Taistele','Fight'),t('Reppu','Bag'),t('Joukkue','Team'),t('Pakene','Run')];
        break;
      case 'moves':
        speech.textContent = t('Valitse liike','Choose a move');
        labels = reader.fighter(0).moves.map(move => move.name+' · '+move.pp);
        break;
      case 'pc':
        labels = [t('Tavarasäilö','Item storage'),t('Posti','Mail'),t('Sammuta','Turn off')];
        break;
      case 'storage':
        labels = [t('Nosta','Withdraw'),t('Talleta','Deposit'),t('Peruuta','Cancel')];
        break;
      case 'items':
      case 'bag':
        speech.textContent = prompt === 'items' ? t('Tavarasäilö','Item storage') : t('Reppu','Bag');
        if (scene.potion) button(t('Lääke','Potion'),{key:'a'});
        break;
      case 'withdraw': button(t('Nosta','Withdraw'),{key:'a'}); break;
      case 'use': button(t('Käytä','Use'),{key:'a'}); break;
      case 'party':
        speech.textContent = t('Joukkue','Team')+' · '+reader.fighter(0).name;
        if (scene.healing) button(t('Hoida','Heal'),{key:'a'});
        break;
    }
    labels?.forEach((label,index) => button(label,{index},choices,index === scene.cursor));
    if (['moves','bag','party','items','use','withdraw'].includes(prompt)) button(t('Takaisin','Back'),{key:'b'});
  }

  function switchBackup(on) {
    backup = on;
    quiet = 0;
    cancel();
  }

  // Measured on the real file: unlisted screens in passing last up to 27 steps, quiet scenes up to 422.
  const patience = () => scene.waits ? 4 : scene.strange ? 30 : 600;

  function watch(drawn) {
    const now = scene.strange+'|'+scene.message;
    const known = scene.free || scene.result || scene.advance;
    if (forced) forced--;
    else if (backup && (known || (scene.prompt && stable >= 2))) switchBackup(false);
    if (known || scene.prompt || now !== seen) quiet = 0;
    else if (++quiet > patience() && drawn && !backup) switchBackup(true);
    seen = now;
  }

  function phoneKey() {
    if (scene.result) return false;
    const still = roam.still();
    if (scene.free && scene.stationary && still && !action) {
      if (++idle >= 299) return false;
    } else idle = 0;
    if (scene.prompt && stable >= 2 && !action && !release) return false;
    if (release) {
      release = false;
      return null;
    }
    if (action && (!scene.free || (still && scene.stationary))) {
      const key = nextKey(scene);
      release = !!key;
      return key;
    }
    return scene.advance && ticks%8 === 2 ? 'a' : roam.key();
  }

  function advance() {
    scene = reader.inspect();
    const key = backup ? controls.key() : phoneKey();
    if (key === false) return false;
    const before = scene, draw = backup || quiet >= patience();
    engine.tick(key,draw);
    ticks++;
    scene = reader.inspect();
    roam.follow(scene);
    stable = scene.prompt && scene.prompt === before.prompt && !key ? stable+1 : 0;
    if (scene.result || (stable === 2 && !action && ['yes','gender','rival','action'].includes(scene.prompt))) save();
    watch(draw);
    return true;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    if (error) return display(now);
    try {
      budget = Math.min(100,budget+(last ? now-last : 17));
      last = now;
      const start = performance.now();
      while (budget >= 16.742 || (scene.fast && !backup)) {
        budget = scene.fast && !backup ? 0 : budget-16.742;
        roam.move(backup ? null : stick.direction(scene.free));
        if (!advance()) {
          budget = 0;
          break;
        }
        if (!backup && roam.behind()) advance(); // a slant is more squares than the straight way
        if (!backup && roam.crossing()) advance();
        if (performance.now()-start > 13) break;
      }
    } catch (e) {
      switchBackup(false);
      error = true;
    }
    try { display(now); }
    catch { // the phone cannot draw this place: look again after a second
      switchBackup(true);
      forced = 60;
      advance(); // draws the picture this shows
      display(now);
    }
  }
  requestAnimationFrame(frame);
}
