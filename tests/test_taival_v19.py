"""Taival — public fixtures contain only invented bytes."""

from urllib.parse import urlsplit

import pytest

from conftest import ROOT

GAME = ROOT / "games/taival/v19"


def test_local_translation(browser):
    page = browser.new_page()
    try:
        page.add_script_tag(path=GAME / "cartridge.js")
        assert page.evaluate("""() => {
          const source = Uint8Array.of(10,20,30,40);
          const patch = (...actions) => Uint8Array.of(66,80,83,49,132,132,128,
            ...actions.map(x => x + 128), ...new Array(12).fill(0));
          const valid = patch(0, 6, 4, 2, 7);
          const output = Cartridge.translate(source, valid);
          for (const bad of [patch(16), patch(0), patch(13), patch(15), patch(14,2),
                             patch(14,3), valid.slice(0,-1), new Uint8Array(24)]) {
            try { Cartridge.translate(source, bad); return false; }
            catch (e) { if (e.message !== 'patch') throw e; }
          }
          return [[...source], [...output]];
        }""") == [[10, 20, 30, 40], [10, 30, 40, 20]]
    finally:
        page.close()


def test_stick_pulls_equally_in_every_direction(browser):
    page = browser.new_page(has_touch=True)
    try:
        page.set_content('<button style="position:fixed;inset:0;width:100px;height:100px"></button>')
        page.add_script_tag(path=GAME / "walking.js")
        page.evaluate("window.stick = walkingStick(document.querySelector('button'), () => true, () => {})")

        def pull(x, y):
            page.mouse.move(x, y)
            aim = page.evaluate("stick.direction(true)")
            return aim and [round(aim["x"], 2), round(aim["y"], 2)]

        page.mouse.move(75, 25)
        page.mouse.down()
        assert pull(75, 25) == [0.71, -0.71]
        assert pull(65, 58) == [0.88, 0.47]
        assert pull(20, 52) == [-1, 0]  # nearly straight is straight
        assert pull(52, 53) is None  # the middle is no direction
        assert pull(50, 90) == [0, 1]
        assert page.evaluate("stick.direction(false)") is None
        assert page.evaluate("stick.direction(true)") is None  # needs a new touch
        page.mouse.up()
        page.mouse.move(20, 50)
        page.mouse.down()
        assert pull(20, 50) == [-1, 0]
        page.mouse.up()
        assert page.evaluate("stick.direction(true)") is None
    finally:
        page.close()


# An invented place and a small game that walks it by key presses, 16 steps a square, 8 to turn.
WORLD = """() => {
  const memory = n => new DataView(new ArrayBuffer(n));
  const work = memory(0x40000), internal = memory(0x8000), rom = memory(4096);
  const dirs = {down:[0,1,1],up:[0,-1,2],left:[-1,0,3],right:[1,0,4]};
  const at = i => 0x36e38+36*i;
  const w = window.world = {work,internal,rom,keys:[],locked:false,
    place(i,x,y,px=x,py=y) {
      work.setUint8(at(i),1);
      [x,y,px,py].forEach((v,k) => work.setInt16(at(i)+16+2*k,v+7,true));
    },
    // rows of . open, # closed, > no way out to the right, v ledge down, 5 another height
    map(rows) {
      const width = rows[0].length, height = rows.length;
      w.width = width; w.height = height;
      internal.setUint32(0x5040,width+15,true);
      internal.setUint32(0x5044,height+14,true);
      internal.setUint32(0x5048,0x2000000,true);
      work.setUint32(0x36dfc,0x8000000,true);
      rom.setUint32(0,width,true);
      rom.setUint32(4,height,true);
      rom.setUint32(16,0x8000040,true);
      rom.setUint32(20,0x8000040,true);
      rom.setUint32(0x40+20,0x8000100,true);
      rom.setUint32(0x104,0x30,true);
      rom.setUint32(0x108,0x3b,true);
      for (let y=0; y<height+14; y++) for (let x=0; x<width+15; x++) {
        const c = rows[y-7]?.[x-7] ?? (w.beyond ? '.' : '#');
        work.setUint16(2*(y*(width+15)+x),(c==='#' || c==='v' ? 0xc00 : 0)+(c==='5' ? 0x5000 : 0x3000)+(c==='>' ? 1 : c==='v' ? 2 : 0),true);
      }
    },
    start(x,y,facing=1) { w.x=w.px=x; w.y=w.py=y; w.facing=facing; w.busy=0; w.place(0,x,y); },
    open(x,y,key) {
      const cell = (x,y) => work.getUint16(2*((y+7)*(w.width+15)+x+7),true);
      const to = cell(x+dirs[key][0],y+dirs[key][1]);
      if (key==='down' && (to&1023)===2) return 2;
      for (let i=1; i<16; i++) for (const p of [at(i)+16,at(i)+20]) if (work.getUint8(at(i)) &&
          work.getInt16(p,true)-7===x+dirs[key][0] && work.getInt16(p+2,true)-7===y+dirs[key][1]) return 0;
      return to&0xc00 || (key==='right' && (cell(x,y)&1023)===1) || to>>12!==cell(x,y)>>12 ? 0 : 1;
    },
    tick(key) {
      w.keys.push(key);
      if (w.busy) {
        if (--w.busy===0 && !w.turning) { w.px=w.x; w.py=w.y; }
      } else if (key && !w.locked) {
        const [dx,dy,facing] = dirs[key], still = !w.moving;
        if (facing!==w.facing && still) { w.facing=facing; w.busy=8; w.turning=true; }
        else {
          w.facing = facing;
          const n = w.open(w.x,w.y,key);
          w.turning = !n;
          w.busy = n ? 16*n : 8;
          if (n) { w.x+=n*dx; w.y+=n*dy; }
        }
        w.moving = !w.turning;
      } else w.moving = false;
      w.place(0,w.x,w.y,w.px,w.py);
    },
    scene: () => ({field:true,group:3,map:0,actor:0,x:w.x,y:w.y,facing:w.facing,stationary:!w.busy,free:!w.locked}),
  };
  work.setUint8(0x37078,1);
  window.begin = () => { window.roam = freeWalk(w); roam.follow(w.scene()); window.seen = []; };
  // As play.js: the character's step, the game's, and one more when it is behind.
  window.go = (n,aim) => {
    if (aim) { const h = Math.hypot(aim.x,aim.y); aim = {x:aim.x/h,y:aim.y/h}; }
    while (n--) {
      roam.move(aim);
      for (let i=0; i<2; i++) if (!i || roam.behind()) { w.tick(roam.key()); roam.follow(w.scene()); }
      const v = roam.view();
      if (v) seen.push([v.x,v.y,Math.hypot(v.x-w.x,v.y-w.y)]);
    }
    return roam.view();
  };
  window.real = () => [w.x,w.y];
  window.biggest = f => Math.max(...seen.map(f));
}"""


def walk(browser, script):
    page = browser.new_page()
    try:
        page.add_script_tag(path=GAME / "roam.js")
        page.evaluate(WORLD)
        return page.evaluate(script)
    finally:
        page.close()


def test_character_leaves_at_once_and_is_as_fast_on_a_slant(browser):
    result = walk(browser, """() => {
      world.map(Array(30).fill('.'.repeat(30)));
      return [[1,0],[0,1],[1,1],[2,-1]].map(([x,y]) => {
        world.start(12,12);
        begin();
        const first = go(2,{x,y});
        const v = go(94,{x,y}), far = biggest(p=>p[2]);
        go(40,null);
        const end = roam.view();
        return {moved:Math.hypot(first.x-12,first.y-12)>0, distance:Math.hypot(v.x-12,v.y-12), far,
          settled:roam.still() && real().join()===[end.x,end.y].join(), near:Math.hypot(end.x-v.x,end.y-v.y)};
      });
    }""")
    for way in result:
        assert way["moved"] and way["settled"]
        assert abs(way["distance"] - 6) < 0.1  # 96 steps of the original pace, whatever the angle
        assert way["far"] < 1.5 and way["near"] <= 0.75


def test_walls_corners_edges_and_heights(browser):
    assert walk(browser, """() => {
      const at = (rows,x,y,aim,n=60) => {
        world.map(rows);
        world.start(x,y);
        begin();
        const {x:a,y:b} = go(n,aim);
        go(40,null);
        return [a,b,...real()];
      };
      const near = (p,q) => p.every((v,i) => Math.abs(v-q[i])<0.07);
      const room = ['....','....','....'];
      if (!near(at(room,1,1,{x:-1,y:0}),[-0.2,1,0,1])) throw Error('wall');
      if (!near(at(room,1,0,{x:1,y:-1}),[3.2,-0.2,3,0])) throw Error('slides');
      if (!near(at(['>...'],0,0,{x:1,y:0}),[0.2,0,0,0])) throw Error('one-way edge');
      if (!near(at(['.5..'],0,0,{x:1,y:0}),[0.2,0,0,0])) throw Error('height');
      // Off the middle of the way, the character is led through a gap one square wide.
      world.map(['#.##','....']);
      world.start(1,1);
      begin();
      go(6,{x:1,y:0});
      const {x,y} = go(30,{x:0,y:-1});
      if (!near([x,y],[1.2,-0.2])) throw Error('gap '+[x,y]);
      // A place that cannot be read is closed, and the real game still answers the push.
      world.map(room);
      world.start(1,1);
      world.rom.setUint32(20+0x40,0x18000000,true);
      begin();
      go(3,{x:1,y:0});
      if (roam.view().x>1.2) throw Error('unreadable');
      go(60,{x:1,y:0});
      return real()[0];
    }""") >= 2


def test_push_turn_and_ledge_reach_the_real_game(browser):
    assert walk(browser, """() => {
      world.map(['...','...','.v.','...','...']);
      // A tap turns the real character with one press and leaves it on its square.
      world.start(1,1,4);
      begin();
      go(2,{x:-1,y:0});
      go(30,null);
      const turned = [world.facing,...real(),world.keys.filter(Boolean).length];
      // Pushing a wall or a sign holds the real key.
      world.start(0,1,1);
      begin();
      world.keys.length = 0;
      go(30,{x:-1,y:0});
      const push = [world.facing,world.keys.filter(k=>k==='left').length>20];
      // The game jumps the ledge and the character lands where it does, without a leap.
      world.start(1,1,1);
      begin();
      let hop = 0, last = roam.view();
      for (let i=0; i<60; i++) {
        const v = go(1,world.y>1 ? null : {x:0,y:1});
        hop = Math.max(hop,Math.hypot(v.x-last.x,v.y-last.y));
        last = v;
      }
      return [turned,push,real(),[last.x,last.y],hop<0.13,roam.still()];
    }""") == [[3, 1, 1, 1], [3, True], [1, 3], [1, 3], True, True]


def test_map_edge_moves_the_character_with_the_map(browser):
    assert walk(browser, """() => {
      const field = Array(20).fill('.'.repeat(20));
      const cross = (aim,late) => {
        world.beyond = true;
        world.map(field);
        world.start(10,late ? 18 : 1);
        begin();
        let hop = 0, last = roam.view(), crossed = 0, far = 0;
        for (let i=0; i<70; i++) {
          let shift = [0,0];
          const change = () => {
            // The next map lies 3 squares to the side. Going down, the step comes before the new coordinates.
            shift = [-3,late ? -20 : 20];
            for (const k of ['x','px']) world[k]+=shift[0];
            for (const k of ['y','py']) world[k]+=shift[1];
            world.place(0,world.x,world.y,world.px,world.py);
            crossed++;
          };
          roam.move(aim);
          for (let n=0; n<3; n++) if (!n || (n===1 && roam.behind()) || (n===2 && roam.crossing())) {
            const waiting = world.y===20, key = roam.key();
            if (waiting && key) throw Error('pressed between maps');
            world.tick(key);
            if (late ? waiting : world.y===-1) change();
            roam.follow(world.scene());
          }
          if (roam.crossing()) throw Error('drawn between maps');
          const v = roam.view();
          hop = Math.max(hop,Math.hypot(v.x-last.x-shift[0],v.y-last.y-shift[1]));
          far = Math.max(far,Math.hypot(v.x-world.x,v.y-world.y));
          last = v;
        }
        return crossed===1 && hop<0.13 && far<1.5;
      };
      return [[0,1],[1,1],[-2,1]].flatMap(([x,y]) => {
        const h = Math.hypot(x,y);
        return [cross({x:x/h,y:y/h},true),cross({x:x/h,y:-y/h},false)];
      });
    }""") == [True] * 6


def test_a_larger_next_map_is_not_drawn_before_the_coordinates_move_there(browser):
    assert walk(browser, """() => {
      world.map(['.'.repeat(5)]);
      world.start(4,0);
      begin();
      const waits = [];
      const show = () => { roam.follow(world.scene()); waits.push(roam.crossing()); };
      world.place(0,world.x=5,0,4,0);
      show();
      world.rom.setUint32(0x200,50,true);
      world.rom.setUint32(0x204,1,true);
      world.work.setUint32(0x36dfc,0x8000200,true);
      show();
      world.place(0,world.x=0,0,-1,0);
      show();
      return waits;
    }""") == [True, True, False]


def test_someone_in_the_way_and_events_bring_the_character_back(browser):
    assert walk(browser, """() => {
      world.map(Array(9).fill('.'.repeat(12)));
      // Someone stands ahead: the character stops beside them, also on the square they are leaving.
      const beside = [[5,4,5,4],[5,3,5,4]].map(p => {
        world.start(2,4,4);
        world.place(1,...p);
        begin();
        go(80,{x:1,y:0});
        return roam.view().x;
      });
      // Someone steps onto the square the character is already drawn on.
      world.work.setUint8(0x36e38+36,0);
      world.start(2,4,4);
      begin();
      while (roam.view().x<=2.55) go(1,{x:1,y:0});
      world.start(2,4,4);
      world.place(1,3,4);
      go(1,{x:1,y:0});
      go(20,null);
      const back = [roam.view().x,real()[0],roam.still()];
      // The game does not move although the way looks open.
      world.work.setUint8(0x36e38+36,0);
      world.start(2,4,4);
      begin();
      const tick = world.tick;
      world.tick = () => {};
      go(45,{x:1,y:0});
      go(20,null);
      const stuck = [roam.view().x,roam.still()];
      world.tick = tick;
      // An event takes over: no key is pressed, and the character starts again from the real square.
      begin();
      go(20,{x:1,y:1});
      world.locked = true;
      go(1,{x:1,y:1});
      world.keys.length = 0;
      go(20,{x:1,y:1});
      const taken = [roam.view(),world.keys.some(Boolean)];
      world.locked = false;
      go(1,null);
      const v = roam.view();
      return [beside,back,stuck,taken,[v.x,v.y].join()===real().join()];
    }""") == [[4.1875, 4.1875], [2, 2, True], [2, True], [None, False], True]


def test_thumb_walks_and_interact_waits_for_the_stop(browser):
    page = browser.new_page(viewport={"width": 360, "height": 740})
    try:
        setup_phone(page)
        page.evaluate(WORLD)
        assert page.evaluate("""() => {
          world.map(Array(20).fill('.'.repeat(24)));
          world.start(5,5);
          const tick = world.tick, points = [];
          world.tick = key => { if (key==='a') { world.keys.push('a:'+real()); key = null; } tick(key); };
          world.picture = engine.picture;
          playOpening(world,{inspect:world.scene,fighter:()=>null},{draw:s=>points.push(s.point)},()=>{},()=>[],fi=>fi,()=>{});
          const stick = el('stick'), box = stick.getBoundingClientRect();
          stick.setPointerCapture = () => {};
          const touch = (type,x=0,y=0) => stick.dispatchEvent(new PointerEvent(type,{pointerId:1,
            clientX:box.x+box.width/2+x,clientY:box.y+box.height/2+y}));
          const presses = () => world.keys.filter(k=>k?.startsWith('a:'));
          step(3);
          touch('pointerdown',40,40);
          step(2);
          const started = points.at(-1).x>5 && points.at(-1).y>5;
          step(60);
          el('talk').click();
          const early = presses().length;
          step(60);
          const {x,y} = points.at(-1), once = presses().join()==='a:'+real() && [x,y].join()===real().join();
          // Walking on drops an Interact that has not happened yet.
          touch('pointerup');
          touch('pointerdown',-40,0);
          step(30);
          el('talk').click();
          touch('pointerdown',0,40);
          step(30);
          touch('pointerup');
          step(400);
          const stops = world.keys.length;
          step(20);
          return [started,early,once,presses().length,world.keys.length===stops];
        }""") == [True, 0, True, 1, True]
    finally:
        page.close()


def test_one_frame_and_restore(browser):
    page = browser.new_page()

    def serve(route):
        name = route.request.url.split('/')[-1]
        if name == 'core.mjs' or name == 'core.wasm':
            route.fulfill(path=ROOT / 'public/lib/mgba-2' / name,
                          content_type='application/wasm' if name.endswith('wasm') else 'text/javascript')
        elif name == 'engine.js':
            route.fulfill(path=GAME / name, content_type='text/javascript')
        else:
            route.fulfill(body='<script src="engine.js"></script>', content_type='text/html')

    try:
        page.route('**/*', serve)
        page.goto('https://localhost/games/taival/v19/')
        assert page.evaluate("""async () => {
          const rom = new Uint8Array(0x1000000);
          rom.set([254,255,255,234]); // ARM branch to self
          rom[0xb2] = 0x96;
          const core = await startEngine(rom);
          const first = core.tick();
          const saved = core.freeze();
          const next = core.tick('right');
          const third = core.tick();
          core.restore(saved);
          for (const bad of [() => core.tick('diagonal'), () => core.restore(saved.slice(1))]) {
            try { bad(); return false; } catch (e) { if (!['key','size'].includes(e.message)) throw e; }
          }
          // Forced blank is drawn white, only by a step that asks for the picture.
          core.picture.fill(0);
          core.tick();
          const blank = [core.picture[0],core.tick(null,true) && core.picture[0],core.picture.at(-1)];
          return [first, next, third, core.battery().length, core.picture.length, ...blank];
        }""") == [1, 2, 3, 131072, 38400, 0, 0xffffff, 0xffffff]
    finally:
        page.close()


def test_snapshot_retry_and_recovery(browser):
    page = browser.new_page()
    try:
        page.route("**/*", lambda route: route.fulfill(body='<body></body>', content_type="text/html"))
        page.goto('https://localhost/')
        page.add_script_tag(path=GAME / "saves.js")
        assert page.evaluate("""async () => {
          const store = await TaivalSaves.database();
          const profile = await TaivalSaves.create(store, new Blob(['private']), 'fi');
          const changes = [], posted = [];
          let server, offline = true, value = 1;
          const engine = {freeze:()=>new Uint8Array(0x61000).fill(value),
                          battery:()=>new Uint8Array(0x20000).fill(value+1)};
          window.fetch = async (url, options) => {
            const body = JSON.parse(options.body);
            if (url !== '/api/taival/save' || options.cache !== 'no-store' ||
                options.headers.Authorization !== 'Bearer '+profile.token) throw Error('request');
            if (!body.stamp) return Response.json(server);
            posted.push(body);
            server = {...body, revision:body.base+1};
            if (offline) throw Error('lost');
            return Response.json({revision:server.revision, head:server.revision});
          };
          let lost, lostAgain;
          const second = new Promise(resolve=>lostAgain=resolve);
          const attempted = new Promise(resolve => lost=resolve);
          let saves = await TaivalSaves.open(store, profile, status => {
            changes.push(status);
            if (posted.length && status==='pending') lost();
            if (posted.length===2 && status==='pending') lostAgain();
          });
          await saves.save(engine);
          await attempted;
          value = 7;
          await saves.save(engine);
          const pending = await store('progress');
          if (pending.pending.base !== 0 || pending.successor.base !== 1) throw Error('base');
          await second;
          offline = false;
          let done;
          const synced = new Promise(resolve => done=resolve);
          saves = await TaivalSaves.open(store, profile, s => { if (s==='synced') done(); });
          saves.sync();
          await synced;
          const current = await saves.local(), previous = await saves.previous();
          const remote = await saves.remote();
          const wrong = await TaivalSaves.open(store, {...profile,build:'en-1'}, ()=>{});
          let rejected = 0;
          try { await wrong.local(); } catch { rejected++; }
          server.ciphertext = 'AAAA' + server.ciphertext.slice(4);
          try { await saves.remote(); } catch { rejected++; }
          const broken = await TaivalSaves.open((key,x) => x ? Promise.reject(Error('full')) : store(key),profile,()=>{});
          value = 9;
          try { await broken.save(engine); } catch { rejected++; }
          return [current.state[1],current.battery[0],previous.state[1],remote.snapshot.state[0],
                  (await broken.local()).state[0],rejected,profile.key.extractable,localStorage.length,
                  posted.slice(0,-1).every(p=>JSON.stringify(p)===JSON.stringify(posted[0])),
                  Object.keys(posted.at(-1)).sort(),posted.at(-1).base,changes.includes('pending')];
        }""") == [7, 8, 1, 7, 7, 3, False, 0, True,
                  ['base', 'build', 'ciphertext', 'profile', 'stamp'], 1, True]
    finally:
        page.close()


def test_private_profile_never_replaced_on_conflict(browser):
    page = browser.new_page()
    try:
        page.route("**/*", lambda route: route.fulfill(body='<body></body>', content_type="text/html"))
        page.goto('https://localhost/')
        page.add_script_tag(path=GAME / "saves.js")
        assert page.evaluate("""async () => {
          const store = await TaivalSaves.database();
          const create = () => TaivalSaves.create(store, new Blob(['one']), 'en');
          const results = await Promise.allSettled([create(),create()]);
          const profile = await store('profile');
          let done, calls = 0;
          const conflict = new Promise(resolve=>done=resolve);
          const saves = await TaivalSaves.open(store, profile, s => { if(s==='conflict')done(); });
          window.fetch = async () => { calls++; return Response.json({revision:1,head:2}); };
          await saves.save({freeze:()=>new Uint8Array(0x61000), battery:()=>new Uint8Array(0x20000)});
          await conflict;
          saves.sync();
          const reopened = await TaivalSaves.open(store, profile, ()=>{});
          reopened.sync();
          let errors = 0;
          try { await reopened.adopt({revision:2}); } catch { errors++; }
          const recovery = [];
          window.fetch = async (_,options) => {
            const body = JSON.parse(options.body);
            recovery.push(body.action || (body.stamp ? 'write' : 'read'));
            return Response.json({});
          };
          try { await TaivalSaves.open(async()=>undefined, profile, ()=>{}); } catch { errors++; }
          return [results.map(r=>r.status).sort(), calls, reopened.status(),errors,
                  (await reopened.local()).state.length, recovery];
        }""") == [['fulfilled', 'rejected'], 1, 'conflict', 2, 0x61000, ['history', 'read']]
    finally:
        page.close()


def setup_phone(page, battle=False):
    page.set_content((GAME / "index.html").read_text().split("<script")[0])
    page.add_style_tag(path=GAME / "phone.css")
    for script in ["walking", "roam", "backup", "friends", "play"]:
        page.add_script_tag(path=GAME / (script + ".js"))
    page.evaluate("""battle => {
      window.el = id => document.getElementById(id);
      el('launch').hidden = true;
      document.querySelector('header').hidden = false;
      window.clock = 0;
      window.requestAnimationFrame = fn => window.frame = fn;
      window.step = (n=1, ms=17/1.5) => { while (n--) frame(clock+=ms); };
      window.keys = [];
      window.checkpoints = [];
      window.heard = [];
      window.scene = {field:true,group:3,map:0,actor:0,x:4,y:3,stationary:true,free:true};
      const fighter = i => ({name:i?'Sumu':'Pilvi',hp:12,max:18,level:5,species:i+1,
        moves:[{name:'Loikka',pp:14},{name:'Tuuli',pp:8}]});
      const art = {
        creature(id) {
          const image = document.createElement('canvas');
          image.width = image.height = 64;
          const ctx = image.getContext('2d');
          ctx.fillStyle = id===1?'#ffc653':'#75d9c4';
          ctx.beginPath();
          ctx.arc(32,32,24,0,Math.PI*2);
          ctx.fill();
          ctx.fillStyle = '#153f37';
          ctx.fillRect(22,25,4,8);
          ctx.fillRect(38,25,4,8);
          return image;
        },
        draw(scene,now) {
          window.mapTime = now;
          window.glide = scene.glide;
          if (window.undrawable) throw Error('map');
        },
      };
      window.drawn = [];
      const memory = n => new DataView(new ArrayBuffer(n));
      const work = memory(0x40000), internal = memory(0x8000), rom = memory(64);
      work.setUint32(0x36dfc,0x8000000,true);
      rom.setUint32(0,24,true);
      rom.setUint32(4,20,true);
      window.engine = {work, internal, rom, picture:new Uint32Array(240*160), tick(key,draw) {
        keys.push(key);
        drawn.push(draw);
        if (window.broken) throw Error('engine');
        if (draw) this.picture.fill(0x3366cc);
        window.answer?.(key); // a made-up game that takes the press at once
      }};
      // The buttons of the card that can be pressed now, by their words.
      window.live = () => [...document.querySelectorAll('#panel button:not(.off)')]
        .filter(b=>getComputedStyle(b).display!=='none' && b.offsetParent).map(b=>b.textContent);
      window.hidden = [];
      window.box = fighter;
      window.reader = {inspect:()=>({...scene}),fighter,box:i=>box(i),hideBoxes:()=>hidden.push(keys.length)};
      window.presence = ()=>[];
      if (battle) {
        window.sent = [];
        performance.now = ()=>clock;
        window.battleTeam = ()=>{};
        Object.assign(presence,{send:(...a)=>sent.push(a), token:()=>7, retire:()=>{}});
        window.turn = {battle:true,stage:true,prompt:'actions',battler:1,cursor:0};
        window.presses = [];
        window.linkBattle = async () => ({
          reader:{...reader,inspect:()=>({...turn})},engine:{picture:engine.picture},
          get ending() { return window.ending; },
          tick:key=>presses.push(key),flush:send=>{ if(window.result)send('result',result); },
        });
      }
      playOpening(engine, reader, art, home=>{
        if(home!==engine) throw Error('wrong save');
        checkpoints.push(scene.prompt || 'walk');
        return window.saving ?? true;
      },presence,fi=>fi, fast=>heard.push(fast));
      step(3);
    }""", battle)


def test_checkpoint_and_prompt_ownership(browser):
    page = browser.new_page(viewport={"width": 360, "height": 740})
    try:
        setup_phone(page)
        assert page.evaluate("""() => {
          step(320);
          const count = keys.length;
          step(5);
          if (keys.length !== count) throw Error('idle');
          el('save').click();
          el('talk').click();
          step(2);
          scene = {prompt:'yes',cursor:0,message:'Jatketaanko?'};
          step(4);
          const stale = el('choices').children[1];
          stale.click();
          step();
          stale.onpointerdown();
          window.dispatchEvent(new Event('resize'));
          scene = {prompt:'actions',cursor:1,battle:true};
          step(5);
          stale.click();
          step(2);
          const move = el('choices').children[0];
          move.click();
          move.click();
          answer = key => { if (key === 'left') scene.cursor = 0; };
          step(3);
          scene = {prompt:'moves',cursor:0,battle:true};
          step(4);
          el('back').click();
          step(2);
          scene = {prompt:'actions',cursor:0,battle:true};
          step(4);
          window.dispatchEvent(new Event('pagehide'));
          window.dispatchEvent(new Event('pagehide'));
          return [keys.filter(Boolean),checkpoints];
        }""") == [['a', 'down', 'left', 'a', 'b'], ['walk', 'yes', 'yes', 'actions', 'actions', 'actions']]
    finally:
        page.close()


def test_ordinary_pace_and_no_catch_up_after_a_stall(browser):
    page = browser.new_page()
    try:
        setup_phone(page)
        assert page.evaluate("""() => {
          const run = (frames,ms) => {
            const from = keys.length;
            step(frames,ms);
            return keys.length-from;
          };
          const start = mapTime;
          const rates = [scene,{field:true,moves:true},{message:'Matka'}].map(view => {
            scene = view;
            const n = run(100,17);
            if (view.free && Math.abs(mapTime-start-2550)>0.01) throw Error('map clock');
            return n;
          });
          let now = 0;
          performance.now = () => now += 20;
          scene = {field:true,moves:true};
          run(1,20);
          const before = glide;
          if (run(8,20)!==8 || !(Math.abs(glide-before-8*16.742)<0.01)) throw Error('slow glide');
          const stalled = run(10,100);
          performance.now = () => now;
          return [rates.every(n => n===152 || n===153),heard.every(fast => !fast),
                  stalled,run(1,12),run(1,5000),run(1,12)];
        }""") == [True, True, 10, 1, 3, 1]
    finally:
        page.close()


def test_sound_hears_every_step_and_whether_it_was_fast(browser):
    page = browser.new_page()
    try:
        setup_phone(page)
        assert page.evaluate("""() => {
          const calm = heard.every(fast => !fast) && heard.length === keys.length;
          scene = {field:true,message:'Hei',fast:true,advance:true};
          heard.length = 0;
          const from = keys.length;
          step(3);
          return [calm, heard.length === keys.length-from, heard.length > 3, heard.every(Boolean)];
        }""") == [True] * 4
    finally:
        page.close()


def test_dialogue_runs_fast_without_pressing(browser):
    page = browser.new_page()
    try:
        setup_phone(page)
        assert page.evaluate("""() => {
          performance.now = () => 0; // a busy computer must not end a frame early here
          const text = (length, after) => {
            const end = keys.length+length, done = () => keys.length>=end;
            return {message:'Hei', get fast() { return !done(); },
              get prompt() { return done() ? after : undefined; }};
          };
          const run = n => { const from=keys.length; step(n); return keys.slice(from); };
          const pages = [{field:true},{battle:true}].map(place => {
            scene = Object.defineProperties({...place},Object.getOwnPropertyDescriptors(text(300,'continue')));
            const printed = run(3), waited = run(200);
            return [printed.length>=300, printed.concat(waited).some(Boolean), waited.length,
                    live().join()];
          });
          // What is not fast keeps its own pace, also right after a fast part ends.
          scene = Object.defineProperties({field:true},Object.getOwnPropertyDescriptors(text(300)));
          clock += 100;
          step();
          const walking = run(20).length;
          // A slow phone still gets its frame back.
          let now = 0;
          performance.now = () => now += 5;
          scene = {field:true,message:'Hei',fast:true};
          return [pages, walking, run(1).length];
        }""") == [[[True, False, 0, 'Jatka']] * 2, 20, 3]
    finally:
        page.close()


def test_text_battle_waits_and_screen_changes_are_fast(browser):
    page = browser.new_page()
    try:
        for name in ['addresses', 'reader']:
            page.add_script_tag(path=GAME / (name + '.js'))
        assert page.evaluate("""() => ['fi','en'].map(lang=>{
          const work=new DataView(new ArrayBuffer(0x40000)), internal=new DataView(new ArrayBuffer(0x8000));
          const reader=gameReader({work,internal,rom:new DataView(new ArrayBuffer(32))},lang);
          const table=reader.table, printer=0x20034+36, partyText=lang==='fi' ? 0x08120339 : 0x08120329;
          const at=(callback,active,state)=>{
            internal.setUint32(0x30f4,callback,true);
            work.setUint8(printer+27,active);
            work.setUint8(printer+28,state);
            work.setUint8(printer+30,4);
            const {fast,prompt,message}=reader.inspect();
            const printing=fast && active && [0,4,5].includes(state);
            if (work.getUint8(printer+30)!==(printing ? 0 : 4)) throw Error('letter wait');
            return [!!fast,prompt,message];
          };
          internal.setUint32(0x5008,0x2000100,true);
          [0xbb,0xbc,0xff].forEach((c,i)=>work.setUint8(0x30001+i,c));
          work.setUint32(printer,0x2030003,true);
          internal.setUint8(0xf9c,1);
          for (const place of ['field','story','battle','bag','party','itemPc']) {
            // The team screen's own task lives through the whole message.
            internal.setUint32(0x5090,place==='party' ? partyText : 0,true);
            internal.setUint8(0x5094,Number(place==='party'));
            for (const state of [0,4,5]) if (!at(table[place],1,state)[0]) throw Error('slow '+place);
            // Pauses and silent waits belong to battles and the game's own menus; elsewhere they keep their length.
            const battle=!['field','story'].includes(place);
            for (const [active,state] of [[1,6],[0,0]]) {
              const [fast,prompt]=at(table[place],active,state);
              if (fast!==battle || prompt) throw Error('wait '+place);
            }
            work.setUint8(0x37abf,128);
            const [fade,early]=at(table[place],0,0);
            work.setUint8(0x37abf,0);
            if (!fade || early) throw Error('fade '+place);
            for (const state of [1,2,3]) {
              const [fast,prompt]=at(table[place],1,state);
              if (fast || prompt!=='continue') throw Error('page '+place);
            }
          }
          internal.setUint8(0x5094,1);
          internal.setUint32(0x5090,0x08083bd1,true);
          if (at(table.field,0,0)[0] || !reader.inspect().moves) throw Error('healing pace');
          if (!at(table.field,1,0)[0] || reader.inspect().moves) throw Error('healing text');
          internal.setUint8(0x5094,0);
          at(table.field,0,0);
          if (reader.inspect().moves) throw Error('healing over');
          internal.setUint8(0x5094,1);
          internal.setUint8(0xf9c,0);
          at(table.field,0,0); // walking clears the previous conversation
          internal.setUint8(0xf9c,1);
          // Just outside, first, inside, last and just outside of the door and stair tasks.
          for (const [callback,door] of [[0x0807dd05,false],[0x0807dfbd,true],[0x0807e80d,true],
              [0x0807ec35,true],[0x0807f205,false]]) {
            internal.setUint32(0x5090,callback,true);
            if (at(table.field,0,0)[0]!==door) throw Error('door');
            if (!!reader.inspect().passing!==door) throw Error('door hold');
          }
          internal.setUint8(0x5094,0);
          if (at(table.field,0,0)[0]) throw Error('finished door');
          for (const callback of table.transitions) {
            internal.setUint32(0x30f4,callback,true);
            if (!reader.inspect().passing) throw Error('between maps');
          }
          internal.setUint8(0x5094,1);
          for (const callback of [0x080847c1,0x08084a25,0x0807ec35]) {
            internal.setUint32(0x5090,callback,true);
            at(table.field,0,0);
            const s=reader.inspect();
            if (!s.passing || s.stairsOut!==(callback!==0x080847c1)) throw Error('side stairs');
          }
          internal.setUint8(0x5094,0);
          // The player's turn in battle waits.
          work.setUint32(0x23bc8,1,true);
          for (const turn of ['actions','moves']) {
            internal.setUint32(0x4fe0,[table[turn]].flat()[0],true);
            const [fast,prompt]=at(table.battle,0,0);
            if (fast || prompt!==turn) throw Error('turn');
          }
          work.setUint32(0x23bc8,0,true);
          if (at(table.battle,0,0)[2]!=='') throw Error('old message is back');
          const again=gameReader({work,internal,rom:new DataView(new ArrayBuffer(32))},lang);
          if (again.inspect().message!=='AB') throw Error('message of an opened save');
          // What stood in memory before the battle's own text is no part of it, in an opened save either.
          [0xc3,0xc4,0xbb,0xbc,0xff].forEach((c,i)=>work.setUint8(0x2298a+i,c));
          work.setUint32(printer,0x202298f,true);
          const opened=gameReader({work,internal,rom:new DataView(new ArrayBuffer(32))},lang);
          if (opened.inspect().message!=='AB') throw Error('stray letters');
          work.setUint32(printer,0x2030003,true);
          internal.setUint8(0xf9c,0);
          if (at(table.field,1,0)[0]) throw Error('walking');
          // Back from naming the partner, and from the bag or team screen to the battle.
          for (const back of [0x08030add,0x080777e9,
              ...lang==='fi' ? [0x080cc155,0x08128195] : [0x080cc145,0x08128185]]) {
            if (!at(back,0,0)[0]) throw Error('transition');
          }
          internal.setUint32(0x30f4,123,true);
          return JSON.stringify(reader.inspect())==='{"strange":true}';
        })""") == [True, True]
    finally:
        page.close()


def test_phone_layout(browser):
    page = browser.new_page()
    try:
        setup_phone(page)
        for width, height in [(360, 640), (740, 360), (360, 740)]:
            page.set_viewport_size({"width": width, "height": height})
            assert page.evaluate("""() => {
              scene = {battle:true,stage:true,prompt:'moves',cursor:1};
              step(5);
              const nodes = [...document.querySelectorAll('.fighter meter, #panel button:not(.off)')]
                .filter(node=>node.offsetParent);
              // The battle picture has square dots, ends at the card and fills the width of its place.
              const place = el('arena').getBoundingClientRect(), card = el('panel').getBoundingClientRect();
              const sideways = innerWidth > innerHeight;
              if (Math.abs(place.width/place.height-240/112) > .01 || place.left > 0 || place.top < 0 ||
                  place.right < (sideways ? card.left : innerWidth) ||
                  Math.abs(place.bottom-(sideways ? innerHeight : card.top)) > 1) throw Error('picture');
              return nodes.length === 5 && nodes.every(node=>{
                const r = node.getBoundingClientRect();
                return r.left>=0 && r.top>=0 && r.right<=innerWidth && r.bottom<=innerHeight &&
                  r.height>0 && node===document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
              });
            }""")
    finally:
        page.close()


def test_battle_picture_is_the_originals_own_without_its_boxes(browser):
    page = browser.new_page()
    try:
        setup_phone(page)
        assert page.evaluate("""() => {
          const dots = (id,x,y) => [...el(id).getContext('2d').getImageData(x,y,1,1).data];
          const paint = color => { engine.tick = (key,draw) => { keys.push(key); drawn.push(draw); if (draw) engine.picture.fill(color); }; };
          const run = n => { const from = keys.length; step(n,17); return keys.length-from; };
          const seen = {};
          paint(0x0000ff);
          scene = {battle:true,stage:true,message:'Osuma'};
          step(2);
          seen.red = [dots('arena',0,0),dots('arena',239,111),el('combat').style.backgroundColor];
          // An animation is one and a half times the original's pace, drawn and without the original's boxes on every step.
          scene = {battle:true,stage:true,moves:true,message:'Osuma'};
          step(3);
          hidden.length = drawn.length = 0;
          seen.pace = run(200);
          seen.watched = drawn.length === seen.pace && drawn.every(Boolean) && hidden.length === seen.pace;
          scene = {battle:true,stage:true,message:'Vuoro'};
          step(3);
          seen.normal = run(200);
          // Our box is there exactly when the original's is.
          const fighter = box;
          box = i => i ? null : fighter(i);
          step();
          seen.one = document.querySelectorAll('.fighter meter').length;
          box = fighter;
          step();
          // The bag, a list or a question: the last picture and boxes stay, and the original's own drawing is not seen.
          paint(0x00ff00);
          scene = {battle:true,prompt:'yes',cursor:0,message:'Vaihdetaanko?'};
          hidden.length = 0;
          step(20);
          seen.still = [dots('arena',0,0),document.querySelectorAll('.fighter meter').length,hidden.length];
          // The original view shows all of the original picture, its boxes too, at the same accelerated pace.
          scene = {battle:true,stage:true,moves:true,waits:true};
          step(10);
          hidden.length = 0;
          seen.backup = [el('backup').hidden,run(200),hidden.length,dots('screen',239,159)];
          // Once it closes at a prompt, one step without a key draws the picture without the original's boxes.
          let bare = false;
          reader.hideBoxes = () => { bare = true; };
          engine.tick = (key,draw) => { keys.push(key); if (draw) engine.picture.fill(bare ? 0x0000ff : 0x00ff00); bare = false; };
          seen.closed = ['continue','action'].map(prompt => {
            scene = {battle:true,stage:true,waits:true};
            step(10);
            const open = !el('backup').hidden;
            scene = {battle:true,stage:true,prompt,cursor:0};
            step(10);
            const from = keys.length;
            step(300);
            return [open,el('backup').hidden,dots('arena',0,0)[0],keys.length-from,keys.at(-1)];
          });
          const near = (n,want) => Math.abs(n-want) < 4;
          return {...seen,pace:near(seen.pace,304.6),normal:near(seen.normal,304.6),
            backup:seen.backup.map((x,i) => i === 1 ? near(x,304.6) : x)};
        }""") == {'red': [[255, 0, 0, 255], [255, 0, 0, 255], 'rgb(255, 0, 0)'], 'pace': True, 'watched': True,
                  'normal': True, 'one': 1, 'still': [[255, 0, 0, 255], 2, 0],
                  'backup': [False, True, 0, [0, 255, 0, 255]], 'closed': [[True, True, 255, 0, None]] * 2}
    finally:
        page.close()


def test_reader_tells_what_to_watch_and_follows_the_original_boxes(browser):
    page = browser.new_page()
    try:
        for name in ['addresses', 'reader']:
            page.add_script_tag(path=GAME / (name + '.js'))
        assert page.evaluate("""() => ['fi','en'].map(lang=>{
          const work=new DataView(new ArrayBuffer(0x40000)), internal=new DataView(new ArrayBuffer(0x8000));
          const rom=new DataView(new ArrayBuffer(32)), reader=gameReader({work,internal,rom},lang), table=reader.table;
          const check=(name,want)=>{
            const {stage,moves,fast}=reader.inspect(), got=[stage,moves,fast].map(x=>x?1:0).join('');
            if (got!==want) throw Error(name+' '+got);
          };
          internal.setUint32(0x5008,0x2000100,true);
          internal.setUint32(0x30f4,table.battle,true);
          const busy=on=>work.setUint32(0x23bc8,on,true), fade=on=>work.setUint8(0x37abf,on?128:0);
          const printer=(active,state)=>{ work.setUint8(0x20034+27,active); work.setUint8(0x20034+28,state); };
          check('wait','101');
          busy(2);
          check('animation','110');
          printer(1,0);
          check('text','101');
          printer(0,0);
          fade(true);
          check('to the bag','001');
          work.setUint8(0x37ee1,1);
          check('a move that fades','110');
          work.setUint8(0x37ee1,0);
          fade(false);
          work.setUint32(0x23d74,0x8000004,true);
          for (const [code,want] of [[0x5a,'001'],[0x5b,'001'],[0x67,'001'],[0x6c,'001'],[0xf3,'001'],[0x5c,'110']]) {
            rom.setUint8(4,code);
            check('instruction '+code,want);
          }
          internal.setUint32(0x4fe0,table.actions[0],true);
          busy(1);
          check('a turn','100');
          internal.setUint32(0x30f4,table.bag,true);
          check('bag','001');

          // Two fighters of 40 and 100 points, their boxes and the original's bars.
          const at=s=>0x2063c+68*s;
          const mon=(i,hp,max)=>{ const p=0x23be4+88*i; work.setUint16(p,i+1,true); work.setUint16(p+40,hp,true); work.setUint16(p+44,max,true); };
          const boxes=()=>[0,1].forEach(i=>{
            const ids=[3*i+1,3*i+2,3*i+3];
            internal.setUint8(0x4ff0+i,ids[0]);
            ids.forEach((s,part)=>{
              work.setUint8(at(s)+62,1);
              work.setUint16(at(s)+4,64*s,true);
              work.setUint16(at(s)+56,part ? ids[0] : ids[2],true);
            });
            work.setUint16(at(ids[0])+6,ids[1],true);
          });
          work.setUint32(0x24018,0x2030000,true);
          work.setUint32(0x3000c,0x2030100,true);
          const bar=(i,max,old,received,now)=>[max,old,received,now].forEach((v,n)=>work.setInt32(0x30104+20*i+4*n,v,true));
          const hp=i=>reader.box(i)?.hp;
          mon(0,20,40);
          mon(1,90,100);
          bar(0,0,0,0,0);
          bar(1,0,0,0,0);
          if (reader.box(0) || reader.box(1)) throw Error('no boxes yet');
          boxes();
          const seen=[hp(0),hp(1)];
          bar(0,40,20,15,-32768);
          seen.push(hp(0));
          for (const now of [20*256,12*256,5*256,0]) { bar(0,40,20,15,now); seen.push(hp(0)); }
          mon(0,5,40);
          seen.push(hp(0));
          bar(0,40,5,-20,15*256); // healing
          seen.push(hp(0));
          bar(1,100,90,200,40); // more than there is left
          seen.push(hp(1));
          bar(1,100,90,200,0);
          seen.push(hp(1));

          // Hiding: every part of both boxes leaves the drawing list, nothing else does, and the game's own record stays.
          const list=[64,72,128,192,256,320,384,392,63,73,448,0];
          const fill=()=>list.forEach((tile,n)=>{ internal.setUint16(0x3128+8*n,50,true); internal.setUint16(0x312c+8*n,tile|0x3000,true); });
          const gone=()=>list.map((_,n)=>+(internal.getUint16(0x3128+8*n,true)===0x2a0)).join('');
          fill();
          const before=new Uint8Array(work.buffer).join();
          reader.hideBoxes();
          seen.push(gone(), new Uint8Array(work.buffer).join()===before);
          // Two against two keeps the original's four boxes, and ours stay away.
          work.setUint8(0x23bcc,4);
          fill();
          reader.hideBoxes();
          if (gone().includes('1') || reader.box(0) || reader.box(1)) throw Error('two against two');
          work.setUint8(0x23bcc,2);
          work.setUint8(at(1)+62,5); // not visible
          seen.push(reader.box(0));
          // Leftovers that do not fit together: nothing is hidden and there is no box of ours.
          for (const spoil of [()=>work.setUint8(at(2)+62,0), ()=>work.setUint16(at(3)+56,9,true),
              ()=>work.setUint16(at(1)+6,900,true), ()=>internal.setUint8(0x4ff0,64), ()=>work.setUint16(at(1)+56,1,true)]) {
            boxes();
            internal.setUint8(0x4ff1,64);
            spoil();
            fill();
            reader.hideBoxes();
            seen.push(gone().includes('1') || reader.box(0));
          }
          return seen;
        })""") == [[20, 90, 20, 20, 12, 5, 5, 5, 15, 40, 0, '111111110000', True, None] + [None] * 5] * 2
    finally:
        page.close()


def test_window_frame_comes_from_the_players_own_file(browser):
    page = browser.new_page()
    try:
        page.set_content("<body></body>")
        page.add_script_tag(path=GAME / "addresses.js")
        page.add_script_tag(path=GAME / "art.js")
        assert page.evaluate("""async () => {
          const seen = [];
          for (const language of ['fi','en']) {
            const { frame, frameColors } = taivalAddresses[language], rom = new DataView(new ArrayBuffer(0x480000));
            const at = frame-0x8000000, colors = frameColors-0x8000000;
            // An invented frame: a clear corner dot, a red edge, a blue dot in the last square and a white middle.
            for (let i=0; i<288; i++) rom.setUint8(at+i,i>>5 === 4 ? 0x22 : 0x11);
            rom.setUint8(at,0x10);
            rom.setUint8(at+287,0x31);
            [0,31,0x7fff,31<<10].forEach((color,i) => rom.setUint16(colors+2*i,color,true));
            const memory = new DataView(new ArrayBuffer(64));
            phoneArt({work:memory,rom,video:memory,internal:memory},taivalAddresses[language],document.createElement('canvas')).dress();
            for (const name of ['--frame','--held']) {
              const image = new Image();
              image.src = document.body.style.getPropertyValue(name).slice(4,-1);
              await image.decode();
              const ctx = document.createElement('canvas').getContext('2d');
              ctx.drawImage(image,0,0);
              seen.push([[0,0],[1,0],[23,23],[12,12]].map(([x,y]) => [...ctx.getImageData(x,y,1,1).data].join()).join(' ')+' '+image.width);
            }
          }
          return seen;
        }""") == ["0,0,0,0 255,0,0,255 0,0,255,255 255,255,255,255 24", "0,0,0,0 255,0,0,255 0,0,255,255 255,214,107,255 24"] * 2
    finally:
        page.close()


def test_every_screen_has_the_same_square_frame(browser):
    page = browser.new_page()
    try:
        setup_phone(page)
        page.evaluate("""() => {
          const field = {field:true,group:3,map:0,x:4,y:3,stationary:true};
          const team = Array.from({length:6},(_,i)=>({species:i+1,name:'Pilvinen'+i,level:5,hp:9,max:18,sick:1}));
          const letters = [...'ABCDEF .GHIJKL ,MNOPQRS TUVWXYZÄ'], labels = ['Satama','Vuori','Metsä','Kylä','Järvi','Tie'];
          window.screens = {
            walk:{...field,free:true}, talk:{...field,message:'Hei!',prompt:'continue'},
            yes:{...field,message:'Lähdetkö?',prompt:'yes',cursor:0}, picture:{prompt:'gender',cursor:0,picture:1},
            name:{prompt:'name',name:'Äijä',page:0,cols:8,x:0,y:0,letters},
            battle:{battle:true,stage:true,prompt:'actions',cursor:0}, moves:{battle:true,stage:true,prompt:'moves',cursor:0},
            menu:{...field,screen:true,prompt:'menu',cursor:0,labels},
            question:{...field,message:'Minne?',prompt:'menu',cursor:0,labels},
            bag:{screen:true,prompt:'list',labels,cursor:0,pocket:1,money:null},
            shop:{screen:true,prompt:'list',labels:['Marja · 100 ¥'],cursor:0,pocket:null,money:3000},
            amount:{screen:true,prompt:'amount',message:'Marja\\nMakea ja mehukas. Antaa vähän voimia takaisin väsyneelle.',count:1,most:12},
            team:{screen:true,prompt:'party',team,cursor:0}, order:{screen:true,prompt:'party',team,cursor:0,moving:true},
            forget:{screen:true,prompt:'forget',message:'Tuuli',labels:labels.slice(0,4),cursor:0},
            backup:{strange:true,fast:true},
          };
          window.framed = '#speech,#portrait:not(:empty),#screen,.fighter>div,header span:not(:empty),main button:not(.off)';
          window.faults = name => {
            scene = screens[name];
            step(name === 'backup' ? 60 : 6);
            const wrong = [], shown = [...document.querySelectorAll(framed)].filter(node => node.offsetParent);
            for (const node of document.querySelectorAll('main, main *')) for (const part of [undefined,'::before']) {
              const look = getComputedStyle(node,part);
              if (look.borderRadius !== '0px') wrong.push('round '+(node.id || node.tagName));
              if (!/^none$|0px 0px 0px 3px$/.test(look.boxShadow)) wrong.push('shadow '+node.id);
            }
            for (const node of shown) {
              const r = node.getBoundingClientRect(), id = node.id || node.textContent;
              if (!/^url/.test(getComputedStyle(node).borderImageSource)) wrong.push('no frame '+id);
              if (r.left < 0 || r.right > innerWidth || r.top < 0) wrong.push('outside '+id);
              if (node.scrollWidth > node.clientWidth) wrong.push('too wide '+id);
            }
            for (const node of document.querySelectorAll('#panel button.off')) if (node.offsetParent) {
              const look = getComputedStyle(node);
              if (look.borderImageSource !== 'none' || look.color !== 'rgba(0, 0, 0, 0)') wrong.push('an empty place shows');
            }
            const speech = el('speech');
            if (speech.offsetParent && speech.scrollHeight > speech.clientHeight) wrong.push('text does not fit');
            return [shown.length > 2, ...wrong];
          };
        }""")
        for width, height in [(360, 640), (360, 740), (740, 360)]:
            page.set_viewport_size({"width": width, "height": height})
            for name in page.evaluate("Object.keys(screens)"):
                assert page.evaluate("faults", name) == [True], (name, width)

        # A held button turns yellow and stays where it is. An empty place does nothing.
        page.evaluate("faults('talk')")
        look = """() => { const r = el('next').getBoundingClientRect(), s = getComputedStyle(el('next'));
          return [s.borderImageSource.includes('ffd66b'), r.x, r.y, r.height]; }"""
        rest = page.evaluate(look)
        page.locator("#next").hover()
        page.mouse.down()
        held = page.evaluate(look)
        page.mouse.up()
        assert not rest[0] and held == [True, *rest[1:]]
    finally:
        page.close()


def test_battle_picture_is_raised_where_there_is_room(browser):
    page = browser.new_page()
    try:
        setup_phone(page)
        # The card's height in battle and in town. Room to spare lifts the picture, a short or square screen does not.
        for width, height, low, high in [(360, 640, 0, 0), (360, 740, 55, 65), (412, 915, 90, 90), (673, 841, 0, 20),
                                         (740, 360, 0, 0)]:
            page.set_viewport_size({"width": width, "height": height})
            raised, buttons, top, gap = page.evaluate("""() => {
              const box = name => document.querySelector(name).getBoundingClientRect();
              scene = {field:true,message:'Hei!',prompt:'continue'};
              step(5);
              const town = [box('#panel'),box('#choices'),box('#next')];
              scene = {battle:true,stage:true,prompt:'moves',cursor:1};
              step(5);
              const sideways = innerWidth > innerHeight;
              return [town[0].top-box('#panel').top,
                town[1].top === box('#choices').top && town[2].top === box('#next').top,
                box('#enemy>div').top,(sideways ? innerHeight : box('#panel').top)-box('#arena').bottom];
            }""")
            assert low - .5 <= raised <= high + .5 and buttons and abs(gap) <= 1, (width, height, raised, buttons, gap)
            assert width > height or top >= 48, (width, height, top)  # below the back chip and the place
    finally:
        page.close()


def test_places_stay_while_text_arrives(browser):
    page = browser.new_page()
    try:
        setup_phone(page)
        for width, height in [(360, 640), (360, 740), (740, 360)]:
            page.set_viewport_size({"width": width, "height": height})
            assert page.evaluate("""() => {
              const field = {field:true,group:3,map:0,x:4,y:3,stationary:true};
              const text = 'Tervetuloa maailmaan, jossa ihmiset ja olennot elävät rinnakkain. Epäjärjestelmällisyys kuuluu asiaan.';
              const seen = {}, wrong = [];
              const look = () => {
                for (const node of document.querySelectorAll('#panel, #speech, #choices button:nth-child(-n+4), #back, #next, #combat, #arena, .fighter>div')) {
                  if (!node.offsetParent) { wrong.push('gone '+node.id); continue; }
                  const r = node.getBoundingClientRect();
                  const name = node.id || node.parentNode.id+[...node.parentNode.children].indexOf(node);
                  (seen[name] ??= new Set()).add([r.x,r.y,r.width,r.height].join());
                }
                if (el('speech').scrollHeight > el('speech').clientHeight) wrong.push('text does not fit');
                if (document.elementFromPoint(innerWidth-30,innerHeight-30) !== el('next')) wrong.push('covered');
              };
              const talk = place => {
                for (const page of [text,'Hei!',text.slice(20)]) {
                  for (let n=1; n<page.length; n+=9) { scene = {...place,message:page.slice(0,n)}; step(); look(); }
                  if (live().length) wrong.push('early');
                  scene = {...place,message:page,prompt:'continue'};
                  step(4);
                  look();
                  if (live().join() !== 'Jatka') wrong.push('Jatka '+live());
                  // Taken by the game, a screen change, and a wait before the next message.
                  for (const between of [{...scene,prompt:undefined},{},{strange:true},{...place}]) {
                    scene = between;
                    step();
                    look();
                    if (live().length) wrong.push('live in between');
                  }
                }
              };
              const fight = {battle:true,stage:true};
              scene = {...fight,message:'Alkaa'};
              step(3);
              talk(fight);
              for (const prompt of ['actions','moves','yes','level']) {
                scene = {...fight,prompt,cursor:0,potion:true,healing:true,page:6,stats:[1,2,3,4,5,6]};
                step(4);
                look();
              }
              const places = Object.entries(seen).filter(([,set])=>set.size!==1).map(([name])=>name);
              const count = Object.keys(seen).length;
              // The same buttons in the same places in town, and no card left behind when the player walks.
              const buttons = () => JSON.stringify(['choices','back','next'].map(id=>el(id).getBoundingClientRect()));
              const inBattle = buttons();
              el('combat').hidden = false;
              for (const s of [{...field,message:text},{...field}]) {
                scene = s;
                step(2);
                if (buttons() !== inBattle) wrong.push('buttons in town');
              }
              scene = {...field,free:true};
              step(2);
              if (!el('panel').hidden || el('walk').hidden) wrong.push('walking');
              // A door: the controls stay and only stop working, and no card with old words comes up.
              for (const s of [{...field},{},{...field}]) {
                scene = s;
                step(2);
                if (!el('panel').hidden || el('walk').hidden || !el('talk').classList.contains('off')) wrong.push('door');
              }
              scene = {...field,free:true};
              step(2);
              if (el('talk').classList.contains('off')) wrong.push('after a door');
              return [count,places,[...new Set(wrong)]];
            }""") == [12, [], []]
    finally:
        page.close()


def test_a_tap_counts_only_on_what_it_began_on(browser):
    page = browser.new_page(viewport={"width": 360, "height": 640})
    try:
        setup_phone(page)
        assert page.evaluate("""() => {
          const down = b => b.onpointerdown(), next = el('next'), [first] = el('choices').children;
          const pressed = () => { const from=keys.length; step(30); return keys.slice(from).filter(Boolean).join(); };
          const result = [];
          // Down on an empty place, up on Jatka: nothing.
          scene = {field:true,message:'He'};
          step(3);
          down(next);
          scene = {field:true,message:'Hei',prompt:'continue'};
          step(4);
          next.click();
          result.push(pressed());
          // A whole tap works once, however many times it is repeated before the game takes it.
          for (let i=0; i<3; i++) { down(next); next.click(); }
          result.push(pressed());
          // Down on one choice, up on another in the same place: nothing.
          scene = {battle:true,prompt:'actions',cursor:0};
          step(4);
          down(first);
          scene = {battle:true,prompt:'moves',cursor:0};
          step(4);
          first.click();
          result.push(pressed());
          // Away from the page and back in the middle of a tap: nothing.
          down(first);
          window.dispatchEvent(new Event('blur'));
          step(4);
          first.click();
          result.push(pressed(),live().join());
          return result;
        }""") == ["", "a", "", "", "Loikka · 14,Tuuli · 8,Takaisin"]
    finally:
        page.close()


def test_every_choice_presses_its_own_line(browser):
    page = browser.new_page(viewport={"width": 360, "height": 640})
    try:
        setup_phone(page)
        assert page.evaluate("""() => {
          const names = ['Ilmari','Tuisku','Aarni','Kaisla'], result = {};
          for (const [prompt,last] of [['yes',1],['gender',1],['rival',4],['menu',5],['list',5],['forget',5],['actions',3],['moves',2],['safari',3]]) {
            const words = [];
            for (let i=0; ; i++) {
              // A made-up game: the cursor follows the presses, and A takes its line.
              scene = {field:true,message:'?',prompt,cursor:0,names,labels:['A','B','C','D','E'],pocket:null,money:null,battler:0,balls:9};
              step(4);
              const button = [...document.querySelectorAll('#panel button:not(.off)')].filter(b=>b.offsetParent)[i];
              if (!button) break;
              const label = button.textContent;
              button.click();
              let taken = false;
              answer = key => {
                if (scene.held) {
                  scene.held--;
                  if (key) throw Error('pressed before the last key was seen to come up');
                }
                const by = {down:prompt==='actions'||prompt==='moves'||prompt==='safari' ? 2 : 1,right:1,left:-1};
                by.up = -by.down;
                if (by[key]) { scene = {...scene,cursor:scene.cursor+by[key],held:3}; }
                if (key==='a') taken = true;
                if (key==='b') { taken = true; scene.cursor = last; }
              };
              for (let n=0; n<60 && !taken; n++) step();
              answer = null;
              words[scene.cursor] = label;
              scene = {field:true,group:3,map:0,x:4,y:3,stationary:true,free:true};
              step(5);
            }
            if (words.length !== last+1) throw Error(prompt+' '+words);
            result[prompt] = words.join();
          }
          return result;
        }""") == {
            "yes": "Kyllä,Ei", "gender": "Poika,Tyttö", "rival": "Oma nimi,Ilmari,Tuisku,Aarni,Kaisla",
            "menu": "A,B,C,D,E,Takaisin", "list": "A,B,C,D,E,Takaisin", "forget": "A,B,C,D,E,Älä opettele", "actions": "Taistele,Laukku,Joukkue,Pakene",
            "moves": "Loikka · 14,Tuuli · 8,Takaisin", "safari": "Heitä pallo,Syötti,Kivi,Pakene"}
    finally:
        page.close()


def test_two_start_buttons_keep_their_order(browser):
    page = browser.new_page()
    try:
        setup_phone(page)
        for width, height in [(360, 640), (360, 740), (740, 360)]:
            page.set_viewport_size({"width": width, "height": height})
            assert page.evaluate("""() => {
              el('launch').hidden = false;
              el('options').replaceChildren(...['Suomi','English'].map(label =>
                Object.assign(document.createElement('button'),{textContent:label})));
              const [a,b] = [...el('options').children].map(node => node.getBoundingClientRect());
              return a.width > 100 && b.width > 100 && (a.bottom <= b.top || a.right <= b.left);
            }""")
    finally:
        page.close()


def test_typing_ahead_keeps_the_keyboard_still(browser):
    page = browser.new_page(viewport={"width": 360, "height": 640})
    try:
        setup_phone(page)
        assert page.evaluate("""() => {
          const pages = [['ABCDEF  GHIJKL  MNOPQRS TUVWXYZ '],['abcdefghijklmnopqrstuvwxyz      '],['0123456789!?....          ......']];
          const small = page => ({prompt:'name',page,cols:page ? 8 : 6,letters:[...pages[page][0]].filter((_,i)=>page || i%8<6)});
          scene = {...small(1),name:'',x:0,y:0};
          answer = key => {
            if (key==='right') scene.x++;
            if (key==='left') scene.x--;
            if (key==='down') scene.y++;
            if (key==='up') scene.y--;
            if (key==='start') { scene.x = scene.cols; scene.y = 2; }
            if (key==='b') scene.name = scene.name.slice(0,-1);
            if (key==='a' && scene.x===scene.cols) scene = {field:true,message:'Hei '+scene.name};
            else if (key==='a') scene.name += scene.letters[scene.y*scene.cols+scene.x];
            if (key==='select') scene = {...scene,...small((scene.page+1)%3),x:0,y:0};
          };
          const run = step;
          run(5);
          const cells = [...el('letters').children], press = c => cells.find(b=>b.textContent===c && !b.classList.contains('off')).click();
          const still = live().length;
          for (const c of 'taimi') { press(c); run(1); if (live().length !== still) throw Error('flicker '+live()); }
          run(200);
          const typed = [scene.name, el('speech').textContent];
          el('back').click();
          el('back').click();
          run(40);
          const erased = scene.name;
          // Changing the letters closes the keys until the new ones are there; the places stay.
          const spot = JSON.stringify(cells[0].getBoundingClientRect());
          press('a');
          el('page').click();
          run(1);
          const closed = live().length;
          run(80);
          const other = [scene.name,el('page').textContent,JSON.stringify(cells[0].getBoundingClientRect())===spot];
          press('7');
          el('next').click();
          run(1);
          const sent = live().length;
          run(120);
          return [typed,erased,closed,other,sent,el('speech').textContent,getComputedStyle(cells[0]).display!=='none' && !!cells[0].offsetParent];
        }""") == [["taimi", "Nimi · taimi"], "tai", 0, ["taia", "123", True], 0, "Hei taia7", False]
    finally:
        page.close()


def test_backup_comes_and_goes(browser):
    page = browser.new_page()
    try:
        setup_phone(page)
        assert page.evaluate("""() => {
          const shows = () => !el('backup').hidden;
          const until = limit => { let n=0; while (!shows() && n<limit) { step(); n++; } return n; };
          const known = {field:true,group:3,map:0,actor:0,x:4,y:3,stationary:true,free:true};
          const check = (what,ok) => { if (!ok) throw Error(what+' '+keys.length); };

          // An unlisted screen in passing does not flash the backup and keeps the last view.
          scene = {strange:true};
          step(28);
          check('passing',!shows() && !el('world').hidden && el('panel').hidden);
          scene = {...known};
          step(3);
          check('nothing drawn yet',!drawn.some(Boolean) && !shows());

          // An unlisted screen that stays: the original picture, without extra hurry, with nothing pressed.
          scene = {strange:true,fast:true};
          keys.length = 0;
          step(60);
          check('strange',shows() && el('world').hidden && el('walk').hidden && el('panel').hidden);
          let from = keys.length;
          step(50);
          check('ordinary steps',keys.length-from>=50 && keys.length-from<=51);
          check('no presses',!keys.some(Boolean));
          const dot = [...el('screen').getContext('2d').getImageData(239,159,1,1).data];
          check('picture '+dot,dot.join()==='204,102,51,255');

          // Screen changes and a choice that is not ready yet keep it; the player walking ends it.
          scene = {fast:true};
          step(5);
          scene = {field:true};
          step(5);
          check('stays',shows());
          scene = {...known};
          step(2);
          check('leaves',!shows() && !el('world').hidden && !el('walk').hidden);
          from = drawn.length;
          step(20);
          check('no drawing',!drawn.slice(from).some(Boolean));

          // A known wait shows it at once and a silent scene only after 600 steps without a new message.
          scene = {field:true,message:'Hei',waits:true};
          const quick = until(100);
          check('quick '+quick,quick<=6);
          scene = {prompt:'yes',cursor:0,message:'Hei'};
          step(5);
          check('choice',!shows() && live().join()==='Kyllä,Ei');
          scene = {field:true,message:'Yksi'};
          step(500);
          scene.message = 'Kaksi';
          step(500);
          check('talking',!shows());
          const slow = until(200);
          check('silent '+slow,shows() && slow>90 && slow<110);

          // A place the phone cannot draw is shown the original way instead of stopping the game.
          scene = {...known};
          step(2);
          undrawable = true;
          const screen = el('screen').getContext('2d');
          screen.clearRect(0,0,240,160);
          engine.picture.fill(0);
          step();
          check('undrawable',shows() && screen.getImageData(0,0,1,1).data[0]===204);
          undrawable = false;
          step(70);
          check('drawable',!shows());

          // Leaving the page saves here too.
          scene = {strange:true};
          step(60);
          const saved = checkpoints.length;
          window.dispatchEvent(new Event('pagehide'));
          check('saves',checkpoints.length===saved+1 && shows());

          // Only a failing emulator stops the game, and nothing is saved over the last good place.
          broken = true;
          step();
          check('stopped',!shows() && el('speech').textContent.includes('pysähtyi'));
          document.dispatchEvent(new Event('visibilitychange'));
          window.dispatchEvent(new Event('pagehide'));
          check('not saved',checkpoints.length===saved+1);
          return true;
        }""")
    finally:
        page.close()


def test_backup_buttons(browser):
    page = browser.new_page(viewport={"width": 360, "height": 740})
    try:
        setup_phone(page)
        page.evaluate("""() => {
          scene = {strange:true};
          step(60);
          window.touch = (key,type,finger=1) => document.querySelector('[data-key='+key+']').dispatchEvent(
            new PointerEvent(type,{pointerId:finger,bubbles:true}));
          Element.prototype.setPointerCapture = () => {};
          // The presses the game sees: each run of the same button.
          window.presses = n => {
            const from = keys.length;
            step(n);
            const seen = [];
            keys.slice(from).forEach((key,i,all) => { if (key===all[i-1]) seen.at(-1)[1]++; else seen.push([key,1]); });
            return seen.filter(([key]) => key);
          };
        }""")
        for key in ["up", "down", "left", "right", "a", "b", "start", "select"]:
            assert page.evaluate("""key => {
              touch(key,'pointerdown');
              touch(key,'pointerup');
              return presses(20);
            }""", key) == [[key, 4]]
        assert page.evaluate("""() => {
          const tap = key => { touch(key,'pointerdown'); touch(key,'pointerup'); };
          tap('a');
          tap('a');
          const twice = presses(30);
          touch('down','pointerdown');
          const held = presses(50);
          touch('down','pointercancel');
          const released = presses(20);
          // A new finger takes over, and the old one letting go does not end it.
          touch('left','pointerdown',1);
          step(10);
          touch('a','pointerdown',2);
          touch('left','pointerup',1);
          const taken = presses(20);
          window.dispatchEvent(new Event('blur'));
          const away = presses(20);
          // Nothing carries over to the next known screen.
          touch('a','pointerdown',3);
          scene = {field:true,group:3,map:0,actor:0,x:4,y:3,stationary:true,free:true};
          step(2);
          const after = presses(20);
          scene = {strange:true};
          step(60);
          return [twice,held.length===1 && held[0][0]==='down' && held[0][1]>=50,released,taken.map(([key])=>key),away,after,presses(20)];
        }""") == [[['a', 4], ['a', 4]], True, [], ['a'], [], [], []]
        for width, height in [(360, 640), (740, 360), (360, 740)]:
            page.set_viewport_size({"width": width, "height": height})
            assert page.evaluate("""() => {
              step(2);
              const chip = {right:70,bottom:34};
              const nodes = [...document.querySelectorAll('#screen, #backup button')];
              return nodes.length === 9 && nodes.every(node=>{
                const r = node.getBoundingClientRect();
                return r.left>=0 && r.top>=0 && r.right<=innerWidth && r.bottom<=innerHeight &&
                  (r.left>chip.right || r.top>chip.bottom) && r.width>=(node.id ? 270 : 44) && r.height>=44 &&
                  (!node.id || Math.abs(r.width/r.height-1.5)<.02) &&
                  node===document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
              });
            }""")
    finally:
        page.close()


def setup_town(page):
    page.route("**/*", lambda route: route.fulfill(body='<body></body>', content_type="text/html"))
    page.goto('https://localhost/')
    page.add_script_tag(path=ROOT / 'public/lib/sulava-1/sulava.js')
    page.add_script_tag(path=GAME / 'town.js')
    page.evaluate("""() => {
      window.now = 0;
      performance.now = () => now;
      window.WebSocket = class {
        static OPEN = 1;
        constructor(url) {
          if (url.origin+url.pathname !== 'wss://localhost/api/taival/town') throw Error('url');
          window.current = this;
          this.name = url.searchParams.get('name');
          this.readyState = 1;
          this.sent = [];
        }
        send(data) { this.sent.push(JSON.parse(data)); }
        close() { this.closed = true; }
        receive(...data) { this.onmessage({data:JSON.stringify(data)}); }
      };
      window.town = townPresence();
      window.pose = {field:true,group:3,map:0,x:5,y:8,facing:1};
      town({...pose}); // the map's number comes a step before the square
    }""")


def test_town_disconnect_and_rejoin(browser):
    page = browser.new_page()
    try:
        setup_town(page)
        assert page.evaluate("""() => {
          town(pose,{x:5.5,y:8.0625});
          const old=current;
          old.receive('3,0',[[9,120,128,2,'Äijä']]);
          const first=town(pose)[0];
          old.receive('3,0',[[9,120,128,4,'Äijä']]);
          const turned=town(pose)[0].face;
          document.dispatchEvent(new Event('visibilitychange')); // still in view: nothing happens
          Object.defineProperty(navigator,'onLine',{value:false,configurable:true});
          const offline=town(pose);
          Object.defineProperty(navigator,'onLine',{value:true});
          now+=3000;
          town(pose);
          old.receive('3,0',[[9,128,128,2,'']]);
          const stale=town(pose);
          current.receive('3,0',[[2,16,32,1,'']]);
          const fresh=town(pose)[0].y;
          now+=8000;
          const expired=town(pose);
          return [old.sent[0],first,turned,offline,old.closed,stale,fresh,expired,current.closed];
        }""") == [[2, 1, 3, 0, 88, 129, 1], {"x": 7.5, "y": 8, "face": 2, "name": "Äijä"}, 4,
                  [], True, [], 2, [], True]
    finally:
        page.close()


def test_friends_belong_to_the_map_and_steps_alone_cost_little(browser):
    page = browser.new_page()
    try:
        setup_town(page)
        assert page.evaluate("""() => {
          const walk = seconds => {
            const before = current.sent.length;
            for (let i=0; i<seconds*50; i++) {
              now += 20;
              current.receive(place,friends);
              pose.x += 0.05;
              town({...pose});
            }
            return current.sent.length-before;
          };
          let place='3,0', friends=[];
          town(pose);
          const alone=walk(10);
          friends=[[9,80,128,2,'']];
          walk(1);
          const together=walk(10);
          // Another map: the friend goes at once, and the first message has the square of the new map.
          // A fast screen draws the step with the new number and the old square several times.
          const edge={...pose,map:19}, sent=current.sent.length;
          const gone=[town(edge).length,town(edge).length];
          now+=300;
          gone.push(town(edge).length,current.sent.slice(sent).filter(m=>m[3]===19).length);
          Object.assign(pose,{map:19,x:3,y:39});
          now+=20;
          current.receive(place,friends); // sent before the server knew
          const late=town({...pose}).length, first=current.sent.at(-1).slice(2);
          current.receive('3,19',[[9,48,600,2,'']]);
          const there=town(pose).length;
          // A battle: still there for the others, and the connection stays.
          const before=current.sent.length;
          for (let i=0; i<200; i++) {
            now+=20;
            current.receive('3,19',[]);
            town({battle:true});
          }
          return [alone,together,gone,late,first,there,current.sent.length-before,current.sent.at(-1).slice(2),!!current.closed];
        }""") == [5, 50, [0, 0, 0, 0], 0, [3, 19, 48, 624, 1], 1, 2, [3, 19, 48, 624, 1], False]
    finally:
        page.close()


@pytest.mark.parametrize("frame", [
    [], ["3,0"], ["3,0", None], ["3,0", [[0, 1, 1, 1, ""]]], ["3,0", [[1, 1, 1, 5, ""]]], ["3,0", [[1, 1, 1.5, 1, ""]]],
    ["3,0", [[1, 1, 1, 1, ""], [1, 2, 2, 1, ""]]], ["3,0", [[1, 99999, 1, 1, ""]]],
    ["3,0", [[i, 1, 1, 1, ""] for i in range(1, 25)]], ["3,0", [[1, 1, 1, 1]]], ["3,0", [[1, 1, 1, 1, 5]]],
    ["3,0", [[1, 1, 1, 1, "x" * 33]]],
])
def test_a_broken_message_only_ends_the_connection(browser, frame):
    page = browser.new_page()
    try:
        setup_town(page)
        assert page.evaluate("""frame => {
          town(pose);
          const old=current;
          old.receive(...frame);
          return [old.closed,town(pose)];
        }""", frame) == [True, []]
    finally:
        page.close()


@pytest.mark.parametrize("name,note,sent", [("Äijä & Co", "", "Äijä & Co"), ("Ruma", "Ei hyväksytty", None), ("", "", None)])
def test_the_nickname_goes_along_unless_it_is_refused(browser, name, note, sent):
    page = browser.new_page()
    try:
        setup_town(page)
        assert page.evaluate("""([name,note]) => {
          window.AiPelitKaverit = {name:()=>name,nameNote:()=>note};
          town(pose);
          return current.name;
        }""", [name, note]) == sent
    finally:
        page.close()


def test_cartridge_states_in_both_languages(browser):
    page = browser.new_page()
    try:
        for name in ['addresses', 'reader']:
            page.add_script_tag(path=GAME / (name + '.js'))
        assert page.evaluate("""() => ['fi','en'].map(lang=>{
          const work=new DataView(new ArrayBuffer(0x40000)), internal=new DataView(new ArrayBuffer(0x8000));
          const reader=gameReader({work,internal,rom:new DataView(new ArrayBuffer(32))},lang);
          const cb=value=>internal.setUint32(0x30f4,value,true);
          const table=reader.table;
          cb(table.title);
          if (!reader.inspect().advance) throw Error('intro');
          internal.setUint32(0x5008,0x2000100,true);
          work.setUint8(0x104,4);
          work.setUint8(0x105,3);
          work.setUint16(0x36e48,13,true);
          work.setUint16(0x36e4a,10,true);
          cb(table.field);
          const s=reader.inspect();
          if (!s.free || !s.stationary || s.x!==6 || s.y!==3) throw Error('position');
          // A save from the trial, made where it used to end after a battle: the player walks on.
          for (const result of [1,2]) {
            work.setUint8(0x23e8a,result);
            if (!reader.inspect().free) throw Error('goes on after the first battle');
          }
          work.setUint8(0x3adfa,2);
          if (!reader.inspect().strange) throw Error('the replay is not walking');
          work.setUint8(0x3adfa,0);
          cb(table.battle);
          work.setUint32(0x23bc8,1,true);
          for (const prompt of ['actions','moves']) {
            internal.setUint32(0x4fe0,[table[prompt]].flat()[0],true);
            if (reader.inspect().prompt!==prompt) throw Error('battle');
          }
          work.setUint8(0x23ffc,9);
          if (!reader.inspect().strange) throw Error('cursor');
          // What the phone has no buttons for waits for the original picture, and so does a menu it cannot read.
          internal.setUint8(0xf9c,1);
          internal.setUint8(0x5094,1);
          for (const [task,known] of [...table.waits.map(task=>[task,'waits']),[table.menus[0],'strange'],
              [table.lists[0],'strange'],[table.waits[0]+2,undefined]]) {
            internal.setUint32(0x5090,task,true);
            cb(table.field);
            const s=reader.inspect();
            if (s.prompt || !!s.waits!==(known==='waits') || !!s.strange!==(known==='strange')) throw Error('field '+known);
          }
          internal.setUint8(0x5094,0);
          cb(table.battle);
          for (const [side,waits] of [[1,true],[0,false]]) { // choosing a target in a battle of two against two
            internal.setUint32(0x4fe0,table.target,true);
            work.setUint32(0x23bc8,side,true);
            if (reader.inspect().waits!==waits) throw Error('target');
          }
          cb(123);
          return reader.inspect().strange;
        })""") == [True, True]
    finally:
        page.close()


def test_keyboard_pages_and_punctuation(browser):
    page = browser.new_page(viewport={"width": 740, "height": 360})
    try:
        setup_phone(page)
        for script in ['addresses', 'reader']:
            page.add_script_tag(path=GAME / (script + '.js'))
        assert page.evaluate("""() => {
          const work=new DataView(new ArrayBuffer(0x40000)), internal=new DataView(new ArrayBuffer(0x8000));
          const rom=new DataView(new ArrayBuffer(0x1000000));
          const reader=gameReader({work,internal,rom},'fi');
          internal.setUint32(0x30f4,reader.table.name,true);
          work.setUint32(0x3998c,0x2000000,true);
          work.setUint8(0x1e10,2);
          const keys=new Uint8Array(rom.buffer,reader.table.letters-0x8000000);
          keys.set([...Array.from({length:16},(_,i)=>0xab+i),44,45,46]);
          return [1,2,0].map(page=>{
            work.setUint8(0x1e22,page);
            scene=reader.inspect();
            step(5);
            if (el('panel').scrollHeight > el('panel').clientHeight) throw Error('keyboard clipped');
            return [el('page').textContent, scene.letters.join('').trim()];
          });
        }""") == [['abc', ''], ['123', "!?.-·…“”‘'♂♀¥,×/ &+"], ['ABC', '']]
    finally:
        page.close()


def test_peer_uses_own_direction(browser):
    page = browser.new_page()
    try:
        page.add_script_tag(path=GAME / 'art.js')
        assert page.evaluate("""() => {
          const memory=n=>new DataView(new ArrayBuffer(n));
          const work=memory(0x40000), internal=memory(0x8000), video=memory(0x18000), rom=memory(2048);
          const canvas=document.body.appendChild(document.createElement('canvas'));
          canvas.width=canvas.height=184;
          const art=phoneArt({work,internal,video,rom},{},canvas);
          work.setUint32(0x36dfc,0x8000000,true);
          internal.setUint32(0x5040,16,true);
          internal.setUint32(0x5048,0x2000000,true);
          internal.setUint32(0x5008,0x2001000,true);
          for (const i of [0,4]) rom.setUint32(i,1,true);
          for (const i of [8,16,20,76,84]) rom.setUint32(i,0x8000040,true);
          rom.setUint16(24,257,true);
          work.setUint8(0x36e38,1);
          for (const i of [16,18]) work.setUint16(0x36e38+i,7,true);
          work.setUint32(0x2063c+12,0x8000100,true);
          for (let i=0;i<3;i++) {
            rom.setUint32(256+i*8,0x8000200+i*32,true);
            rom.setUint8(512+i*32,i+1);
            work.setUint16(0x373fa+i*2,31<<(i*5),true);
          }
          video.setUint8(65536,1);
          const ctx=canvas.getContext('2d'), draw=ctx.drawImage.bind(ctx);
          const pixels=[];
          ctx.drawImage=(image,...args)=>{
            if(image.width===8) {
              const data=image.getContext('2d').getImageData(0,0,8,1).data;
              pixels.push(data.indexOf(255));
            }
            draw(image,...args);
          };
          for(const [i,face] of [1,2,3,4,4].entries()) {
            work.setUint8(0x2063c+3,i===4?16:0);
            art.draw({actor:0,x:0,y:0},i*110,[{x:1,y:1,face}]);
          }
          // The walking player has a picture and a place of its own, and slides from there when an event begins.
          const places=[], place=ctx.setTransform.bind(ctx);
          ctx.setTransform=(...a)=>{ places.push(a[4]); place(...a); };
          pixels.push('walk');
          art.draw({actor:0,x:0,y:0,point:{x:1,y:0,face:4,frame:1}},1000,[]);
          art.draw({actor:0,x:0,y:0},1000,[]);
          art.draw({actor:0,x:0,y:0},1115,[]);
          art.draw({actor:0,x:0,y:0},1230,[]);
          // At 50 steps/s the camera is still gliding after eight steps of a sixteen-step walk.
          art.draw({actor:0,x:0,y:0,point:{x:1,y:0},glide:0},1300,[]);
          art.draw({actor:0,x:0,y:0,glide:0},1300,[]);
          art.draw({actor:0,x:0,y:0,glide:8*16.742},1300+8*30,[]);
          art.draw({actor:0,x:0,y:0,glide:16*16.742},1300+16*30,[]);
          // Names above the others, as text, gone with their owner and out of a cave's light.
          const names=document.body.appendChild(document.createElement('div'));
          names.id='names';
          const seen=(...peers)=>{
            art.draw({actor:0,x:0,y:0},2000,peers);
            return [...names.children].filter(e=>!e.hidden).map(e=>[e.textContent,...e.style.transform.match(/[-\\d.]+(?=px)/g).map(Number)]);
          };
          const near={x:2,y:0,face:1,name:'<b>Äijä'}, far={x:6,y:0,face:1,name:'Kaukana'};
          const labels=[seen(near,{...far,name:''}),seen(near,far)];
          work.setUint8(0x1030,3);
          labels.push(seen(near,far),seen());
          return [pixels.slice(0,12),places.slice(0,8).map(x=>places[3]-x),labels];
        }""") == [[0, 0, 0, 1, 0, 2, 0, 30, 28, 30, 'walk', 29], [16, 16, 8, 0, 16, 16, 7, 0],
              [[['<b>Äijä', 124, 59]], [['<b>Äijä', 124, 59], ['Kaukana', 188, 59]], [['<b>Äijä', 124, 59]], []]]
    finally:
        page.close()


def test_pick_reopen_and_restore_backup(browser):
    page = browser.new_page(has_touch=True)
    server = {}

    def backup(route):
        body = route.request.post_data_json
        if 'stamp' in body:
            server.update(body, revision=body['base'] + 1)
            route.fulfill(json={'revision': server['revision'], 'head': server['revision']})
        else:
            route.fulfill(json=server)

    def visit():
        page.goto('https://localhost/')
        page.add_script_tag(path=GAME / 'saves.js')
        page.evaluate("""() => {
          window.Cartridge = {async open(file, lang) {
            if (await file.text() !== 'test') throw Error('file');
            return lang;
          }};
          window.startEngine = async lang => ({
            lang, freeze:()=>new Uint8Array(0x61000).fill(17), battery:()=>new Uint8Array(0x20000),
            restore(state) { this.first=state[0]; }
          });
          window.gameReader = () => ({inspect() {}});
          window.townPresence = window.startSound = ()=>{};
          window.phoneArt = () => ({dress() {}});
          window.taivalAddresses = {fi:{}};
          window.playOpening = (engine,reader,art,checkpoint) => {
            window.played=[engine.lang,engine.first];
            if (!engine.first) checkpoint(engine);
          };
        }""")
        page.add_script_tag(path=GAME / 'main.js')
        page.add_script_tag(url='/back.js')

    try:
        html = (GAME / 'index.html').read_text().split('<script')[0]
        page.route('**/*', lambda route: route.fulfill(body=html, content_type='text/html'))
        page.route('**/api/taival/save', backup)
        page.route('**/back.js', lambda route: route.fulfill(path=ROOT / 'public/back.js'))
        visit()
        for data in [b'wrong', b'test']:
            with page.expect_file_chooser() as picker:  # one tap, though back.js asks for full screen on it
                page.get_by_text('Valitse pelitiedosto').tap()
            assert not page.evaluate('!!document.fullscreenElement')
            picker.value.set_files({'name': 'test.gba', 'mimeType': 'application/octet-stream', 'buffer': data})
            page.get_by_text('Väärä tiedosto.' if data == b'wrong' else 'Kieli valitaan', exact=False).wait_for()
        page.get_by_text('Suomi', exact=True).tap()
        page.get_by_text('Aloita', exact=True).tap()
        page.wait_for_function('document.fullscreenElement')
        page.get_by_text('Varmuuskopioitu').wait_for()
        visit()
        page.get_by_text('Palauta verkosta').tap()
        page.wait_for_function('window.played')
        assert page.evaluate('played') == ['fi', 17]
        assert page.evaluate("""async () => {
          const store = await TaivalSaves.database();
          return (await store('progress')).previous.stamp;
        }""") == server['stamp']
        visit()
        page.get_by_text('Jatka', exact=True).tap()
        page.wait_for_function('window.played')
        assert page.evaluate('played') == ['fi', 17]
    finally:
        page.close()


def test_draft_is_used_only_when_it_is_the_newest(browser):
    page = browser.new_page()
    try:
        page.route("**/*", lambda route: route.fulfill(body='<body></body>', content_type="text/html"))
        page.goto('https://localhost/')
        page.add_script_tag(path=GAME / "saves.js")
        assert page.evaluate("""async () => {
          const store = await TaivalSaves.database();
          const profile = await TaivalSaves.create(store, new Blob(['private']), 'fi');
          let server, value;
          window.fetch = async (url, options) => {
            const body = JSON.parse(options.body);
            if (!body.stamp) return Response.json(server);
            throw Error('offline');
          };
          const engine = {freeze:()=>new Uint8Array(0x61000).fill(value),
                          battery:()=>new Uint8Array(0x20000).fill(value+1)};
          const open = (use=store) => TaivalSaves.open(use, profile, ()=>{});
          const values = async saves => (await Promise.all([saves.local(),saves.previous()])).map(one => one?.state[0]);
          // The page dies before a save is finished: only the draft gets written.
          const dying = (key,x) => key==='progress' && x ? new Promise(()=>{}) : store(key,x);
          const seen = {};
          value = 1;
          await (await open()).save(engine);
          const old = await store('progress');
          delete old.order; // as v6 left it
          await store('progress',old);
          await store('draft',[0]);
          let saves = await open(dying);
          value = 2;
          saves.save(engine);
          value = 3;
          saves.save(engine);
          await store('draft');
          seen.newest = await values(await open());
          const {stamp} = (await store('progress')).current;
          seen.battery = (await (await open()).local()).battery[0];
          seen.once = stamp===(await store('progress')).current.stamp;
          // A finished save beats an older draft, and the next one is numbered after both.
          saves = await open((key,x) => key==='draft' && x ? Promise.reject(Error('full')) : store(key,x));
          value = 4;
          await saves.save(engine);
          seen.failedDraft = await values(await open());
          await store('draft',[99,new Uint8Array(5)]);
          seen.broken = await values(await open());
          value = 5;
          (await open(dying)).save(engine);
          await store('draft');
          seen.afterBroken = await values(await open());
          // Nothing is finished if the storage is full: the draft waits for the next opening.
          value = 6;
          (await open(dying)).save(engine);
          await store('draft');
          await open((key,x) => x ? Promise.reject(Error('full')) : store(key)).catch(()=>{ seen.full = true; });
          seen.later = await values(await open());
          // A restored backup is newer than the draft it replaces.
          const progress = await store('progress');
          await store('progress',{...progress,conflict:true});
          const {stamp:other,ciphertext,base} = progress.previous;
          server = {stamp:other,ciphertext,revision:base+1};
          saves = await open();
          await saves.adopt(await saves.remote());
          seen.restored = (await values(await open()))[0];
          return seen;
        }""") == {'newest': [3, 1], 'battery': 4, 'once': True, 'failedDraft': [4, 3], 'broken': [4, 3],
                  'afterBroken': [5, 4], 'full': True, 'later': [6, 5], 'restored': 5}
    finally:
        page.close()


@pytest.mark.parametrize("scene", ["free:true,stationary:true", "message:'Hei'",
                                   "battle:true,message:'Osuma'"], ids=["walk", "talk", "battle"])
@pytest.mark.parametrize("way", ["chip", "back", "close", "switch"])
def test_leaving_keeps_the_last_step(browser, way, scene):
    context = browser.new_context(has_touch=True, viewport={"width": 360, "height": 740})
    base = 'https://localhost/games/taival/v19/'
    fakes = {
        'cartridge.js': "window.Cartridge = {open:async()=>'rom'};",
        # Bytes that do not compress, so the save is slow. The first ones count the steps.
        'engine.js': """window.startEngine = async () => {
            const state = new Uint8Array(0x61000), count = new DataView(state.buffer), memory = n => new DataView(new ArrayBuffer(n));
            for (let i=0; i<state.length; i+=65536) crypto.getRandomValues(state.subarray(i,i+65536));
            count.setUint32(0,0);
            window.steps = () => count.getUint32(0);
            const work = memory(0x40000);
            work.setUint32(0x36dfc,0x8000000,true);
            return {work, internal:memory(0x8000), rom:memory(64), picture:new Uint32Array(240*160),
              tick() { count.setUint32(0,steps()+1); localStorage.steps = steps(); },
              freeze:()=>state.slice(), battery:()=>new Uint8Array(0x20000),
              restore(bytes) { state.set(bytes); window.restored = steps(); }};
          };""",
        'reader.js': """window.gameReader = () => ({inspect:()=>({field:true,group:3,map:0,actor:0,x:4,y:3,facing:1,%s}),
            fighter:()=>({name:'Sumu',hp:12,max:18,level:5,species:1,moves:[]})});""" % scene,
        'art.js': "window.phoneArt = () => ({creature:()=>document.createElement('canvas'),draw() {},dress() {}});",
        'town.js': "window.townPresence = () => () => [];",
    }

    def serve(route):
        path = urlsplit(route.request.url).path
        name = path.split('/')[-1]
        if path.startswith('/games/taival/v19/') and name in fakes:
            route.fulfill(body=fakes[name], content_type='text/javascript')
        elif path.startswith('/games/taival/v19/'):
            route.fulfill(path=GAME / (name or 'index.html'))
        elif name in ('back.js', 'sulava.js'):
            route.fulfill(path=ROOT / 'public' / path.lstrip('/'))
        elif path == '/':
            route.fulfill(body='<p>Hylly</p>', content_type='text/html')
        else:
            route.abort()

    try:
        context.route('**/*', serve)
        context.set_default_timeout(8000)
        page = context.new_page()
        page.goto('https://localhost/')
        page.add_script_tag(path=GAME / 'saves.js')
        page.evaluate("""async () => {
          await TaivalSaves.create(await TaivalSaves.database(), new Blob(['test']), 'fi');
        }""")
        for start in ['Aloita', 'Jatka']:  # the second time over an earlier save
            page.goto(base)
            page.get_by_text(start, exact=True).tap()
            page.wait_for_function("window.steps && steps() > (window.restored || 0)+20")
            if way == 'chip':
                page.locator('#ai-pelit-back').tap()
                page.locator('#ai-pelit-valikko a').tap()
            elif way == 'back':
                page.go_back()
            elif way == 'close':
                page.close(run_before_unload=True)
                page = context.new_page()
            else:
                page.evaluate("""() => {
                  Object.defineProperty(document,'hidden',{get:()=>true});
                  document.dispatchEvent(new Event('visibilitychange'));
                }""")
                page.get_by_text('Puhelimessa · odottaa').wait_for()
            if way in ('chip', 'back'):
                page.get_by_text('Hylly').wait_for()
        last = page.goto('https://localhost/') and page.evaluate('+localStorage.steps')
        page.goto(base)
        page.get_by_text('Jatka', exact=True).tap()
        page.wait_for_function('window.restored')
        assert last > 40 and page.evaluate('restored') == last
    finally:
        context.close()


# A made-up cartridge: every letter is a column pattern of its own, and a window holds the words as dots.
INVENTED = """
  const work = new DataView(new ArrayBuffer(0x40000)), internal = new DataView(new ArrayBuffer(0x8000));
  const rom = new DataView(new ArrayBuffer(0x1000000));
  const reader = gameReader({ work, internal, rom },'fi'), { table } = reader;
  const code = c => c === ' ' ? 0 : c >= 'a' && c <= 'z' ? c.charCodeAt(0)+116 : c >= 'A' && c <= 'Z' ? c.charCodeAt(0)+122 :
    c >= '0' && c <= '9' ? c.charCodeAt(0)+113 : 0;
  const write = (p,words) => {
    const view = p>>>24 === 8 ? rom : work;
    [...words].forEach((c,i) => view.setUint8((p&0xffffff)+i,code(c)));
    view.setUint8((p&0xffffff)+words.length,255);
  };
  // A letter is 5 dots wide: a full column, its number in dots and a full column again.
  const dot = (c,x,y) => y < 10 && (x === 0 || x === 4 || (x < 4 && (x === 2 ? y < 8 && c>>y&1 : 0)));
  for (let c = 1; c < 256; c++) for (let y = 0; y < 14; y++) for (let x = 0; x < 5; x++) if (dot(c,x,y)) {
    const at = table.font-0x8000000+64*c+32*(y>>3)+2*(y&7);
    rom.setUint16(at,rom.getUint16(at,true) | 1<<(14-2*x),true);
  }
  const cb = value => internal.setUint32(0x30f4,value,true);
  const task = (callback,data=[]) => {
    internal.setUint32(0x5090,callback,true);
    internal.setUint8(0x5094,1);
    data.forEach(([at,value]) => internal.setUint16(0x5098+at,value,true));
  };
  internal.setUint32(0x5008,0x2010000,true);
  internal.setUint32(0x500c,0x2018000,true);
  internal.setUint8(0xf9c,1);
  work.setUint32(0x18f20,0x5a5a,true); // the game hides money and counts behind this number
  const window = 0x204b4+12*3, tiles = 0x8000;
  const showMenu = (words,cursor) => {
    [0,1,cursor,0,words.length-1,3,0,0,16].forEach((v,i) => work.setUint8(0x3ade4+i,v));
    work.setUint8(window+3,16);
    work.setUint8(window+4,2*words.length+1);
    work.setUint32(window+8,0x2000000+tiles,true);
    for (let i = 0; i < 32*16*(2*words.length+1); i++) work.setUint8(tiles+i,0x11);
    const put = (x,y) => {
      const at = tiles+32*((y>>3)*16+(x>>3))+4*(y&7)+(x>>1&3), shift = 4*(x&1);
      work.setUint8(at,work.getUint8(at)&~(15<<shift) | 2<<shift);
    };
    put(2,5+cursor*16);
    words.forEach((word,i) => [...word].forEach((letter,n) => {
      for (let x = 0; x < 5; x++) for (let y = 0; y < 14; y++) if (dot(code(letter),x,y)) put(8+6*n+x,1+16*i+y);
    }));
  };
"""


def setup_invented(page):
    page.goto("about:blank")
    for name in ["addresses", "reader"]:
        page.add_script_tag(path=GAME / (name + ".js"))


def test_menus_are_read_in_the_games_own_words(browser):
    page = browser.new_page()
    try:
        setup_invented(page)
        assert page.evaluate("() => {" + INVENTED + """
          cb(table.field);
          work.setUint8(0x36e10,88+2); // the place's number
          rom.setUint32(table.places-0x8000000+8,0x8700000,true);
          write(0x8700000,'SUMULA');
          task(table.startTask);
          work.setUint32(0x370f0,table.startMenu,true);
          const seen = [];
          for (const [words,cursor] of [[['LAUKKU','JOUKKO','POISTU'],0],[['LAUKKU','JOUKKO','POISTU'],2],[['OSTA','MYY'],1]]) {
            showMenu(words,cursor);
            const s = reader.inspect();
            seen.push([s.place,s.prompt,s.labels.join(),s.cursor]);
          }
          // Dots that are no letter: never a guessed button.
          work.setUint8(tiles+32*17+8,0x23);
          const broken = reader.inspect();
          showMenu(['OSTA'],0);
          work.setUint8(0x3ade6,5); // a cursor outside the menu
          return [seen,broken,reader.inspect()];
        }""") == [[["SUMULA", "menu", "LAUKKU,JOUKKO,POISTU", 0], ["SUMULA", "menu", "LAUKKU,JOUKKO,POISTU", 2],
                   ["SUMULA", "menu", "OSTA,MYY", 1]], {"strange": True}, {"strange": True}]
    finally:
        page.close()


def test_bag_shop_and_team_are_read(browser):
    page = browser.new_page()
    try:
        setup_invented(page)
        assert page.evaluate("() => {" + INVENTED + """
          const names = ['Marja','Kivi'], rows = 0x20000-0x4000, found = {};
          names.forEach((name,i) => write(0x2015000+16*i,name));
          names.forEach((_,i) => {
            work.setUint32(rows+8*i,0x2015000+16*i,true);
            work.setUint32(rows+8*i+4,i+1,true);
            rom.setUint16(table.things-0x8000000+44*(i+1)+16,100*(i+1),true);
          });
          work.setUint32(rows+20,0xfffffffe,true); // the row that only closes the list
          const list = cursor => {
            task(table.listData);
            internal.setUint32(0x5098,0x2000000+rows,true);
            [[12,3],[24,0],[26,cursor]].forEach(([at,v]) => internal.setUint16(0x5098+at,v,true));
            internal.setUint32(0x5090+40,table.lists[0],true);
            internal.setUint8(0x5094+40,1);
          };
          list(1);
          for (const pocket of [0,1,2]) {
            work.setUint16(0x3ad02,pocket,true);
            work.setUint32(0x3988c+8*pocket,0x2016000,true);
            [[7,0],[1,4]].forEach(([count,at]) => work.setUint16(0x16002+at,count^0x5a5a,true));
            cb(table.bag);
            const s = reader.inspect();
            found['pocket'+pocket] = [s.prompt,s.pocket,s.labels.join(),s.cursor];
          }
          cb(table.buy);
          work.setUint32(0x10290,3000^0x5a5a,true);
          const shop = reader.inspect();
          found.shop = [shop.money,shop.labels.join()];
          internal.setUint8(0x5094+40,0);
          task(table.amounts[0],[[16,3],[4,9]]);
          const amount = reader.inspect();
          found.amount = [amount.prompt,amount.count,amount.most];
          // The bag's last thing is still remembered: the shop and the computer ask about their own.
          work.setUint16(0x3ad30,1,true);
          rom.setUint32(table.things-0x8000000+44+20,0x8700100,true);
          rom.setUint32(table.things-0x8000000+88+20,0x8700200,true);
          write(0x8700100,'vanha');
          write(0x8700200,'kova');
          names.forEach((name,i) => write(table.things+44*(i+1),name));
          const about = screen => { cb(screen); return reader.inspect().message; };
          task(table.buyAmount,[[10,2],[2,1],[4,9]]);
          found.buying = about(table.buy);
          work.setUint16(0x10298+4*3,2,true); // the computer's fourth line
          task(table.amounts[0],[[10,0],[2,3],[16,1],[4,9]]);
          found.stored = about(table.itemPc);
          found.bag = about(table.bag);
          found.storedMenu = table.menus.map(callback => {
            task(callback,[[2,3]]);
            showMenu(['OTA','POIS'],0);
            return about(table.itemPc);
          }).every(words => words === 'Kivi\\nkova');

          work.setUint8(0x24029,6);
          for (let i = 0; i < 6; i++) {
            const p = 0x24284+100*i;
            write(0x2000008+p,'Pilvi'+i);
            work.setUint16(p+32,i+1,true);
            [[84,5],[80,i ? 0 : 3]].forEach(([at,v]) => work.setUint8(p+at,v));
            work.setUint16(p+86,10+i,true);
            work.setUint16(p+88,20,true);
          }
          work.setUint8(0x3b0a9,4);
          cb(table.party);
          task(table.partyInput);
          const team = reader.inspect();
          found.team = [team.prompt,team.team.map(m => m.name).join(),team.cursor,team.team[0].sick,team.team[5].hp];
          work.setUint16(0x24284+32,500,true);
          found.unknown = reader.inspect();
          return found;
        }""") == {
            "pocket0": ["list", 0, "Marja × 7,Kivi", 1], "pocket1": ["list", 1, "Marja × 7,Kivi", 1],
            "pocket2": ["list", 2, "Marja × 7,Kivi", 1], "shop": [3000, "Marja · 100 ¥,Kivi · 200 ¥"],
            "amount": ["amount", 3, 9], "buying": "Kivi\nkova", "stored": "Kivi\nkova", "bag": "Marja\nvanha",
            "storedMenu": True, "team": ["party", ",".join(f"Pilvi{i}" for i in range(6)), 4, 1, 15],
            "unknown": {"strange": True}}
    finally:
        page.close()


def test_field_moves_are_forgotten_only_at_the_move_deleter(browser):
    page = browser.new_page()
    try:
        setup_invented(page)
        read = page.evaluate("() => {" + INVENTED + """
          const p = 0x20000, moves = [15,33,57,0];
          work.setUint32(0x3b140,0x2000000+p,true);
          work.setUint8(p+0x3288,2);
          cb(table.moveScreen);
          task(table.forget);
          [[15,'Raivaus'],[33,'Loikka'],[57,'Aalto'],[40,'Tuuli']].forEach(([id,name]) => write(table.attacks+13*id,name));
          moves.forEach((id,i) => work.setUint16(p+0x3258+2*i,id,true));
          return [40,0].map(added => {
            work.setUint16(p+0x3260,added,true);
            const s = reader.inspect();
            return [s.prompt,s.message,s.labels];
          });
        }""")
        assert read == [["forget", "Tuuli", ["", "Loikka", "", ""]], ["forget", "", ["Raivaus", "Loikka", "Aalto", ""]]]
        setup_phone(page)
        assert page.evaluate("""read => read.map(([prompt,message,labels]) => {
          scene = {screen:true,prompt,message,labels,cursor:0};
          step(5);
          return [el('speech').textContent,live()];
        })""", read) == [
            ["Uusi liike: Tuuli\nMinkä vanhan liikkeen tilalle?", ["Loikka", "Älä opettele"]],
            ["Mikä liike unohdetaan?", ["Raivaus", "Loikka", "Aalto", "Takaisin"]]]
    finally:
        page.close()


def test_menu_button_bag_team_and_shop_on_the_phone(browser):
    page = browser.new_page()
    try:
        setup_phone(page)
        for width, height in [(360, 640), (360, 740), (740, 360)]:
            page.set_viewport_size({"width": width, "height": height})
            assert page.evaluate("""() => {
              const button = word => [...document.querySelectorAll('#panel button:not(.off)')]
                .find(b=>b.offsetParent && b.textContent.startsWith(word));
              const pressed = (words,n=40) => {
                const from = keys.length;
                for (const word of words) button(word).click();
                step(n);
                return keys.slice(from).filter(Boolean).join();
              };
              const seen = {};
              scene = {field:true,group:3,map:0,actor:0,x:4,y:3,stationary:true,free:true,place:'Sumula'};
              step(4);
              seen.place = el('place').textContent;
              const from = keys.length;
              el('menu').click();
              step(4);
              seen.menu = keys.slice(from).filter(Boolean).join();
              // A long pocket: the game's cursor walks to a far line, and only then takes it.
              const labels = Array.from({length:30},(_,i)=>'Marja '+i);
              const bag = {screen:true,prompt:'list',labels,cursor:0,pocket:0,money:null};
              answer = key => { scene = {...scene,cursor:scene.cursor+(key==='down')-(key==='up')}; };
              scene = bag;
              step(4);
              seen.pockets = [el('speech').textContent,button('Avain').textContent];
              const last = button('Marja 29');
              last.scrollIntoView();
              const r = last.getBoundingClientRect(), b = el('back').getBoundingClientRect();
              seen.reachable = r.top>=0 && r.bottom<=innerHeight && b.bottom<=innerHeight && b.height>=40 &&
                document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===last;
              const far = pressed(['Marja 29']);
              seen.far = far === Array(29).fill('down').join()+',a';
              seen.next = pressed(['Avain']);
              // The list changes under the finger: nothing is taken.
              answer = key => { if (key==='down') scene = {...bag,prompt:'menu',labels:['Käytä'],cursor:0}; };
              scene = {...bag};
              step(4);
              seen.changed = pressed(['Marja 5']);
              answer = null;
              scene = {...bag,pocket:null,money:3000,labels:['Marja · 100 ¥']};
              step(4);
              seen.shop = el('speech').textContent;
              scene = {screen:true,prompt:'amount',message:'Montako?',count:1,most:12};
              answer = key => { scene = {...scene,count:scene.count+(key==='up')+10*(key==='right')}; };
              step(4);
              seen.amount = [pressed(['+1','+10','+1','Valitse']).split(',').filter(k=>k!=='a').join(),scene.count];
              const team = Array.from({length:6},(_,i)=>({species:i+1,name:'Pilvi'+i,level:5,hp:9,max:18,sick:0}));
              scene = {screen:true,prompt:'party',team,cursor:0,message:''};
              answer = key => { scene = {...scene,cursor:scene.cursor+(key==='down')}; };
              step(4);
              const cards = [...document.querySelectorAll('#choices .mon')].filter(b=>b.offsetParent);
              seen.cards = [cards.length,cards.every(c=>c.textContent.includes('9/18')),pressed(['Pilvi5'])];
              answer = null;
              return seen;
            }""") == {
                "place": "Sumula", "menu": "start", "pockets": ["Tavarat", "Avainesineet ›"], "reachable": True,
                "far": True, "next": "right", "changed": "down", "shop": "Rahaa 3000 ¥",
                "amount": ["up,right,up", 13], "cards": [6, True, "down,down,down,down,down,a"]}
    finally:
        page.close()


def test_first_tap_after_a_slow_screen_and_the_brake_on_a_slope(browser):
    page = browser.new_page(viewport={"width": 360, "height": 640})
    try:
        setup_phone(page)
        assert page.evaluate("""() => {
          // A slow screen opens with the last press still held: the game goes on until it has seen the key come up.
          const team = [{species:1,name:'Pilvi',level:5,hp:9,max:18,sick:0}];
          let slow = 3;
          answer = () => { if (slow && !--slow) scene = {...scene,held:false}; };
          scene = {screen:true,prompt:'party',team,cursor:0,held:true};
          step(6);
          el('choices').children[0].click();
          let from = keys.length;
          step(6);
          const first = keys.slice(from).filter(Boolean);
          // A bicycle rolls down a slope: a tap brakes, and the menu opens when it stands.
          const slope = {field:true,group:3,map:0,actor:0,x:4,y:3,facing:1,free:true,stationary:false,rolling:true};
          let braked = 0;
          answer = key => {
            braked = key==='b' ? braked+1 : 0;
            if (key==='start') { scene = {field:true,prompt:'menu',labels:['Laukku'],cursor:0}; answer = null; }
            else scene = braked>3 ? {...slope,stationary:true,rolling:false} : slope;
          };
          scene = slope;
          step(4);
          el('menu').click();
          from = keys.length;
          step(20);
          return [first,[...new Set(keys.slice(from).filter(Boolean))],el('choices').children[0].textContent];
        }""") == [["a"], ["b", "start"], "Laukku"]
    finally:
        page.close()


def test_one_touch_through_a_door(browser):
    page = browser.new_page(viewport={"width": 360, "height": 740})
    try:
        setup_phone(page)
        page.evaluate("""() => {
          const stick = el('stick'), box = stick.getBoundingClientRect(), walking = scene;
          stick.setPointerCapture = () => {};
          const finger = (type,x=0,y=-40) => stick.dispatchEvent(new PointerEvent(type,{pointerId:1,
            clientX:box.x+box.width/2+x,clientY:box.y+box.height/2+y}));
          const leaning = axis => parseFloat(stick.style.getPropertyValue('--'+axis)) || 0;
          for (const end of ['hold','move','pointerup','pointercancel','lostpointercapture','resize','pagehide',
                             'talk','choice','battle','menu','backup']) {
            finger('pointerdown');
            step(2);
            scene = {...walking,free:false,passing:true};
            step(2);
            keys.length = 0;
            scene = {passing:true};
            step(3);
            if (leaning('y')>=0 || el('walk').hidden) throw Error('lost touch');
            if (end==='move') {
              finger('pointermove',40,0);
              if (leaning('x')<=0) throw Error('knob');
            } else if (['resize','pagehide'].includes(end)) dispatchEvent(new Event(end));
            else if (['talk','choice','battle','menu','backup'].includes(end)) {
              scene = {talk:{field:true,message:'Hei!'},choice:{field:true,prompt:'yes'},
                battle:{battle:true},menu:{screen:true,prompt:'list',labels:['A']},backup:{strange:true}}[end];
              step(36);
              if (end==='backup' && el('backup').hidden) throw Error(end);
            } else if (end!=='hold') finger(end);
            scene = {...walking,free:false,passing:true};
            step(2);
            if (keys.some(Boolean)) throw Error('press during '+end);
            scene = walking;
            step(18);
            const expected = {hold:'up',move:'right'}[end];
            if (keys.find(Boolean)!==expected || (!expected && (leaning('x') || leaning('y')))) throw Error(end);
            finger('pointerup');
            step(8);
          }
          for (const [x,facing,expected] of [[-40,4,null],[40,3,null],[-40,3,'left'],[40,4,'right']]) {
            finger('pointerdown',x,0);
            step(3);
            scene = {...walking,free:false,passing:true,stairsOut:true,facing:1};
            step(1); // the exit can start facing down
            scene.facing = facing;
            step(3);
            keys.length = 0;
            scene = walking;
            step(32);
            if (leaning('x')*x<=0) throw Error('lost stair touch');
            if (expected) {
              if (keys.find(Boolean)!==expected) throw Error('walk on '+expected);
            } else {
              if (keys.some(Boolean)) throw Error('back down the stairs '+x);
              finger('pointermove',0,40);
              step(12);
              if (!keys.includes('down')) throw Error('turn after stairs');
            }
            finger('pointerup');
            step(8);
          }
        }""")
    finally:
        page.close()


def test_thumb_stays_down_while_a_boulder_moves(browser):
    page = browser.new_page(viewport={"width": 360, "height": 640})
    try:
        setup_phone(page)
        assert page.evaluate("""() => {
          const stick = el('stick'), r = stick.getBoundingClientRect(), x = r.x+r.width/2, y = r.y+r.height/2;
          stick.setPointerCapture = () => {};
          const finger = (type,dy) => stick.dispatchEvent(new PointerEvent(type,{pointerId:1,clientX:x,clientY:y+dy}));
          const walking = scene, leaning = () => !!stick.style.getPropertyValue('--y');
          finger('pointerdown',0);
          finger('pointermove',-50);
          step(2);
          scene = {...walking,free:false,busy:true};
          step(5);
          const pushing = [leaning(),stick.classList.contains('off')];
          scene = {...walking,free:false};
          step(2);
          return [pushing,leaning()];
        }""") == [[True, False], False]
    finally:
        page.close()


def test_only_what_is_in_view_is_drawn_and_a_dark_cave_is_dark(browser):
    page = browser.new_page()
    try:
        page.add_script_tag(path=GAME / 'art.js')
        assert page.evaluate("""() => {
          const memory=n=>new DataView(new ArrayBuffer(n));
          const work=memory(0x40000), internal=memory(0x8000), video=memory(0x18000), rom=memory(0x4000);
          const canvas=document.body.appendChild(document.createElement('canvas'));
          canvas.width=canvas.height=184;
          const art=phoneArt({work,internal,video,rom},{},canvas), size=100;
          work.setUint32(0x36dfc,0x8000000,true);
          internal.setUint32(0x5040,size+15,true);
          internal.setUint32(0x5048,0x2000000,true);
          internal.setUint32(0x5008,0x203f000,true);
          for (const i of [0,4]) rom.setUint32(i,size,true);
          for (const i of [8,16,20,76,84]) rom.setUint32(i,0x8000040,true);
          rom.setUint16(24,257,true);
          const read=work.getUint16.bind(work), cells=new Set();
          work.getUint16=(at,little)=>{ if (at<2*(size+15)*(size+14)) cells.add(at/2); return read(at,little); };
          const has=(x,y)=>cells.has((y+7)*(size+15)+x+7);
          art.draw({actor:0,point:{x:50,y:50}},1000,[]);
          const first=[cells.size<size*size/20,has(50,50),has(45,48),has(55,55),has(80,50),has(50,90)];
          cells.clear();
          art.draw({actor:0,point:{x:80,y:50}},1200,[]);
          first.push(has(80,50),has(50,50));
          // The same square number can have new pixels. Stay still, then revisit the old view.
          video.setUint8(0,1);
          work.setUint16(0x371fa,31,true);
          const ctx=canvas.getContext('2d'), arc=ctx.arc.bind(ctx), circles=[];
          for (const [now,x] of [[1400,80],[1600,50]]) {
            art.draw({actor:0,glide:1200,point:{x,y:50}},now,[]);
            first.push(ctx.getImageData(92,66,1,1).data[0]);
          }
          ctx.arc=(...a)=>{ circles.push(a.slice(0,3)); arc(...a); };
          for (const dark of [0,1,4,8]) {
            work.setUint8(0x3f030,dark);
            art.draw({actor:0,point:{x:80,y:50}},1800,[]);
          }
          return [first,circles,[...ctx.getImageData(1,1,1,1).data]];
        }""") == [[True, True, True, True, False, False, True, False, 255, 255],
                  [[1288, 808, 72], [1288, 808, 24], [1288, 808, 24]], [0, 0, 0, 255]]
    finally:
        page.close()


# Three invented areas: first, then beside it one with other second pictures, and a third below that one.
AREAS = """() => {
  const memory = n => new DataView(new ArrayBuffer(n));
  const work = memory(0x40000), internal = memory(0x8000), video = memory(0x18000), rom = memory(0x4000);
  const at = p => p+0x8000000;
  const solid = (view,p) => { for (let i=0; i<32; i++) view.setUint8(p+i,0x11); };
  const colors = {green:31<<5,white:0x7fff,grey:0x3def,red:31,blue:31<<10};
  const main = 0x100, sets = {first:0x200,beside:0x280};
  rom.setUint32(main+12,at(0x1000),true);
  rom.setUint32(main+20,at(0x3000),true);
  for (let id=1; id<4; id++) { // 1 green, 2 white, 3 grey
    solid(video,id*32);
    work.setUint16(0x371f8+32*(id-1)+2,Object.values(colors)[id-1],true);
    for (let i=0; i<8; i++) rom.setUint16(0x1000+16*id+2*i,id|(id-1)<<12,true);
  }
  for (const [i,name] of ['first','beside'].entries()) {
    const set = sets[name], sheet = 0x300+i*64, palette = 0x400+i*0x200;
    rom.setUint32(set+4,at(sheet),true);
    rom.setUint32(set+8,at(palette),true);
    rom.setUint32(set+12,at(0x1000),true);
    rom.setUint32(set+20,at(0x3000),true);
    rom.setUint32(sheet,32*256+16,true);
    for (let k=0; k<32; k++) rom.setUint8(sheet+5+k+(k>>3),0x11);
    rom.setUint16(palette+7*32+2,colors[['red','blue'][i]],true);
  }
  for (let i=0; i<8; i++) rom.setUint16(0x1000+2*i,640|7<<12,true); // square 640 is the first of either second set
  const joins = {first:[[4,2,1]],beside:[[3,-2,0],[1,0,2]],below:[[2,0,1]]}, areas = {};
  rom.setUint32(0x20,at(0x40),true);
  for (const [i,[name,second,square,border]] of [['first','first',640,2],['beside','beside',640,3],['below','first',1,3]].entries()) {
    const layout = 0x800+i*32, header = 0x900+i*32, list = 0xa00+i*64, squares = 0xb00+i*256;
    areas[name] = {layout,header,list,second,squares};
    [10,10,at(0xe00+i*8),at(squares),at(main),at(sets[second])].forEach((v,k) => rom.setUint32(layout+4*k,v,true));
    rom.setUint16(layout+24,257,true);
    rom.setUint16(0xe00+i*8,border,true);
    for (let k=0; k<100; k++) rom.setUint16(squares+2*k,square,true);
    rom.setUint32(0x40+4*i,at(header),true);
    rom.setUint32(header,at(layout),true);
    rom.setUint32(header+12,at(list),true);
    rom.setUint32(list,joins[name].length,true);
    rom.setUint32(list+4,at(list+8),true);
    joins[name].forEach(([way,aside,map],k) => {
      rom.setUint8(list+8+12*k,way);
      rom.setInt32(list+12+12*k,aside,true);
      rom.setUint8(list+17+12*k,map);
    });
  }
  rom.setUint16(areas.beside.squares+2*(3*10+1),1,true); // a square of the shared pictures in the second area
  internal.setUint32(0x5040,25,true);
  internal.setUint32(0x5048,0x2000000,true);
  internal.setUint32(0x5008,0x2010000,true);
  const enter = (name,strip=1023) => {
    const { layout, list, second, squares } = areas[name];
    work.setUint32(0x36dfc,at(layout),true);
    work.setUint32(0x36e08,at(list),true);
    for (let y=-7; y<17; y++) for (let x=-7; x<18; x++) {
      const inside = x>=0 && y>=0 && x<10 && y<10;
      work.setUint16(2*((y+7)*25+x+7),inside ? rom.getUint16(squares+2*(y*10+x),true) : strip,true);
    }
    solid(video,640*32);
    work.setUint16(0x371f8+7*32+2,colors[second==='first' ? 'red' : 'blue'],true);
  };
  const phone = () => {
    const canvas = document.body.appendChild(document.createElement('canvas'));
    canvas.width = canvas.height = 184;
    const art = phoneArt({work,internal,video,rom},{maps:at(0x20)},canvas), ctx = canvas.getContext('2d');
    let shown;
    return {
      draw(x,y,now) { shown = {x,y}; art.draw({actor:0,point:shown},now,[]); },
      color(x,y) {
        const [r,g,b] = ctx.getImageData(92+16*(x-shown.x),Math.round(184*0.36-shown.y*16-8)+16*y+8,1,1).data;
        const key = (r>>3)+(g>>3<<5)+(b>>3<<10);
        return Object.keys(colors).find(name => colors[name]===key) || key;
      },
      picture: () => canvas.toDataURL(),
    };
  };
  return {rom,video,work,areas,main,sets,enter,phone,at};
}"""


def test_neighbours_are_seen_past_the_edge_and_stay_when_the_area_changes(browser):
    page = browser.new_page()
    try:
        page.add_script_tag(path=GAME / 'art.js')
        assert page.evaluate("""areas => {
          const { video, work, enter, phone } = eval(areas)();
          enter('first');
          const { draw, color, picture } = phone();
          draw(9,5,1000);
          const seen=[color(9,5),color(10,5),color(14,11),color(11,5),color(12,12),color(14,1),color(8,11)];
          const plain=CanvasRenderingContext2D.prototype.drawImage;
          let painted=0;
          CanvasRenderingContext2D.prototype.drawImage=function(...a) {
            if (this.canvas.width===304) painted++;
            return plain.apply(this,a);
          };
          draw(10,5,2000);
          const before=picture();
          painted=0;
          enter('beside');
          video.setUint32(640*32,0,true); // the new pictures arrive a moment later
          draw(0,3,2010);
          const crossed=[painted,picture()===before];
          enter('beside');
          draw(0,3,2200);
          crossed.push(painted,picture()===before,color(-1,3));
          enter('first');
          draw(10,5,2210);
          draw(10,5,2400);
          crossed.push(painted,picture()===before);
          // Water moves in the neighbour too.
          for (let i=0; i<32; i++) video.setUint8(32+i,0x22);
          work.setUint16(0x371f8+4,31,true);
          draw(10,5,2600);
          crossed.push(color(11,5),color(12,12));
          // A flight to a joined area far from the edge shows nothing of the old place, not even for a moment.
          enter('beside');
          draw(9,9,2610);
          const flown=picture(), fresh=phone();
          fresh.draw(9,9,0);
          return [seen,crossed,flown===fresh.picture()];
        }""", AREAS) == [['red', 'blue', 'blue', 'green', 'green', 'grey', 'white'],
                         [0, True, 0, True, 'red', 0, True, 'red', 'red'], True]
    finally:
        page.close()


def test_a_neighbour_that_cannot_be_read_leaves_the_games_own_strip(browser):
    page = browser.new_page()
    try:
        page.add_script_tag(path=GAME / 'art.js')
        assert page.evaluate("""areas => {
          const breaks={
            list:w=>w.rom.setUint32(w.areas.first.list+4,0,true),
            header:w=>w.rom.setUint32(0x44,0x9ffffff,true),
            direction:w=>w.rom.setUint8(w.areas.first.list+8,5),
            width:w=>w.rom.setUint32(w.areas.beside.layout,0,true),
            size:w=>w.rom.setUint32(w.areas.beside.layout+4,1<<20,true),
            squares:w=>w.rom.setUint32(w.areas.beside.layout+12,0,true),
            border:w=>w.rom.setUint16(w.areas.beside.layout+24,0,true),
            main:w=>w.rom.setUint32(w.areas.beside.layout+16,w.at(w.sets.first),true),
            pictures:w=>w.rom.setUint8(0x340,0x11),
            colours:w=>w.rom.setUint32(w.sets.beside+8,0,true),
          };
          return Object.entries(breaks).filter(([,spoil])=>{
            const w=eval(areas)();
            spoil(w);
            const seen=[1,1023].flatMap(strip=>{
              w.enter('first',strip);
              const {draw,color}=w.phone();
              draw(9,5,0);
              return [color(9,5),color(10,5),color(14,11)];
            });
            return String(seen)!=='red,green,green,red,white,white';
          }).map(([name])=>name);
        }""", AREAS) == []
    finally:
        page.close()


def test_grass_stays_on_its_square_and_healing_machine_animates(browser):
    page = browser.new_page()
    try:
        for name in ['addresses', 'art']:
            page.add_script_tag(path=GAME / (name + '.js'))
        page.evaluate(WORLD)
        assert page.evaluate("""() => ['fi','en'].map(lang=>{
          const {work,rom,internal}=world, video=new DataView(new ArrayBuffer(0x18000));
          world.map(['...']);
          world.start(0,0);
          rom.setUint32(8,0x8000080,true);
          rom.setUint16(24,257,true);
          rom.setUint32(76,0x8000080,true);
          rom.setUint32(256,2,true);
          internal.setUint32(0x5008,0x2001000,true);
          const canvas=document.body.appendChild(document.createElement('canvas'));
          canvas.width=canvas.height=184;
          const art=phoneArt({work,rom,internal,video},taivalAddresses[lang],canvas);
          const ctx=canvas.getContext('2d'), draws=[];
          ctx.drawImage=(image,x,y)=>{
            if (image.width===8) draws.push([x,y,...image.getContext('2d').getImageData(0,0,1,1).data.slice(0,2)]);
          };
          const show=(now,x=0.75,y=0)=>{
            draws.length=0;
            art.draw({...world.scene(),point:{x,y}},now,[]);
            return draws.filter(([left,top])=>left!==4+16*x || top!==8+16*y);
          };
          const sprite=(i,code,x,y)=>{
            const p=0x2063c+i*68;
            work.setUint8(p+62,1);
            work.setUint32(p+28,code,true);
            work.setUint16(p+32,x,true);
            work.setUint16(p+34,y,true);
            work.setUint16(p+4,1,true);
            return p;
          };
          const grass=sprite(1,lang==='fi'?0x080db3fd:0x080db3ed,120,80);
          work.setUint8(grass+53,255);
          for (const k of [48,50]) work.setUint16(grass+k,7,true);
          video.setUint8(65568,1);
          work.setUint16(0x377fa,31,true);
          const seen=[show(0)];
          video.setUint8(65568,2);
          work.setUint16(0x377fc,992,true);
          seen.push(show(20,1,0.5)); // the old patch still moves behind a diagonal step
          work.setUint16(grass+48,8,true);
          seen.push(show(30,1.5));
          seen.push(show(35,2)); // already on bare ground
          work.setUint8(grass+62,0);
          seen.push(show(40));
          const ball=sprite(2,0x080841d9,93,36);
          seen.push(show(60));
          work.setUint16(0x377fc,1023,true);
          const monitor=sprite(3,0x0808424d,128,24);
          work.setUint8(sprite(4,0x080841d9,99,36)+1,192); // invalid shape
          seen.push(show(80));
          work.setUint8(monitor+62,5);
          work.setUint8(ball+62,0);
          seen.push(show(100));
          work.setUint8(0x2063c+4*68+62,0);
          return seen;
        })""") == [[[[4, 4, 255, 0]], [[4, 4, 0, 255]], [[20, 4, 0, 255]], [[20, 4, 0, 255]], [], [[-23, -40, 0, 255]],
                    [[12, -52, 255, 255], [-23, -40, 255, 255]], []]] * 2
    finally:
        page.close()


def test_town_only_advertises_fresh_idle_walkers(browser):
    page = browser.new_page()
    try:
        setup_town(page)
        assert page.evaluate("""() => {
          town.event=(...args)=>window.notice=args;
          town(pose,null,true);
          current.receive('3,0',[[2,80,128,1,'Kai',9],[3,80,128,1,'Kai']]);
          const peers=town(pose,null,true).map(p=>[p.id,p.ready]);
          now+=210;
          town({},null,false);
          now+=210;
          town(pose,null,true);
          const fresh=town.token();
          current.receive('pair','invite',12,'Kai',fresh);
          const invite=notice;
          current.bufferedAmount=1025;
          town.send('accept',12);
          return [current.sent.map(m=>[m[0],m[7]]),peers,invite,current.closed,notice];
        }""") == [[[18, 1], [18, 0], [18, 2]], [[2, 9], [None, None]],
                  ['invite', 12, 'Kai', 2], True, ['lost']]
    finally:
        page.close()


def test_link_guest_chooses_after_leader_acknowledges(browser):
    page = browser.new_page()
    try:
        for name in ['addresses', 'reader']:
            page.add_script_tag(path=GAME / (name + '.js'))
        assert page.evaluate("""() => ['fi','en'].map(lang=>{
          const work=new DataView(new ArrayBuffer(0x40000)), internal=new DataView(new ArrayBuffer(0x8000));
          const rom=new DataView(new ArrayBuffer(0x1000000)), reader=gameReader({work,internal,rom},lang,1);
          internal.setUint32(0x30f4,reader.table.battle,true);
          internal.setUint32(0x4fe4,reader.table.actions[0],true);
          work.setUint32(0x23bc8,32,true);
          const choice=reader.inspect();
          work.setUint16(0x23bd0,2,true);
          work.setUint16(0x24284+200+88,20,true);
          work.setUint16(0x24284+200+86,7,true);
          const p=0x22bc4+512;
          work.setUint8(p,20);
          work.setUint8(p+4,1);
          work.setUint8(p+12,3);
          const guest=reader.fighter(1);
          return [choice.prompt,choice.battler,guest.hp,guest.moves[0].pp];
        })""") == [['actions', 1, 7, 3]] * 2
    finally:
        page.close()


def test_friend_battle_is_disposable_and_only_confirmed_results_count(browser):
    page = browser.new_page(viewport={"width": 360, "height": 740})
    try:
        setup_phone(page, battle=True)
        page.evaluate("""() => {
          window.ask=id=>presence.event('invite',id,'Kai',7);
          ask(5);
        }""")
        page.get_by_text("Kieltäydy").click()
        assert page.evaluate('sent') == [['cancel', 5]]
        page.get_by_text("Jatka", exact=True).click()
        page.evaluate("step(); ask(6)")
        page.get_by_text("Hyväksy").click()
        page.evaluate("presence.event('prepare',6,1)")
        assert page.evaluate("sent.at(-1)") == ['ready', 6]
        page.evaluate("window.before=keys.length; presence.event('start',6); step(5)")
        assert page.evaluate("live()") == ['Taistele', 'Joukkue']
        assert 'Sumu' in page.locator('#hero').inner_text()
        page.evaluate("window.resized=false; window.onresize=()=>{ step(4); window.resized=true; }")
        page.set_viewport_size({"width": 740, "height": 360})
        page.wait_for_function("resized", polling=20)
        page.evaluate("step(4)")
        page.get_by_text('Taistele', exact=True).click()
        page.evaluate("step(4); el('save').click(); turn.prompt=null; turn.message='Kesken'; step(3)")
        assert page.locator('#speech').inner_text() == 'Kesken'
        page.evaluate("window.ending=true; step(3)")
        assert page.locator('#speech').inner_text() == 'Odotetaan…'
        page.evaluate("turn.message='Pakeni'; window.result=2; step(20)")
        assert page.locator('#speech').inner_text() == 'Odotetaan…'
        assert page.evaluate("[presses.includes('a'),keys.length===before,checkpoints,sent.at(-1)]") == [
            True, True, ['walk'], ['result', 6, 2]]
        assert not page.get_by_text('Voitit!').is_visible()
        page.evaluate("presence.event('end',6,2)")
        assert page.get_by_text("Voitit!").is_visible()
        page.get_by_text("Jatka", exact=True).click()
        page.evaluate("step(3); el('save').click()")
        assert page.evaluate("[keys.length>before,checkpoints]") == [True, ['walk', 'walk']]
    finally:
        page.close()


@pytest.mark.parametrize('exit_reason', ['failed', 'lost', 'pagehide'])
def test_link_cancel_during_checkpoint(browser, exit_reason):
    page = browser.new_page()
    try:
        setup_phone(page, battle=True)
        page.evaluate("""() => {
          window.saving=new Promise(resolve=>window.finishSave=resolve);
          presence.event('invite',8,'Kai',7);
          el('match').querySelector('button').click();
          presence.event('prepare',8,1);
        }""")
        if exit_reason == 'lost':
            page.evaluate("presence.event('lost')")
        if exit_reason == 'pagehide':
            page.evaluate("dispatchEvent(new Event('pagehide'))")
        page.evaluate("ok=>finishSave(ok)", exit_reason != 'failed')
        assert page.get_by_text('Ottelu peruttu').is_visible()
        assert page.evaluate("sent") == [['accept', 8]] + ([] if exit_reason == 'lost' else [['cancel', 8]])
    finally:
        page.close()


def test_tap_tracks_identity_and_retires_unanswered_request(browser):
    page = browser.new_page(viewport={"width": 360, "height": 740})
    try:
        setup_phone(page, battle=True)
        assert page.evaluate("""() => {
          const main=document.querySelector('main');
          const tap=(type,x=110)=>main.dispatchEvent(new PointerEvent('pointer'+type,{clientX:x,clientY:100}));
          const labels=[3,9].map(id=>{
            const label=el('names').appendChild(document.createElement('span'));
            label.style.transform='translate(100px,80px)';
            label.textContent='Kai';
            label.peer={name:'Kai',id,ready:8};
            label.height=30;
            return label;
          });
          tap('down'); tap('move',130); tap('up');
          if (!el('match').hidden) throw Error('drag');
          tap('down');
          labels[0].peer.ready=10;
          labels[1].hidden=true;
          tap('up');
          if (!el('match').hidden) throw Error('old walker');
          labels[1].hidden=false;
          tap('down'); tap('up');
          const buttons=el('match').querySelectorAll('button');
          if (buttons.length!==3) throw Error('overlap');
          buttons[1].click();
          el('match').querySelector('button').click();
          presence.event('waiting',42,'Kai',1);
          presence.event('prepare',42,0);
          return [sent,checkpoints];
        }""") == [[['invite', 1, 'battle', 7, 9, 8], ['withdraw', 1]], []]
    finally:
        page.close()


def test_link_leave_while_waiting_does_not_count_as_a_win(browser):
    page = browser.new_page()
    try:
        setup_phone(page, battle=True)
        page.evaluate("""() => {
          presence.event('invite',6,'Kai',7);
          el('match').querySelector('button').click();
          presence.event('prepare',6,1);
        }""")
        page.evaluate("""() => {
          presence.event('start',6);
          step(120,1000);
          el('exitMatch').click();
          presence.event('end',6,2);
        }""")
        assert page.evaluate('sent.at(-1)') == ['cancel', 6]
        assert page.get_by_text('Ottelu peruttu').is_visible()
        assert page.evaluate('checkpoints') == ['walk']
    finally:
        page.close()


@pytest.mark.parametrize('outcome', ['committed', 'cancelled'])
def test_trade_recovery_before_drafts_and_previous(browser, outcome):
    page = browser.new_page()
    try:
        page.route("**/*", lambda route: route.fulfill(body='<body></body>', content_type="text/html"))
        page.goto('https://localhost/')
        page.add_script_tag(path=GAME / 'saves.js')
        assert page.evaluate("""async outcome => {
          const store = await TaivalSaves.database();
          const profile = await TaivalSaves.create(store,new Blob(['mine']),'fi');
          const open = async (use=store)=>TaivalSaves.open(use,await store('profile'),()=>{});
          const engine = n=>({freeze:()=>new Uint8Array(0x61000).fill(n),battery:()=>new Uint8Array(0x20000).fill(n+1)});
          let server, receipt, offline, uploads=0;
          const trade = 'd'.repeat(32);
          window.fetch = async (_,options)=>{
            if (offline) throw Error('offline');
            const body = JSON.parse(options.body);
            if (body.action==='bind') return Response.json({bound:true});
            if (body.action==='register') return Response.json({outcome:'open',base:body.base});
            if (body.action==='history') return Response.json({latest:outcome==='committed'?receipt:null});
            if (body.action==='cancel') return Response.json(receipt);
            if (body.action==='stage') {
              uploads++;
              const progress = await store('progress');
              if ((await store('profile')).trade!==trade || progress.upload.stamp!==body.stamp ||
                  progress.current.stamp!==server.stamp) throw Error('missing marker');
              if (outcome==='committed') server = {...body,revision:body.base+1};
              receipt = {outcome,base:body.base,stamp:body.stamp};
              offline = true;
              throw Error('lost');
            }
            if (!body.stamp) return Response.json(server);
            server = {...body,revision:body.base+1};
            return Response.json({revision:server.revision,head:server.revision});
          };
          const saves = await open();
          await saves.save(engine(1));
          const prepared = await saves.prepare(trade,'ticket');
          const old = await store('progress'), draft = await store('draft');
          const submit = await prepared.register(engine(2));
          const version = async ()=>(await indexedDB.databases()).find(d=>d.name==='taival').version;
          if (await version()!==1 || prepared.frozen.state[0]!==1) return false;
          try { await submit(); } catch(e) { if(e.message!=='lost') throw e; }
          if (uploads!==1 || await version()!==2) return false;
          const legacy = indexedDB.open('taival',1);
          if (!await new Promise(r=>{legacy.onerror=()=>r(true); legacy.onsuccess=()=>r(false);})) return false;
          try { await open(); return false; } catch(e) { if(e.message!=='waiting') throw e; }
          offline = false;
          const fail = Object.assign((k,v)=>k==='boundary'?Promise.reject(Error('full')):store(k,v),{upgrade:store.upgrade});
          try { await open(fail); return false; } catch(e) { if(e.message!=='waiting') throw e; }
          if (!(await store('profile')).trade) return false;
          let recovered = await open();
          const expected = outcome==='committed'?2:1;
          if ((await recovered.local()).state[0]!==expected || recovered.hasPrevious) return false;
          if (expected===2) {
            await store('draft',[999,...draft.slice(1)]);
            await store('progress',{...await store('progress'),previous:old.current});
            recovered = await open();
            if ((await recovered.local()).state[0]!==2 || await recovered.previous() || recovered.hasPrevious) return false;
            await store('progress',old);
            recovered = await open();
            if ((await recovered.local()).state[0]!==2) return false;
          }
          offline = true;
          await recovered.save(engine(3));
          recovered = await open();
          return (await recovered.local()).state[0]===3 && (await recovered.previous()).battery[0]===expected+1;
        }""", outcome)
    finally:
        page.close()


def trade_phone(page, count=6):
    page.route("**/*", lambda route: route.fulfill(body='<body></body>', content_type="text/html"))
    page.goto('https://localhost/')
    setup_phone(page, battle=True)
    for path in [ROOT / 'public/lib/taival-1/blocks.js', ROOT / 'public/lib/vaihto-1/trade.js', GAME / 'trade.js']:
        page.add_script_tag(path=path)
    page.evaluate("""count=>{
      engine.internal.setUint32(0x5008,0x2000000,true);
      engine.internal.setUint32(0x500c,0x2000000,true);
      engine.work.setUint8(0x24029,count);
      for (let i=0;i<count;i++) {
        const bytes=new Uint8Array(engine.work.buffer,0x24284+i*100,100);
        bytes.fill(187,8,18);
        bytes[18]=bytes[19]=2;
        bytes.fill(188,20,27);
        bytes[32]=i?i:64;
        bytes[44]=bytes[52]=1;
        bytes[28]=bytes[32]+2;
        bytes[84]=12;
        bytes[85]=255;
        for (let p=86;p<100;p+=2) bytes[p]=32;
      }
      window.fetch=async()=>Response.json({games:[{slug:'taival',versions:[{n:19}]}]});
      window.gameReader=()=>({ailment:()=>0,text:p=>({64:'Sumu',65:'Usva',1:'Pilvi',2:'Pyry',
        3:'Sade',4:'Kuura',5:'Tuuli'})[(p-0x8244388)/11]});
      engine.saves={prepare:async()=>({})};
      presence.trade=true;
      presence.event('invite',5,'Kajo',7,'trade');
    }""", count)


def test_trade_choices_and_warning(browser):
    page = browser.new_page(viewport={"width": 360, "height": 640})
    try:
        trade_phone(page)
        page.get_by_text("Hyväksy").click()
        page.evaluate("presence.event('prepare',5,0,'pair','ticket')")
        page.wait_for_function("sent.at(-1)[0]==='prepared'", polling=20)
        page.evaluate("presence.event('select',5,false)")
        assert page.locator('#match button').count() == 7
        page.locator('#match button').first.click()
        page.wait_for_function("sent.at(-1)[0]==='offer'", polling=20)
        page.evaluate("""()=>{
          const [,id,hash,preview]=sent.at(-1);
          presence.event('offers',id,3,[preview,[1,0,9,23,26,0]],[hash,'other']);
        }""")
        text = page.locator('#match').inner_text()
        for word in ['Kajo', 'Sumu', 'Usva', 'Pilvi', 'lempinimen', 'tunnuksen', 'palauttaa']:
            assert word in text
        for width, height in [(360,640),(740,360),(360,740)]:
            page.set_viewport_size(dict(width=width,height=height))
            assert page.evaluate("Array.from(document.querySelectorAll('#match div,#match button')).every(b=>b.scrollHeight<=b.clientHeight)")
        page.get_by_text("Vahvista vaihto").click()
        assert page.evaluate("sent.at(-1)") == ['confirm',5,3]
        page.get_by_text("Vaihda valintaa").click()
        assert page.evaluate("sent.at(-1)") == ['change',5]
        page.evaluate("presence.event('reveal',5,3)")
        assert page.evaluate("sent.every(m=>m[0]!=='record')")
    finally:
        page.close()


def test_trade_keeps_last_fighter_and_mutes_declined_invites(browser):
    page = browser.new_page(viewport={"width": 360, "height": 640})
    try:
        trade_phone(page, 1)
        page.get_by_text("Kieltäydy").click()
        page.get_by_text("Jatka", exact=True).click()
        page.evaluate("presence.event('invite',6,'Kajo',7)")
        assert page.evaluate("sent.at(-1)") == ['cancel',6]
        page.evaluate("localStorage.clear(); presence.event('invite',7,'Kajo',7,'trade')")
        page.get_by_text("Hyväksy").click()
        page.evaluate("presence.event('prepare',7,1,'pair','ticket')")
        page.wait_for_function("sent.at(-1)[0]==='prepared'", polling=20)
        page.evaluate("presence.event('select',7,false)")
        assert page.locator('#match button').all_text_contents() == ['Peruuta']
        assert 'Ei sopivaa' in page.locator('#match').inner_text()
    finally:
        page.close()
