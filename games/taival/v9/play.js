'use strict';

function playOpening(engine, reader, art, checkpoint, presence, t, sound) {
  const walk = el('walk'), panel = el('panel'), combat = el('combat'), world = el('world');
  const speech = el('speech'), slots = [...el('choices').children];
  const cells = Array.from({ length:32 },() => el('letters').appendChild(document.createElement('button')));
  let scene = reader.inspect(), shown, action, error, last = 0, budget = 0, ticks = 0;
  const controls = backupControls(engine), roam = freeWalk(engine);
  let backup = false, redraw = false, quiet = 0, forced = 0, seen;
  let idle = 0, release = false, stable = 0;
  let queue = [], viewed = false, card = false;
  const stick = walkingStick(el('stick'), () => {
    idle = 0;
    if (scene.free) action = null; // walking on drops a Tutki that still waits for the character to stop
    return scene.free && !error;
  }, () => { idle = 0; });

  function cancel() {
    action = null;
    stick.reset();
    controls.reset();
    last = budget = 0;
    queue = [];
    offer();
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

  // The card's buttons are always the same ones in the same places. One without a command is an empty place.
  function set(button, [label, command, icon = ''] = []) {
    const meaning = command ? label+JSON.stringify(command) : '';
    if (button.meaning === meaning) return;
    button.meaning = meaning;
    button.order = command;
    button.turn = (button.turn || 0)+1;
    if (command) {
      button.textContent = label;
      button.dataset.icon = icon;
    }
    button.classList.toggle('off',!command);
    button.setAttribute('aria-disabled',!command);
  }

  function offer({ options = [], back, next, page, keys = [] } = {}) {
    slots.forEach((button,i) => set(button,options[i]));
    cells.forEach((button,i) => set(button,keys[i]));
    set(el('back'),back);
    set(el('next'),next);
    set(el('page'),page);
  }

  for (const button of [...slots,...cells,el('back'),el('next'),el('page')]) {
    let began;
    button.onpointerdown = () => { began = button.turn; };
    // A tap counts only if the button has meant the same thing since the finger came down.
    button.onclick = () => {
      const same = began === undefined || began === button.turn;
      began = undefined;
      if (same && button.order && !document.hidden) press(button.order);
    };
  }

  function press(command) {
    if (typeof command === 'function') return command();
    queue.push({ prompt:scene.prompt, ...command, attempts:0 });
    if (busy()) offer();
    shown = null;
  }

  // Letters can be typed ahead. Any other press closes the buttons until the game has taken it.
  const busy = () => [action,...queue].some(a => a && (a.prompt !== 'name' || ['select','start'].includes(a.key)));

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

  const drawBattle = originalPicture(engine,el('arena'));
  function battlefield() {
    drawBattle();
    const sky = engine.picture[0];
    combat.style.backgroundColor = `rgb(${sky&255} ${sky>>8&255} ${sky>>16&255})`; // the picture's sky goes on above it
    fighter('hero',0);
    fighter('enemy',1);
  }

  function fighter(id, i) {
    const node = el(id), mon = reader.box(i);
    if (!mon) {
      node.replaceChildren();
      return;
    }
    const signature = [mon.level,mon.hp,mon.max,mon.name].join('/');
    if (node.dataset.signature === signature && node.childElementCount) return;
    node.dataset.signature = signature;
    const stats = document.createElement('div'), health = document.createElement('meter');
    const name = document.createElement('b'), level = document.createElement('span');
    name.textContent = mon.name;
    level.textContent = t('T. ','Lv. ')+mon.level;
    health.max = mon.max;
    health.value = mon.hp;
    stats.append(name,level,health,mon.hp+' / '+mon.max);
    node.replaceChildren(stats);
  }

  function display(now) {
    const { field, battle, prompt:asked, message, result } = scene;
    // Between two screens the last view stays, with nothing to press.
    if (viewed && !backup && !error && !(field || battle || asked || message || result || scene.picture || scene.advance)) {
      walkable(false);
      offer();
      shown = null;
      return;
    }
    viewed = true;
    if (error || result || asked || message || battle || !field) card = true;
    else if (scene.free) card = false;
    el('backup').hidden = !backup;
    world.hidden = backup || !field;
    combat.hidden = backup || !battle;
    walk.hidden = backup || card;
    panel.hidden = backup || !card;
    el('portrait').hidden = backup;
    if (backup) {
      el('place').textContent = t('Alkuperäinen näkymä','Original screen');
      presence(null);
      controls.draw();
      return;
    }
    walkable(!!scene.free);
    if (scene.stage && !error) battlefield(); // the bag and the team leave the last picture
    if (field && !error) art.draw({ ...scene, point:roam.view() },now,presence(scene));
    else presence(null);
    const typing = asked === 'name' && panel.classList.contains('naming');
    const prompt = stable >= 2 || typing ? asked : null;
    const signature = [prompt,result,field,battle,scene.map,scene.picture,
      message,scene.name,scene.page,error,busy(),card].join('|');
    if (signature === shown) return;
    shown = signature;
    el('place').textContent = battle ? t('Ottelu','Battle') :
      field ? (scene.group === 3 ? t('Kotikylä','Home town') :
        scene.map === 3 ? t('Laboratorio','Lab') : t('Kylässä','Indoors')) : 'Taival';
    el('portrait').replaceChildren(...scene.picture && !error ? [art.creature(scene.picture)] : []);
    panel.classList.toggle('naming',prompt === 'name');
    const { text, ...buttons } = view(prompt);
    if (!card) speech.textContent = '';
    else if (text || message) speech.textContent = text || message;
    else if (!speech.textContent && !battle) speech.textContent = t('Matka alkaa…','The journey begins…');
    offer(busy() ? {} : buttons);
  }

  function walkable(on) {
    el('stick').classList.toggle('off',!on);
    el('talk').classList.toggle('off',!on);
  }

  // What the card says and offers. Each action keeps its own place on every screen.
  function view(prompt) {
    if (error) return {
      text:t('Peli pysähtyi tuntemattomaan kohtaan. Tallennus on turvassa.',
        'Game paused at an unfamiliar screen. Your save is safe.'),
      next:[t('Tarkista uudelleen','Check again'),() => {
        error = null;
        cancel();
      }],
    };
    if (scene.result) return {
      text:(scene.result === 1 ? t('Voitit!','You won!') : t('Hävisit ottelun.','You lost the battle.'))+
        t(' Kokeilu päättyy tähän.',' This is the end of the trial.'),
      next:[t('Tallenna','Save'),save],
    };
    const list = labels => labels.map((label,index) => [label,{index}]);
    const next = [t('Jatka','Continue'),{key:'a'}], back = [t('Takaisin','Back'),{key:'b'},'back'];
    const only = (label, there = true) => ({ options:there ? [[label,{key:'a'}]] : [], back });
    switch (prompt) {
      case 'continue': return { next };
      case 'yes': return { options:list([t('Kyllä','Yes'),t('Ei','No')]) };
      case 'gender': return { options:list([t('Poika','Boy'),t('Tyttö','Girl')]) };
      case 'rival': {
        const [own,...names] = list([t('Oma nimi','Custom name'),...scene.names]);
        return { options:names, back:own };
      }
      case 'name': {
        const { cols, letters, page } = scene;
        const keys = [];
        letters.forEach((c,index) => { keys[Math.floor(index/cols)*8+index%cols] = [c.trim() || '␣',{index}]; });
        return {
          text:t('Nimi','Name')+' · '+(scene.name || '＿'), keys,
          page:[['ABC','abc','123'][page],{key:'select'}],
          back:[t('Poista','Erase'),{key:'b'},'erase'],
          next:[t('Valmis','Done'),{key:'start'}],
        };
      }
      case 'level': {
        const names = t(['HP','Hyökkäys','Puolustus','Nopeus','Erik.hyök.','Erik.puol.'],
          ['HP','Attack','Defense','Speed','Sp. Atk','Sp. Def']);
        const start = scene.page === 6 ? 0 : 3;
        return { next, text:t('Taso nousi!','Level up!')+'\n'+names.slice(start,start+3)
          .map((label,i) => label+' '+scene.stats[start+i]).join(' · ') };
      }
      case 'action': return {
        text:t('Mitä teet?','What will you do?'),
        options:list([t('Taistele','Fight'),t('Reppu','Bag'),t('Joukkue','Team'),t('Pakene','Run')]),
      };
      case 'moves': return {
        text:t('Valitse liike','Choose a move'), back,
        options:list(reader.fighter(0).moves.map(move => move.name+' · '+move.pp)),
      };
      case 'pc': {
        const [items,mail,off] = list([t('Tavarasäilö','Item storage'),t('Posti','Mail'),t('Sammuta','Turn off')]);
        return { options:[items,mail], back:off };
      }
      case 'storage': {
        const [take,put,cancel] = list([t('Nosta','Withdraw'),t('Talleta','Deposit'),t('Peruuta','Cancel')]);
        return { options:[take,put], back:[...cancel,'back'] };
      }
      case 'items': return { text:t('Tavarasäilö','Item storage'), ...only(t('Lääke','Potion'),scene.potion) };
      case 'bag': return { text:t('Reppu','Bag'), ...only(t('Lääke','Potion'),scene.potion) };
      case 'withdraw': return only(t('Nosta','Withdraw'));
      case 'use': return only(t('Käytä','Use'));
      case 'party': return {
        text:t('Joukkue','Team')+' · '+reader.fighter(0).name, ...only(t('Hoida','Heal'),scene.healing),
      };
    }
    return {};
  }

  function switchBackup(on) {
    backup = on;
    redraw = !on;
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
    if (scene.prompt && stable >= 2 && !action && !release) {
      if (!queue.length) {
        if (!redraw) return false;
        redraw = false; // one step more, as the original view's last picture has the original's boxes in it
        return null;
      }
      action = queue.shift();
    }
    if (release) {
      release = false;
      return null;
    }
    if (action && (!scene.free || (still && scene.stationary))) {
      if (scene.held) return null; // the game was drawing and has not seen the last key come up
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
    const before = scene, draw = backup || quiet >= patience() || scene.stage;
    if (scene.stage && !backup) reader.hideBoxes();
    engine.tick(key,draw);
    ticks++;
    scene = reader.inspect();
    sound(before.fast && !backup);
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
      // Battle animations play at one and a half times the original's speed: the owner's choice.
      const length = () => scene.moves && !backup ? 16.742/1.5 : 16.742;
      while (budget >= length() || (scene.fast && !backup)) {
        budget = scene.fast && !backup ? 0 : budget-length();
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
