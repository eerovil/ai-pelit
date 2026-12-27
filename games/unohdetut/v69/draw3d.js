'use strict';
// Unohdetut v3 (#721): the world in 3D on the WebGL canvas #g, seen from high up. It only reads the
// game. Without WebGL, G3D.failed is set and ui.js says so in Finnish.
// A snapshot can arrive before Three loads. The first draw builds the latest scenery.
window.G3D = { ends: ShotEnds(), failed: false, ready: false, prepare() {}, draw() {}, resize() {}, fx() {}, elkFall() {}, elkBounds() {}, dress() {}, project() { return null; } };
window.THREE_LIB.then(T => {
  const el = document.getElementById('g');
  let rd;
  try { rd = new T.WebGLRenderer({ canvas: el, antialias: true, reversedDepthBuffer: true }); } catch (e) { G3D.failed = true; return; }
  let pr = Math.min(devicePixelRatio || 1, 2);
  rd.setPixelRatio(pr); rd.shadowMap.enabled = true; rd.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(42, 1, 1, 90);
  scene.background = new T.Color('#b9cbe0'); scene.fog = new T.Fog('#b9cbe0', 34, 62);
  const sky = new T.HemisphereLight('#ffffff', '#8fa0b8', 1.6), sun = new T.DirectionalLight('#ffe6c4', 2.2);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.001; sun.shadow.normalBias = 0.03;
  sun.shadow.intensity = .5; // A tree's shadow on the snow is never as dark as a trodden path.
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 70 });
  // Falling snow: points in a box that goes with the camera.
  const dot=document.createElement('canvas'), pen=dot.getContext('2d'); dot.width=dot.height=32;
  const fade=pen.createRadialGradient(16,16,0,16,16,16); fade.addColorStop(0,'#fff'); fade.addColorStop(.4,'#fffd'); fade.addColorStop(1,'#fff0');
  pen.fillStyle=fade; pen.fillRect(0,0,32,32);
  const softDot=new T.CanvasTexture(dot);
  const flakes = new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(480).map(() => Math.random()), 3)), new T.PointsMaterial({ map: softDot, color: '#ffffff', size: 0.23, transparent: true, opacity: 0.95, depthWrite: false })); flakes.frustumCulled = false;
  const lamp = new T.PointLight('#ff9a3c', 0, 13, 1.4);
  scene.add(sky, sun, sun.target, lamp, flakes);
  const flakeAt = flakes.geometry.attributes.position, seeds = flakeAt.array.slice(), wrap = v => v - Math.floor(v);
  const gfx = window.AiPelitGrafiikka ? AiPelitGrafiikka.setup(T, rd, scene, { sky: false, clouds: 0, auto: false }) : null;
  const layer = (m, n) => gfx ? gfx.layer(m, n) : m;
  const LOOK = {
    lehto:{fog:'#225754',sky:'#cfede4',low:'#8f8285',sun:'#ffda90',s:1.75,h:1.52,snow:'#548669',path:'#bbaa63'},
    dawn:{fog:'#201735',sky:'#7b94dd',low:'#723271',sun:'#ff916a',s:.75,h:.9,snow:'#b2c4dc',path:'#e5b683'},
    lake:{fog:'#225081',sky:'#ffb38a',low:'#493478',sun:'#ffe8be',s:1.55,h:1.6,snow:'#20568a',path:'#f7c391'},
    moon:{fog:'#151939',sky:'#a6e2ff',low:'#544187',sun:'#b9ccff',s:1.55,h:1.6,snow:'#434a67',path:'#a59ba7'},
    dusk:{fog:'#463456',sky:'#ffb58e',low:'#432c64',sun:'#ffdfa7',s:1.55,h:1.35,snow:'#376675',path:'#da9167'},
    lid:{fog:'#594877',sky:'#cab8ec',low:'#443070',sun:'#ffdfa7',s:1.55,h:1.35,snow:'#47618a',path:'#63c6c5'},
    gold:{fog:'#867355',sky:'#ffedaf',low:'#544568',sun:'#ffe2a0',s:1.55,h:1.35,snow:'#54856a',path:'#e5b34d'},
    salt:{fog:'#59b0bb',sky:'#edffff',low:'#617e9a',sun:'#ffe2ae',s:1.55,h:1.35,snow:'#b1e3df',path:'#f1ba6d'},
    sampo:{fog:'#c47938',sky:'#ffe7ab',low:'#d69a58',sun:'#fff0cc',s:1.55,h:1.35,snow:'#b38535',path:'#f7cd86'},
    tuonela:{fog:'#201336',sky:'#dcf5ff',low:'#996899',sun:'#ffe2ae',s:1.55,h:1.4,snow:'#508187',path:'#c09a79'},
    pohjola:{fog:'#151638',sky:'#b6caff',low:'#9276ac',sun:'#d3eaff',s:1.55,h:1.45,snow:'#60749b',path:'#b1919e'},
    kyla: { fog: '#c3d0e2', sky: '#f4f7ff', low: '#aab6cc', sun: '#ffe9cf', s: 1.9, h: 1.7, snow: '#dfe8f4', path: '#a08a6e' },
    metsa: { fog: '#8fa6c2', sky: '#d6e4fb', low: '#8297b2', sun: '#eef2ff', s: 1.7, h: 1.6, snow: '#d9e4f1', path: '#707f9b' },
    korpi: { fog: '#4a5470', sky: '#c3cbe6', low: '#6a7690', sun: '#dfe0ff', s: 1.5, h: 1.45, snow: '#aebccf', path: '#66738f' },
  };

  const terrainLooks={3:LOOK.pohjola,4:LOOK.tuonela,5:LOOK.sampo,6:LOOK.salt,7:LOOK.gold,8:LOOK.lid,9:LOOK.dusk,10:LOOK.moon,11:LOOK.lake,12:LOOK.dawn,13:LOOK.lehto};

  // ---- Shapes joined into one with their colours baked in: one draw call for a tree or a wolf ----
  const lam = o => new T.MeshLambertMaterial(Object.assign({ vertexColors: true }, o)), solid = lam();
  // Every tree, person and animal is made here at the start, so it writes straight into arrays of
  // the right size (#1028): growing lists took over a second on the Huawei.
  function join(parts) {
    const C = new T.Color(), M = new T.Matrix4(), N = new T.Matrix3(), E = new T.Euler(), Q4 = new T.Quaternion(), A = new T.Vector3(), B = new T.Vector3();
    const corners = geo => geo.index ? geo.index.count : geo.attributes.position.count;
    const size = 3 * parts.reduce((n, [geo]) => n + corners(geo), 0);
    const pos = new Float32Array(size), nor = new Float32Array(size), col = new Float32Array(size);
    let k = 0;
    for (const [geo, color, x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0] of parts) {
      const {position, normal, color: own} = geo.attributes, order = geo.index?.array, n = corners(geo);
      N.getNormalMatrix(M.compose(A.set(x, y, z), Q4.setFromEuler(E.set(rx, ry, rz)), B.set(sx, sy, sz)));
      C.set(color||'#fff');
      for (let i = 0; i < n; i++, k += 3) {
        const at = order ? order[i] : i;
        A.fromBufferAttribute(position, at).applyMatrix4(M).toArray(pos, k);
        A.fromBufferAttribute(normal, at).applyNormalMatrix(N).toArray(nor, k);
        // A shape without a colour of its own brings one for each corner.
        (color ? C : A.fromBufferAttribute(own, at)).toArray(col, k);
      }
    }
    const out = new T.BufferGeometry();
    for (const [name, list] of [['position', pos], ['normal', nor], ['color', col]]) out.setAttribute(name, new T.BufferAttribute(list, 3));
    return out;
  }
  const box = new T.BoxGeometry(1, 1, 1), ball = new T.IcosahedronGeometry(1, 1), cone = new T.ConeGeometry(1, 1, 7), rod = new T.CylinderGeometry(1, 1, 1, 7);
  const peb=new T.IcosahedronGeometry(1,0);
  const GEO = {
    rib:join([[ball,'#763f49',0,.3,0,1.7,1.2,1.7],[cone,'#f4cb9b',0,1,0,.7,2,.7]]),
    '#': join([[rod, '#5b4334', 0, 0.35, 0, 0.16, 0.8, 0.16], [cone, '#2c5a4a', 0, 1.35, 0, 1.15, 1.7, 1.15], [cone, '#34685a', 0, 2.3, 0, 0.88, 1.5, 0.88], [cone, '#3b7365', 0, 3.15, 0, 0.6, 1.3, 0.6], [cone, '#f3f8ff', 0, 3.45, 0, 0.42, 0.8, 0.42], [cone, '#e6eefb', 0.12, 2.56, 0.1, 0.62, 1, 0.62]]),
    b: join([[rod, '#e9e6df', 0, 1.6, 0, 0.13, 3.2, 0.13], [box, '#3a3a3a', 0, 1.1, 0.1, 0.16, 0.08, 0.1], [box, '#3a3a3a', 0, 1.9, 0.1, 0.14, 0.07, 0.1], [rod, '#cfc9c0', 0.4, 2.5, 0, 0.05, 1.2, 0.05, 0, 0, -0.8], [rod, '#cfc9c0', -0.35, 2.9, 0.1, 0.04, 1, 0.04, 0.2, 0, 0.8], [rod, '#cfc9c0', 0.1, 3.4, -0.2, 0.04, 0.9, 0.04, -0.5, 0, 0]]),
    o: join([[ball, '#7d8694', 0, 0.45, 0, 1, 0.75, 0.9], [ball, '#eef3fa', -0.05, 0.88, 0, 0.75, 0.35, 0.68]]),
    n: join([[ball, '#f4f8ff', 0, 0.1, 0, 1.45, 0.75, 1.25]]),
    f: join([[box, '#8a6a4c', 0, 0.8, 0, 2.5, 0.12, 0.1], [box, '#8a6a4c', 0, 0.4, 0, 2.5, 0.12, 0.1], [box, '#6f543c', -0.8, 0.5, 0, 0.14, 1.05, 0.14], [box, '#6f543c', 0.8, 0.5, 0, 0.14, 1.05, 0.14]]),
    X: join([0, 1, 2, 3, 4, 5, 6].map(i => [cone, i % 2 ? '#a9d4f0' : '#6d6f86', Math.cos(i * 2.4) * 0.8, 0.8, Math.sin(i * 1.7) * 0.6, 0.22, 2 + (i % 3) * 0.4, 0.22, Math.sin(i * 3) * 0.6, 0, Math.cos(i * 5) * 0.7])),
  };
  Object.assign(GEO, {
    tuft: join([0, 1, 2, 3, 4].map(i => [cone, i % 2 ? '#b59a5c' : '#8f8450', Math.cos(i * 1.3) * 0.12, 0.2, Math.sin(i * 1.3) * 0.12, 0.05, 0.5, 0.05, Math.sin(i * 1.3) * 0.5, 0, -Math.cos(i * 1.3) * 0.5])),
    pebble: join([[peb, '#7b8290', 0, 0.05, 0, 0.17, 0.12, 0.14], [peb, '#8d949f', 0.25, 0.04, 0.1, 0.1, 0.08, 0.1]]),
    lump: join([[peb, '#f1f6fd', 0, 0, 0, 0.55, 0.22, 0.42], [peb, '#f1f6fd', 0.4, 0, 0.15, 0.3, 0.14, 0.3]]),
    twig: join([[rod, '#5d4635', 0, 0.06, 0, 0.04, 0.9, 0.04, 0, 0, Math.PI / 2], [rod, '#5d4635', 0.2, 0.07, 0.12, 0.03, 0.4, 0.03, 0.9, 0, Math.PI / 2]]),
    sapling: join([[cone, '#3c7a63', 0, 0.35, 0, 0.3, 0.6, 0.3], [cone, '#4a8a72', 0, 0.65, 0, 0.2, 0.45, 0.2], [cone, '#f3f8ff', 0, 0.82, 0, 0.1, 0.2, 0.1]]),
    shroom: join([[rod, '#d9d3c4', 0, 0.12, 0, 0.05, 0.25, 0.05], [ball, '#49d6c0', 0, 0.27, 0, 0.17, 0.1, 0.17], [rod, '#d9d3c4', 0.22, 0.08, 0.08, 0.03, 0.16, 0.03], [ball, '#6ff0d8', 0.22, 0.18, 0.08, 0.1, 0.07, 0.1]]),
  });
  GEO.mint=join([[box,'#863549',0,.86,0,2.1,1.72,2.1],[cone,'#ed991b',0,2.06,0,1.86,1.52,1.86],
    [ball,'#ffe580',0,2.88,0,.24],[box,'#3f2438',0,.61,1.07,.72,1.24,.08],
    ...[-1,1].map(d=>[box,'#ffec81',d*.71,.97,1.07,.36,.55,.09])]);
  GEO.salt=join([-1,0,1].map(i=>[cone,i?'#c5f6ff':'#fffaf5',i*.36,.3,0,.32,i?.82:1.47,.36,0,0,-i*.38]));
  GEO.rye=join(Array.from({length:13},(_,i)=>{
    const x=Math.sin(9*i),z=Math.cos(5*i),height=.55+.23*Math.cos(i);
    return [[box,'#b57621',x,height/2,z,.05,height,.05],
      [cone,i%2?'#ffcd48':'#ffe991',x,height+.19,z,.13,.53,.12,0,0,.24]];
  }).flat());
  GEO.wall=join([[box,'#5b3e39',0,.6,0,2.48,1.2,2.48],
    ...[-1,1].flatMap(d=>[[box,'#a27965',d*.62,1.3,0,1.16,.33,2.45],
      [box,'#be8756',0,.49,d*1.25,2.42,.09,.04]])]);
  GEO.stone=join([[rod,'#70606a',0,.46,0,1.21,.92,1.21],[rod,'#ccb4a4',0,1,0,1.18,.16,1.18],
    [rod,'#423749',0,1.09,0,.32,.06,.32]]);
  GEO.reeds=join(Array.from({length:9},(_,i)=>[rod,i%2?'#e7b958':'#629568',Math.sin(i)*.56,.54,Math.cos(i)*.51,.045,1.2+.49*Math.sin(i*3),.045,0,0,.28*Math.sin(i)]));
  GEO.hull=join([[box,'#915639',0,.15,0,1.45,.29,3.8],
    ...[-1,1].flatMap(d=>[[box,'#5e3934',d*.79,.42,0,.16,.68,4,0,0,-.2*d],
      [box,'#d59959',0,.49,d*1.1,1.66,.14,.42]])]);
  GEO.bridge=join(Array.from({length:5},(_,i)=>[box,i%2?'#b88359':'#a57552',0,.045,i*.5-1,2.52,.11,.44]));
  const DECOR = { kyla: ['lump', 'tuft', 'lump', 'pebble'], metsa: ['tuft', 'lump', 'twig', 'sapling', 'lump'], korpi: ['twig', 'shroom', 'lump', 'tuft', 'lump', 'pebble'] };
  DECOR.all = Object.values(DECOR).flat();
  // Staggered boot prints in packed snow.
  GEO.prints=join(Array.from({length:4},(_,i)=>
    [peb,'#55637f',i%2?.15:-.15,.016,i*.58-.87,.128,.038,.236,0,i%2?.21:-.21]));
  const flame = join([[cone, '#ffb13b', 0, 0.6, 0, 0.36, 1.1, 0.36], [cone, '#fff0a0', 0, 0.45, 0, 0.2, 0.7, 0.2]]);
  const DULL='#8b8f99', GLOW=new T.Color('#ffb648');
  const fireMat = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

  // ---- One place at a time ----
  let here = null, place = null, fires = [], thicket = null, panes = {}, runeStone = null;
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const wild=Woods(T,GEO,join,{box,ball,cone,rod,peb},hash), wildlife=Wildlife(T,join,peb,hash);
  DECOR.all.push('prints',...wild.small);
  const chunks=new Map(), readyAtFire=new Map();
  let builds=0, wooded=0, ahead=null;
  function dispose(group) {
    scene.remove(group);
    group.traverse(o=>{
      if(o.userData.own) o.geometry.dispose();
      if(o.isInstancedMesh) o.dispose();
      if(o.material?.isMeshBasicMaterial && o.material!==fireMat) o.material.dispose();
    });
  }
  // One slice of the block being made ahead, or all that is left of it. What it has so far is put
  // aside between the slices, out of the picture.
  function slice(whole=false) {
    const a=ahead;
    let done;
    [place,fires,thicket,panes,runeStone]=a.own||[];
    do done=a.job.next().done; while(whole && !done);
    a.own=[place,fires,thicket,panes,runeStone];
    scene.remove(place);
    if(!done) return;
    readyAtFire.set(a.key,{block:a.block,place,fires,thicket,panes,runeStone});
    ahead=null;
  }
  function scenery(g,h,prepare=false) {
    const outdoor=g.area==='maa', keys=outdoor?Land.around(h):[g.area];
    if(outdoor) Land.trim(new Set(keys),16);
    // Spend the 2.2 seconds on the ground preparing one distant block per
    // frame. Detached groups never enter the walkable set or light the scene.
    // While walking, the ground ten metres ahead is made a slice in each picture: three blocks in one
    // picture stopped a slow phone for half a second (#1031).
    const near=outdoor && !g.down && chunks.size>0;
    const arrival=outdoor && g.down && g.rest ? Land.around(Land.point(g.rest)) :
      near && h.move>.3?Land.around({x:h.x+10*Math.sin(h.a),z:h.z+10*Math.cos(h.a)}):[];
    const kept=near?Land.around(h,2):arrival;
    for(const [key,c] of chunks) if(!keys.includes(key) || c.block?.missing && !Land.get(key).missing ||
        c.place.userData.unknown?.some(k=>!Land.get(k).missing)) {
      // Ground just left is kept for a while: heroes turn back.
      if(near && !keys.includes(key) && kept.includes(key) && !c.block.missing && !c.place.userData.unknown?.length) {
        scene.remove(c.place); readyAtFire.set(key,c);
      } else dispose(c.place);
      chunks.delete(key);
    }
    // On fast ice a whole row appears at once. Build its distant blocks
    // over successive frames, keeping the centre and full restores synchronous.
    const stagger=outdoor && chunks.size>=6 && chunks.has(keys[4]) && ['12:aamu','13:lehto'].includes(Land.here(g));
    if(ahead && keys.includes(ahead.key)) slice(true);
    else if(ahead && !kept.includes(ahead.key)) { if(ahead.own) dispose(ahead.own[0]); ahead=null; }
    for(const [key,c] of readyAtFire) {
      if(keys.includes(key) && !chunks.has(key)) {
        scene.add(c.place);
        chunks.set(key,c);
      } else if(kept.includes(key)) continue;
      else dispose(c.place);
      readyAtFire.delete(key);
    }
    if(!prepare && ahead) slice();
    else if(!prepare) for(const key of arrival) {
      if(chunks.has(key) || readyAtFire.has(key)) continue;
      const block=Land.get(key);
      if(block.missing) continue;
      if(near) { ahead={key,block,job:making(g.area,block)}; break; }
      build(g.area,block);
      scene.remove(place);
      readyAtFire.set(key,{block,place,fires,thicket,panes,runeStone});
      break;
    }
    for(const key of keys) if(!chunks.has(key)) {
      // Several snapshots can arrive before one draw. Only the draw builds the next block.
      if(stagger && prepare) break;
      const block=outdoor?Land.get(key):null;
      build(g.area,block);
      chunks.set(key,{block,place,fires,thicket,panes,runeStone});
      if(stagger) break;
    }
    if(outdoor && g.client===7) g.ground=new Set(keys.filter(k=>chunks.has(k) && !chunks.get(k).block.missing));
    fires=[];
    for(const c of chunks.values()) {
      fires.push(...c.fires);
      for(const [l,obj] of c.thicket) {
        if(l==='hedge') { ElkTrail.show(obj,g.open,burst); continue; }
        if(l==='door') { iceDoor(obj,!Chapters.unlocked(g,obj.userData.to)); continue; }
        if(l==='hoof') { ElkTrail.tread(obj,!!g.open); continue; }
        obj.visible=l==='X'?!g.open:l==='bridge'?Chapters.unlocked(g,'4:ruoko'):l==='J'?!Chapters.unlocked(g,'3:maki'):l==='L'?!(g.chapter>=2):g.chapter===2 && g.q<2;
      }
      if(c.runeStone) c.runeStone.userData.lit=!outdoor || !!g.fire;
      if(c.panes.paja) c.panes.paja.color.set(villageStep(g)>=Q.ILPO?'#ff8a2a':'#27303f').multiplyScalar(1-.96*IlpoScene.dusk);
      if(c.panes.onni) c.panes.onni.color.set(villageStep(g)>=Q.LOPPU?'#27303f':'#ffc766');
    }
    let L=LOOK[AREAS[Land.here(g)]?.theme||Land.here(g)]||LOOK.kyla;
    if(L===LOOK.dawn) {
      const k=g.sun===1?1:g.sun===2?.52:Math.min(.46,g.q*.027);
      const blend=(key,to)=>new T.Color(L[key]).lerp(new T.Color(to),k);
      L={fog:blend('fog','#ffdda4'),sky:blend('sky','#fff3cd'),low:blend('low','#ff9860'),
        sun:blend('sun','#fff9da'),s:.75+k*1.65,h:.9+k};
    }
    let k=.05;
    // Between the forest and the bog the evening falls with the walk itself, over 30 m. The same
    // place always has the same light, once the light of the land before has faded.
    if(outdoor && (L===LOOK.metsa || L===LOOK.korpi)) {
      if(++wooded>90) k=1;
      const far=ease((15-h.z-33*CELL)/30), a=LOOK.metsa, b=LOOK.korpi;
      L=Object.fromEntries(['fog','sky','low','sun','s','h'].map(n=>[n,typeof a[n]==='number'?a[n]+(b[n]-a[n])*far:new T.Color(a[n]).lerp(new T.Color(b[n]),far)]));
    } else wooded=0;
    scene.background.lerp(new T.Color(L.fog),k); scene.fog.color.copy(scene.background);
    sky.color.lerp(new T.Color(L.sky),k); sky.groundColor.lerp(new T.Color(L.low),k);
    sky.intensity+=(L.h-sky.intensity)*k; sun.color.lerp(new T.Color(L.sun),k); sun.intensity+=(L.s-sun.intensity)*k;
  }
  G3D.prepare=g=>scenery(g,g.heroes[0],true);
  // Where no real shadows fall, the snow itself is darker round the foot of whatever stands on it.
  // Baked into the corners of the ground from the map alone, so blocks agree at their seams and it
  // costs no drawing. The first look at a level picks which of the two colours the ground shows.
  const STANDS='#obfHRF', SOFT=[.5,.45,.32];
  function footing(kind,x,z) {
    // Leaning away from the sun, as the real ones do.
    x-=.3; z+=.25;
    let k=0;
    for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) {
      const l=kind(x+i*CELL,z+j*CELL);
      if(!l || !STANDS.includes(l)) continue;
      const u=Math.abs(x-mid(Math.floor(x/CELL)+i)), v=Math.abs(z-mid(Math.floor(z/CELL)+j));
      // Neighbours add up, so a solid wood is evenly dark with no pattern of its cells.
      k+=1.3*Math.max(0,1-u/CELL)*Math.max(0,1-v/CELL);
    }
    return ease(clamp(k,0,1));
  }
  function ground(o) {
    const c=o.geometry.attributes.color;
    c.array=rd.shadowMap.enabled?o.userData.plain:o.userData.soft;
    c.needsUpdate=true;
  }
  // Ice across a way that is still shut. It cracks and comes down in sight when the way opens.
  function iceDoor(o,shut) {
    const u=o.userData, was=u.left||0;
    u.left=shut?1:Math.max(0,was-elapsed/1.1);
    o.visible=u.left>0;
    o.scale.y=ease(Math.min(1,u.left*1.3));
    if(!shut) for(let i=0;i<6;i++) if(was>1-i/6 && u.left<=1-i/6)
      burst(o.position.x+(i*2%5-2)*.95,.5+1.5*u.left,o.position.z+.4,9,i%2?'#eefaff':'#8fd0f2',4);
  }
  function build(id,block) { for(const _ of making(id,block)); }
  // Each yield is a place where the rest may wait for the next picture.
  function* making(id,block) {
    builds++;
    place=new T.Group(); scene.add(place); fires=[]; panes={}; thicket=[]; runeStone=null; here=id;
    const area=AREAS[id],x0=block?.x0||0,z0=block?.z0||0;
    const contains=(x,z)=>!block || Land.block(x,z)===block.key;
    function landmark(parts,x,z) {
      const o=new T.Mesh(join(parts),solid);
      o.userData.own=true;
      o.position.set(x,0,z);
      place.add(o);
    }
    if(block) for(const {kind,x,z} of Land.sites) {
      if(!contains(x,z) || kind==='pack') continue;
      const stone='#7b7a89',gold='#ffd46b';
      const shapes={
        stranger:[[box,'#5e3b2b',-1,2,-1,.7,5,.7],
          ...[0,1,2].map(i=>[cone,i===2?gold:'#276457',-1,3+i*1.35,-1,2.4-i*.5,3,2.4-i*.5]),
          [cone,'#d33e37',.55,.8,0,.62,1.8,.62],[ball,'#ffd3a3',.55,1.64,0,.32,.36,.32]],
        rune:[[box,stone,0,1,0,1.4,2.6,.7],...[1,-1].map(d=>[box,'#88ffff',0,1.5,.38,.1,1.3,.1,0,0,d*.64])],
        loot:[[box,'#a75525',0,.35,0,1.3,.8,.8],...[1,-1].map(d=>[box,gold,.4*d,.4,0,.15,.86,.88])],
        // The same logs, stones and flame as a village fire, with a wisp that thins as it rises.
        camp:[[GEO.F,'',0,0,0,1.2],[wild.blaze,'',0,.1,0,1.5],...[0,1,2,3].map(i=>[ball,'#c3c8d6',.32*i+.16*Math.sin(2*i),2.3+.85*i,.1*Math.cos(3*i),[.3,.4,.36,.24][i],.5,[.28,.36,.32,.2][i]])],
        rare:[[box,stone,0,4,-1,4.5,.8,1],...[-1,1].map(d=>[box,stone,1.7*d,2,-1,1,4,1])],
        light:[[cone,'#58eeff',0,1,0,.62,3,.62],[ball,'#fffcd4',0,3,0,.66,.66,.66]]
      };
      landmark(shapes[kind],mid(x),mid(z));
    }
    if(block && AREAS['9:piha']) {
      const gold='#ffc456',rock='#282439',wood='#974e32',ice='#80d6eb';
      // Each trail has its own silhouette even when another route is pinned.
      const clues=[
        [[ball,ice,0,.03,0,1.3,.09,.85],[ball,'#25426b',0,.1,0,1,.1,.65],
          [ball,'#e84335',0,.24,0,.24],[box,'#fff5cd',0,.43,0,.09,.5,.09]],
        [...[-1,1].map(d=>[box,wood,d*.65,.75,0,.32,1.5,.4]),
          [box,gold,0,1.25,0,2,.22,.35,0,0,.24],[box,wood,0,.6,0,2,.22,.35,0,0,-.55]],
        [[box,wood,0,1.15,-.5,.18,2.4,.18],[box,wood,0,2.3,0,.19,.2,1.3],
          [cone,gold,0,1.6,.38,.63,1.3,.63],[ball,'#724132',0,.88,.38,.19]],
        [...[-1,0,1].map(d=>[cone,'#edc566',d*.26,.85,0,.25,1.8,.26,Math.PI,0,-d*.32]),
          [box,'#c53732',0,.72,0,.74,.18,.5]],
        [[box,wood,0,.45,0,1.7,.95,.8],...[-1,1].map(d=>[box,gold,.52*d,.46,0,.11,1,.85]),
          ...[-1,1].map(d=>[cone,'#ffe9c2',d*.28,1.15,.06,.22,.49,.22,Math.PI])]
      ];
      Chapters.get(9).paths.forEach((p,i)=>{
        for(const s of p.targets.slice(1,-1)) {
          if(s.action==='listen') continue;
          const x=s.x+33.5,z=s.z-398.5;
          if(contains(x,z)) landmark(clues[i],mid(x),mid(z));
        }
      });
      // The four iron roosts show where the eagle can land.
      for(const [x,z] of [[51,-407],[47,-409],[55,-409],[51,-404]]) if(contains(x,z)) {
        const rim=Array.from({length:8},(_,j)=>{
          const a=j*Math.PI/4;
          return [box,gold,1.8*Math.sin(a),.08,1.8*Math.cos(a),1,.13,.2,0,a,0];
        });
        landmark([[ball,rock,0,0,0,1.8,.13,1.8],...rim],mid(x),mid(z));
      }
      for(const [x,z] of [[52,-366],[52,-396],[52,-411]]) if(contains(x,z)) {
        // The leaves stand open, one on each side of the two cells of path.
        const parts=[-1,1].map(d=>[box,rock,d*3.8-1.25,1.4,-1.2,2,3.8,1.8,0,0,-d*.05]);
        for(let i=0;i<16;i++) {
          const a=i*Math.PI/8;
          parts.push([box,gold,1.42*Math.sin(a+.01)+Math.sign(Math.sin(a+.01))*2.7-1.25,1.7+1.42*Math.cos(a),-.19,.18,.48,.16,0,0,-a]);
        }
        landmark(parts,mid(x),mid(z));
      }
    }
    if(block && AREAS['8:sali']) {
      const brass='#edb650',ice='#a4e6ed',slate='#35314e';
      if(contains(51,-357)) {
        const ring=Array.from({length:36},(_,i)=>{
          const a=i*Math.PI/18;
          return [box,i%3?brass:ice,3.8*Math.sin(a),.035,3.8*Math.cos(a),.47,.05,i%3?.14:.74,0,a];
        });
        landmark([...ring,[box,brass,0,.03,2,.07,.04,24]],mid(51),mid(-357));
      }
      if(contains(50,-345)) landmark([
        [rod,slate,0,.35,0,1.1,.7,1.1],[rod,brass,0,.73,0,1.14,.12,1.14],
        [ball,ice,0,.8,0,.94,.33,.94],[ball,brass,0,1.15,0,.23,.23,.23],
        ...[-1,1].map(s=>[box,brass,0,.97,0,.09,.08,2,0,s*.78])
      ],mid(50),mid(-345));
    }
    if(block && AREAS['3:niemi']) {
      const gold='#ffd574', silver='#b6eeff', red='#ff304c', stone='#35314e';
      const at=(x,z,parts)=>{ if(contains(x,z)) landmark(parts,mid(x),mid(z)); };
      // The rhythm of the red knots leads up both arms of the spit.
      for(const [x,z] of [[47,-56],[47,-60],[45,-64],[47,-67],[55,-56],[57,-60],[56,-64],[55,-67]]) {
        at(x,z,[[rod,stone,0,.49,0,.09,1,.09],[ball,red,0,1,0,.2,.17,.18],
          [box,red,.26,.78,0,.12,.76,.1,0,0,.76]]);
      }
      at(52,-68,[
        ...[-1,1].map(d=>[rod,stone,d*1.35,1,-1,.1,2.4,.1]),
        ...Array.from({length:9},(_,i)=>[box,i===5?red:silver,i*.3-1.2,1,-1,.04,1.8,.04]),
        ...[.4,.8,1.2,1.6,2].map(y=>[box,silver,0,y,-1,2.7,.04,.04])]);
      at(43,-66,[[ball,'#804332',0,.22,0,1.9,.45,.77],[ball,'#d39052',0,.48,0,1.62,.31,.59],
        [box,gold,0,.84,0,.12,.12,3,0,.8]]);
      at(42,-80,[[rod,gold,0,1,0,.54,.88,.54],[ball,gold,0,1.43,0,.52,.52,.52],
        [rod,gold,0,.54,0,.74,.15,.74],[ball,stone,0,.33,0,.16]]);
      for(const [x,z] of [[51,-86],[42,-79]]) at(x,z,Array.from({length:16},(_,i)=>{
        const a=i*Math.PI/8;
        return [box,i%4?silver:gold,1.45*Math.sin(a),.07,1.45*Math.cos(a),.44,.09,.13,0,a];
      }));
      for(const d of [-1,1]) at(51+d*4,-103,[
        [ball,stone,0,1,0,2.4,3.8,1.8],[ball,d<0?gold:silver,0,2.6,1.55,1.35,1.35,.43],
        ...[-1,1].map(k=>[box,stone,k*.6,2.56,2,.19,3.6,.24,0,0,k*.22])]);
      // A broken brass dial set flush with the basalt, under the attack marks.
      at(51,-97,Array.from({length:48},(_,i)=>{
        const a=i*Math.PI/24, major=i%6===0;
        return [box,major?'#cea774':'#798ba9',7*Math.sin(a),.018,7*Math.cos(a),
          major?.23:.09,.02,major?1.9:.62,0,a];
      }));
      for(const d of [-1,1]) at(51+d*2,-87,[
        [box,stone,0,1.52,0,.81,3.15,.85],[box,silver,0,2.7,.45,.12,1,.08],
        [box,stone,-d*.82,3.6,0,.79,2.7,.85,0,0,d*.86],
        [ball,gold,-d*1.94,4.52,0,.25]]);
      at(50,-105,[[ball,'#633c38',0,.23,0,.72,.44,1.6],[ball,red,0,.61,.8,.2]]);
    }
    if(area.face || block && contains(49,-31) && AREAS['2:saari']) {
      // The island itself sleeps. The dark gap between the teeth is the exit.
      landmark([[ball,'#68796e',0,.1,-1,7,3.8,4.4],
        [ball,'#1d222d',0,.2,2,3.1,1.9,1.3],
        [ball,'#a89879',0,2.45,1.85,1.15,.88,1.34],
        ...[-1,1].flatMap(s=>[
          [ball,'#3a463a',s*2.7,3,.54,1.64,.52,.7],
          [ball,'#202834',s*2.7,2.55,1.11,1.13,.14,.29],
          [box,'#fff2cd',s*2,1.12,3,.68,.95,.6],
          ...[0,1,2].map(j=>[cone,'#b1b8aa',s*(3+j),.4,3-j,.93,4.1,.94,-2])])
      ],49*CELL,-31*CELL-2.1);
      landmark([[ball,'#704328',0,.24,0,2.3,.52,.85],[ball,'#ca965a',0,.52,0,2,.29,.68],
        ...[-1,1].map(s=>[box,'#ffe2ae',s*.65,.83,0,.13,.14,3,0,s*.4])],49*CELL,-15.3*CELL);
    }
    const L = LOOK[AREAS[id].theme||id], map = block?.rows||AREAS[id].map, nx = map[0].length, nz = map.length;
    // The ground: its colours sit in the corners, so nothing lies on top of it to flicker.
    const K = 3, M2 = block?0:4, geo = new T.PlaneGeometry((nx + M2 * 2) * CELL, (nz + M2 * 2) * CELL, (nx + M2 * 2) * K, (nz + M2 * 2) * K);
    geo.rotateX(-Math.PI / 2); geo.translate((x0+nx/2)*CELL,0,(z0+nz/2)*CELL);
    const p = geo.attributes.position, col = new Float32Array(p.count * 3), soft = new Float32Array(p.count * 3), C = new T.Color(), snow = new T.Color(area.cave?'#b1786e':area.chapter?'#96cacc':L.snow), path = new T.Color(area.cave?'#fbad7c':id==='kyla'?LOOK.metsa.path:L.path), ice = new T.Color(area.chapter?'#175678':'#6fa3c7'), moss = new T.Color('#4f6354'), day = new T.Color('#dcebf2');
    // A vertex reads at most two tiles outside the block.
    // Read each tile once and parse its region's colours once, including at seams.
    const stride=nx+5, tiles=[], zones=[], palettes=new Map();
    const woods=[LOOK.metsa,LOOK.korpi].map(l=>({snow:new T.Color(l.snow),path:new T.Color(l.path)}));
    const pond=new T.Color('#2f6d92'), stripe=new T.Color('#57427b'), frostBlue=new T.Color('#75b7c8');
    if(block) for(let j=z0-2;j<=z0+nz+2;j++) for(let i=x0-2;i<=x0+nx+2;i++) {
      tiles.push(letterAt(id,i,j));
      const zone=Land.region(i,j);
      if(!palettes.has(zone)) {
        const chapter=Land.chapter(zone);
        const look=terrainLooks[chapter];
        palettes.set(zone,{
          village:zone==='kyla', forest:zone==='metsa', woodland:zone==='metsa' || zone==='korpi',
          grove:chapter===13,lake:chapter===11 || chapter===12, flat:zone==='3:maki', dead:chapter===4,
          snow:new T.Color(look?.snow || (zone.includes(':')?'#96cacc':LOOK[zone].snow)),
          path:new T.Color(zone==='metsa' || zone==='korpi'?LOOK[zone].path:zone==='kyla'?LOOK.metsa.path:look?.path || L.path),
          pond:z0>=-72 && (zone==='metsa' || zone==='korpi'),
          ice:new T.Color(chapter===6?'#08728a':chapter===4?'#291d4b':chapter===3?'#0c1735':'#174667')
        });
      }
      zones.push(palettes.get(zone));
    }
    const index=(x,z)=>(Math.floor(z/CELL)-z0+2)*stride+Math.floor(x/CELL)-x0+2;
    // A cave's way out goes on past the edge of its map, so no wall is ever built across it.
    const beyond = (cx, cz) => area.cave && letterAt(id, cx, clamp(cz, 0, nz-1))==='G' ? 'G' : letterAt(id, cx, cz);
    const kind = (x, z) => block?tiles[index(x,z)]:beyond(Math.floor(x / CELL), Math.floor(z / CELL));
    yield;
    for (let i = 0; i < p.count; i++) {
      if(i%300===299) yield;
      const x = p.getX(i), z = p.getZ(i); let a = 0, b = 0, t = 0, frozen=0;
      const wx = Math.sin(z * 1.9) * 0.35 + Math.sin(z * 4.3 + x) * 0.2, wz = Math.sin(x * 1.7) * 0.35 + Math.sin(x * 3.9 + z) * 0.2;
      const jitter=block && zones[index(x,z)].woodland ? .44 : 1;
      for(let j=0;j<4;j++) {
        const k=kind(x+(jitter*wx+(j&1?-.3:.3)),z+(jitter*wz+(j&2?-.3:.3)));
        if(k===',' || k==='G' || k==='X') a++;
        else if(k==='~') b++;
        else if(k==='#') t++;
        else if('=LK'.includes(k)) frozen++;
      }
      const l=kind(x,z), palette=block && zones[index(x,z)];
      // Vary only the water tint at forest banks. Sample in world space so
      // neighbouring chunks agree on the colour of their shared vertices.
      if(palette?.woodland && (b || l==='~' || l==='.' || l===',')) {
        b=0;
        // Water only where every cell round the vertex is water: the shore
        // draws the bank itself, inside the water.
        if(palette.pond) b=[0,1,2,3].every(j=>kind(x+(j&1?-.01:.01),z+(j&2?-.01:.01))==='~')?4:0;
        else for(let j=0;j<4;j++) {
          if(kind(x+wx+(j&1?-.53:.53),z+wz+(j&2?-.53:.53))==='~') b++;
        }
      }
      if(palette) {
        path.copy(palette.path);
        snow.copy(palette.snow);
        // Thin indigo streaks break up the black water at the ferry.
        ice.copy(palette.dead && Math.sin(4*z+Math.sin(2*x))>.75?stripe:palette.ice);
      }
      const n = hash(Math.round(x * 3), Math.round(z * 3));
      const woodland=palette?.woodland || id==='metsa';
      // Both passes cross the same palette boundary. Blend the track
      // profile as well as the snow across it, in world coordinates.
      const seam=palette?.woodland && Math.abs(z+33*CELL)<10;
      const bog=seam?ease(.5-(z+33*CELL+1.6*Math.sin(x*.48))/16):0;
      if(seam) {
        snow.copy(woods[0].snow).lerp(woods[1].snow,bog);
        path.copy(woods[0].path).lerp(woods[1].path,bog);
      }
      const packed=palette?.forest || palette?.village || seam;
      if((packed || palette?.woodland || id==='kyla') && !b && !frozen) a=winter.packedSnow(x,z,wx,wz,n);
      const trailMix=seam && !b && !frozen ?
        (1-bog)*a/4*(.84+.13*(n-.5))+bog*a/4*(.79+.08*n) :
        // The village a new hero sees before the world answers looks the same after it.
        packed || id==='kyla' ? a/4*(0.84+.13*(n-.5)) :
        woodland ? a/4*(.79+.08*n) : a/4*(.65+n*.35);
      C.copy(snow).lerp(path,trailMix).lerp(palette?.pond?pond:ice, b / 4).lerp(moss, t / 4 * 0.45).multiplyScalar(0.93 + n * 0.09);
      if(palette?.woodland && !a && !b) {
        const bank=Math.sin(.69*x+.29*z+Math.sin(z*.53))+.68*Math.sin(z*.77-x*.32);
        C.lerp(ice,.06*ease((bank+.6)*.52));
        if(z<-22 && z>-40) C.lerp(moss,.12*ease(-bank-.1));
      }
      if(palette?.grove) C.multiplyScalar(.94+.12*Math.sin(z*.39+x*.52)+.1*Math.sin(z*.21-x*.44));
      if(frozen) {
        const frost=Math.pow(.5+.5*Math.sin(x*2+Math.sin(z*1.6)+z*3),9);
        if(palette?.lake) {
          const vein=Math.abs(Math.sin(.51*x+.38*z+Math.sin(z*.7))+.22*Math.sin(x*2));
          C.lerp(frostBlue,.12+.12*n+.14*frost+(vein<.07?.57:0));
        } else C.lerp(ice.copy(frostBlue).lerp(snow,.09+n*.14+frost*.24),frozen/4);
      }
      if(palette?.woodland && l===',' && ElkTrail.crust(x,z)) C.lerp(frostBlue,.1+.1*n);
      if(l==='?') C.copy(ice);
      // Daylight lies on the ground outside a cave.
      if(area.cave && l==='G') C.lerp(day,.85*clamp(Math.max(-z,z-nz*CELL)/CELL/2+.3,0,1));
      C.toArray(col, i * 3);
      // Never over water, ice or a trodden path.
      const dark=b || frozen?0:footing(kind,x,z)*(1-Math.min(1,a/3));
      for(let j=0;j<3;j++) soft[i*3+j]=col[i*3+j]*(1-SOFT[j]*dark);
      if(palette?.flat || palette?.woodland) continue;
      if (!b && !a) p.setY(i, (n - 0.5) * 0.16);
    }
    // Split each square along its two likest corners, or a slanting edge of a path is a saw.
    const far=(i,j)=>Math.abs(col[i*3]-col[j*3])+Math.abs(col[i*3+1]-col[j*3+1]), f=geo.index.array;
    for(let i=0;i<f.length;i+=6) {
      const a=f[i],b=f[i+1],c=f[i+4],d=f[i+5];
      if(far(a,c)<far(b,d)) f.set([a,b,c,a,c,d],i);
    }
    geo.setAttribute('color', new T.BufferAttribute(col, 3)); geo.computeVertexNormals();
    yield;
    if(block && z0>=-72) place.userData.unknown=[...ElkTrail.shore(T,geo,block,hash,pond)];
    // The shore adds corners of its own: both colours need them.
    const plain=geo.attributes.color.array, shaded=plain.slice();
    shaded.set(soft);
    for(const [i,j] of geo.userData.same||[]) shaded.copyWithin(i*3,j*3,j*3+3);
    const floor = new T.Mesh(geo, solid); floor.receiveShadow = true; Object.assign(floor.userData,{own:true,plain,soft:shaded}); ground(floor); place.add(floor);
    yield;
    // Things on squares, each kind in one instanced mesh. Trees right south of open ground stay low,
    // so they never hide the hero.
    const spots = {};
    for (let cz = block?z0:-2; cz < z0+nz+(block?0:3); cz++) for (let cx = block?x0:-3; cx < x0+nx+(block?0:3); cx++) {
      if(cx===x0 && (cz-z0)%3===2) yield;
      const l = letterAt(id, cx, cz);
      if(block && cz<-604 && l==='.' && Land.chapter(Land.region(cx,cz))===13) {
        const r=hash(cx,cz);
        if(r>(pr<=.75?.85:.57)) {
          GEO.fern??=join([
            ...Array.from({length:6},(_,i)=>[cone,['#aad259','#569945','#316f46'][i%3],
              Math.cos(i)*.27,.23,Math.sin(i)*.27,.15,.98,.14,0,-i,-1.06]),
            [rod,'#f1cea0',.7,.16,.28,.09,.38,.09],[cone,'#ed5c2e',.7,.44,.28,.31,.25,.31],
            [cone,'#f8bc54',.55,.18,.59,.22,.21,.22]]);
          (spots.fern||=[]).push([mid(cx)+hash(cz,cx),mid(cz)+Math.sin(cx),.6+hash(cz,cx)*.6,r*13]);
        }
      }
      if(block && cz<-524 && Land.chapter(Land.region(cx,cz))===12) {
        const r=hash(cx,cz);
        if(l==='.' && r>.59) (spots.reeds||=[]).push([mid(cx),mid(cz),.28+hash(cz,cx)*.38,r*6]);
        if(l==='=' && r>.967) (spots.reeds||=[]).push([mid(cx),mid(cz),.29,r*6]);
      }
      if(block && cz<-414 && Land.chapter(Land.region(cx,cz))===10) {
        const add=(name,s=1,a=0)=>(spots[name]||=[]).push([mid(cx),mid(cz),s,a]);
        if(l==='=') { add('bridge'); continue; }
        if(l==='#' && cz<-454) { add('wall'); continue; }
        if(cz>=-454 && l==='.' && hash(cx,cz)>.52) add('reeds',.24+hash(cz,cx)*.46,hash(cx,cz)*6);
        if(l==='~' && hash(cx,cz)>.64) add('reeds');
        if(cx===56 && cz===-436 || cx===46 && cz===-432) add('hull',1,.6);
        if(cx===51 && (cz===-467 || cz===-445 || cz===-452)) landmark([
          ...[-1,1].map(d=>[rod,'#ab6350',d*1.7,1.58,0,.14,3.2,.14]),
          ...[.52,2.65].map(y=>[box,'#f1bc72',0,y,0,3.82,.18,.19]),
          ...Array.from({length:17},(_,i)=>[box,i%4?'#bce3ff':'#de8f71',(i-8)*.16,1.6,0,.12,2.02,.08]),
          ...Array.from({length:12},(_,i)=>[ball,'#ffe29a',.7*Math.cos(i*.39+1),3.88+.7*Math.sin(i*.39+1),0,.14])
        ],mid(cx)-4.2,mid(cz)-1.3);
      }
      if(block && cz< -262 && Land.chapter(Land.region(cx,cz))===7) {
        if(l==='b' || l==='=') {
          (spots[l==='b'?'mint':'bridge']||=[]).push([mid(cx),mid(cz),1,0]);
          continue;
        }
        if(cx===46 && cz===-271) landmark([[rod,'#65322f',-.9,1,0,.48,2,.48],
          [cone,'#ffcd52',-.9,2.42,0,.81,.94,.81],[box,'#ffde68',-.42,1.14,0,.34,.63,.24]],mid(cx),mid(cz));
        if(cx===51 && (cz===-294 || cz===-311)) landmark([
          [rod,'#672843',0,.44,-1,1.43,.88,1.43],[rod,'#fac43d',0,.97,-1,1.5,.25,1.5],
          [rod,'#3c2233',0,1.1,-1,1.13,.14,1.13],
          ...[-1,1].map(d=>[ball,'#ff9933',d*.29,1.28,-1,.49,.28,.59,0,d*.64])],mid(cx-1)-.3,mid(cz));
      }
      if(block && Land.chapter(Land.region(cx,cz))===6) {
        const at=parts=>landmark(parts,mid(cx),mid(cz));
        if(l==='.' && hash(cx,cz)<.19) (spots.salt||=[]).push([mid(cx),mid(cz),.45,hash(cz,cx)*6]);
        if(cx===46 && cz===-221) at([
          [ball,'#693829',-1,.35,0,1.3,.63,2.52],[ball,'#bb5a37',-1,.68,0,1.25,.36,2.46],
          [rod,'#573a35',-1,2.6,0,.1,5,.1],[box,'#fff3cd',-2,3.2,0,2.2,2.9,.13,0,.35,-.12],
          [ball,'#c7442b',-2,3.2,0,.69,.32,.38],[cone,'#c7442b',-2.7,3.2,.23,.36,.52,.2,0,0,1.57],
          ...Array.from({length:8},(_,i)=>[cone,'#e3ffff',-1+1.24*Math.cos(i*.79),.39,2.1*Math.sin(i*.79),.47,1.65,.53])]);
        if(cx===56 && cz===-244 || cx===46 && cz===-221) at([
          [rod,'#b55b33',1,.6,-.6,.68,1.2,.68],[rod,'#5adde1',1,1.21,-.6,.6,.05,.6],
          ...[.23,.97].map(y=>[rod,'#503443',1,y,-.6,.7,.14,.7]),
          [ball,'#ffe2a1',1,1.26,-.6,.41,.13,.16]]);
        if(l==='b') {
          at([[box,'#b04b32',0,.86,0,2.3,1.72,2.3],[cone,'#203852',0,2.18,0,2.08,1.65,2.08],
            [box,'#ffcb74',0,1,1.17,.82,.62,.06]]);
          continue;
        }
        // In the water beside the way north, never on it.
        if(cx===51 && cz===-261) landmark([[rod,'#375275',0,.7,0,2.7,1.4,2.7],[rod,'#d7f6fc',0,1.6,0,2.58,.4,2.58],
          [rod,'#c28038',0,2.5,0,.4,2,.4],...[0,1.57].map(a=>[box,'#8e4c2b',0,3,0,7,.35,.42,0,a])],mid(cx)-10.5,mid(cz-1));
      }
      if(block && Land.chapter(Land.region(cx,cz))===5) {
        const add=(name,s=1,a=0)=>(spots[name]||=[]).push([mid(cx),mid(cz),s,a]);
        if(l==='#') { add('wall'); continue; }
        if(l==='=') { add('bridge'); continue; }
        if(cx===49 && cz===-185) {
          landmark([[box,'#8e4434',-.7,.45,0,1.2,.9,1.35],[ball,'#c4673f',-.7,.9,0,.7,.62,.7],
            [box,'#3d1c28',-.7,.51,.7,.69,.65,.06],
            ...Array.from({length:17},(_,i)=>[ball,'#fffae7',.58*i,.06,-i*.15+.22*(i%2),.2,.045,.12]),
            [ball,'#aa4b19',10,.27,-2.5,.57,.35,.32],
            ...[-1,0,1].map(d=>[ball,'#f1ae60',10+d*.23,.47,-2.5,.06,.16,.22])],mid(cx),mid(cz));
        }
        if(cx===55 && cz===-182) landmark([[box,'#824430',0,.73,0,1.43,1.46,.11],
          ...Array.from({length:8},(_,i)=>[box,i%2?'#fdf6cf':'#c6371e',-.54+i*.15,.7,.09,.1,1.2,.05])],mid(cx),mid(cz));
        if(l==='.' && cz>=-198) add('rye',.7+.3*hash(cx,cz),hash(cz,cx));
        if(l==='o') { add('stone'); continue; }
        if(l==='T') continue;
        if(l==='b') {
          if(cz===-192 && cx===51 || cz===-186) {
            const w=cz===-192?3.5:1.2;
            landmark([[box,'#8a3820',0,1,0,w*2,2,w*2],
              ...[-1,1].map(d=>[box,'#d58b23',0,2.7,d*w*.54,w*2.2,.36,w*1.35,d*.52]),
              [box,'#43251a',0,.87,w,1.35,1.8,.14],
              [box,'#ffca44',0,1.84,w+.08,1.7,.12,.1],
              ...Array.from({length:44},(_,i)=>[cone,i%2?'#ffcd48':'#ffe991',Math.sin(i*9)*w,3.54,
                Math.cos(i*5)*w,.13,1.45,.13,0,0,.35])],
              mid(cx),mid(cz));
          }
          continue;
        }
        if(cx===46 && cz===-170) add('hull',1,.75);
        if(cx===46 && cz===-170 || cx===51 && cz===-190) {
          landmark([[ball,'#fce4b3',0,.48,0,.8,.58,.68],[ball,'#c33124',0,1.04,0,.47,.09,.22],
            [cone,'#c33124',-.49,1.05,0,.26,.38,.26,0,0,-1.57],[ball,'#271d20',.26,1.14,0,.065]],mid(cx),mid(cz));
        }
      }
      if (area.cave && l==='#') {
        // Beside a way out the rib stands back by what it bulges past its own cell.
        const aside=[1,-1].reduce((x,d)=>x-(beyond(cx+d,cz)==='G'?d*.5:0),0);
        if (beyond(cx,cz)!=='G' && [1,-1].some(d=>beyond(cx+d,cz)!=='#' || beyond(cx,cz+d)!=='#'))
          (spots.rib ||= []).push([mid(cx)+aside,mid(cz),1,0]);
        continue;
      }
      if(block && ((cx===52 && cz===-106) || (cx===62 && cz===-128)))
        (spots.hull ||= []).push([mid(cx),mid(cz),1,cz===-106?0:.45]);
      if(block && cz<=-121 && cz>=-162 && l==='=' && Land.chapter(Land.region(cx,cz))===4)
        (spots.bridge ||= []).push([mid(cx),mid(cz),1,0]);
      if(block && cz>=-162 && cz<=-107 && l==='~' && Land.chapter(Land.region(cx,cz))===4 &&
          hash(cx,cz)>(cz>=-138 && cz< -120?.56:.88))
        (spots.reeds ||= []).push([mid(cx),mid(cz),1,hash(cx,cz)]);
      if (block && cz===-88 && l==='=' && Land.region(cx,cz)==='3:maki')
        (spots.J ||= []).push([mid(cx),mid(cz),1,0]);
      if ('LK'.includes(l)) {
        (spots[l] ||= []).push([mid(cx),mid(cz),1,0]);
        continue;
      }
      if(block) wild.floor(spots,cx,cz);
      if (!GEO[l] || block && l==='X') continue;
      const open = (x, z) => !'#'.includes(letterAt(id, x, z));
      let near = false; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) near = near || open(cx + a, cz + b);
      if (l === '#' && !near) continue;
      const zone=block?Land.region(cx,cz):id;
      if(zone==='kyla' || zone==='metsa' || zone==='korpi') {
        if(l==='#' && zone!=='kyla') {
          wild.tree(spots,cx,cz,open,hash(cx,cz),hash(cz+9,cx),zone==='korpi');
          if(block) wild.undergrowth(spots,cx,cz,'sprig');
          continue;
        }
        if(l==='o') {
          wild.stone(spots,cx,cz);
          if(block) wild.undergrowth(spots,cx,cz,'grass');
          continue;
        }
        if(l==='n') {
          // The first cell of a run draws the whole bank.
          if(letterAt(id,cx-1,cz)!=='n') wild.add(spots,'drift',mid(cx+1),mid(cz),1,0);
          continue;
        }
        if(l==='f') wild.add(spots,'skirt',mid(cx)+.5*(hash(cx,cz)-.5),mid(cz)-.2,.9+.25*hash(cz,cx),0);
        if(l==='F' && block) wild.camp(spots,cx,cz);
      }
      const r = hash(cx, cz), r2 = hash(cz + 9, cx), free = 'FRXfn'.includes(l), low = l === '#' && open(cx, cz - 1);
      const s = free ? 1 : l === '#' ? (low ? 0.6 : 0.85) + r * 0.3 : 0.85 + r * 0.3;
      (spots[l] = spots[l] || []).push([mid(cx) + (free ? 0 : (r - 0.5) * 0.8), mid(cz) + (free ? 0 : (r2 - 0.5) * 0.8), s, free ? 0 : r2 * 6]);
      if (l === '#' && r2 > 0.4) spots[l].push([mid(cx) + (r2 - 0.7) * 2.4, mid(cz) + (r - 0.5) * 2.2, s * 0.72, r * 6]);
    }
    if(area.cave && AREAS[area.north]?.requires) {
      const [cx]=cellsOf(id,'G').find(([,cz])=>!cz);
      const door=new T.Mesh(join([0,1,2,3,4,5].flatMap(i=>{
        const x=(i-2.5)*.88, high=1.9+.7*hash(i,3), lean=(hash(i,7)-.5)*.24;
        return [[box,['#8fd0f2','#c4e8f8','#a6dbf4'][i%3],x,high/2-.1,.16*(i%2),.92,high,.62,0,(hash(i,5)-.5)*.5,lean],
          [peb,'#f3fbff',x-lean*high/2,high-.05,.16*(i%2),.56,.24,.44],[peb,'#e4f5fd',x+.3,.12,.5,.5,.3,.36]];
      })),solid);
      door.position.set((cx+1)*CELL,0,mid(0)+.35);
      door.castShadow=door.receiveShadow=true;
      Object.assign(door.userData,{own:true,to:area.north});
      place.add(door); thicket.push(['door',door]);
    }
    winter.decorate(spots,id,block,x0,z0,nx,nz);
    yield;
    if(block && z0>=-72 && z0<=-33) buildTrail(block,place,spots,thicket);
    yield;
    const early=!!block && Land.chapter(Land.region(block.x0,block.z0))===1;
    // The animals need the trees, so the tracks come before the trees are drawn.
    for(const make of [()=>block && wild.tracks(spots,wildlife),()=>wild.plants(spots)]) {
      const piece=make();
      yield;
      if(!piece) continue;
      const o=new T.Mesh(piece.geo,solid);
      Object.assign(o.userData,{own:true,band:early,piece});
      place.add(o);
      if(piece.animal) { place.userData.wild=o; wildlife.fold(o); }
    }
    const m = new T.Matrix4(), qt = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
    // In bands from north to south, so only what is in view is drawn.
    const bands = Object.entries(spots).flatMap(([l, all]) => Object.values(Object.groupBy ? Object.groupBy(all, o => Math.floor(o[1] / wild.depth(l))) : { all }).map(part => [l, part]));
    for (const [l, part] of bands) {
      const im = new T.InstancedMesh(GEO[l==='J'?'o':'LK'.includes(l)?'X':l], solid, part.length);
      part.forEach(([x, z, s, a, height=s], i) => im.setMatrixAt(i, m.compose(new T.Vector3(x, 0, z), qt.setFromAxisAngle(up, a), new T.Vector3(s, height, s))));
      if(wild.canopies.has(l)) winter.canopy(im,part);
      im.castShadow = im.receiveShadow = l !== 'n' && !DECOR.all.includes(l); im.receiveShadow||=l==='brook'; im.computeBoundingSphere(); place.add(im);
      if (l==='bridge' || 'XLKJ'.includes(l)) thicket.push([l,im]);
      else if(block && Land.chapter(Land.region(block.x0,block.z0))===1) im.userData.band=true;
      if (l === 'F') for (const [x, z] of part) { const f = new T.Mesh(wild.blaze, fireMat); f.position.set(x, 0, z); f.rotation.y = x + z; place.add(f); fires.push(f); }
      if (l === 'R') {
        // A dark cut in the stone and the rune inside it, which glows once the word is known.
        const [x,z]=part[0], stroke=(m,w,h,d,...at)=>{ const o=new T.Mesh(box,m); o.scale.set(w,h,d); o.position.set(...at); return o; };
        const cut=new T.MeshBasicMaterial({color:'#2f3644'});
        runeStone=new T.Mesh(box,new T.MeshBasicMaterial({color:DULL,toneMapped:false}));
        runeStone.scale.set(.1,1.3,.05); runeStone.position.set(x-.12,1.22,z+.36); runeStone.rotation.x=-.05;
        place.add(runeStone,stroke(cut,.2,1.44,.05,x-.12,1.22,z+.345));
        for(const y of [1.62,1.3]) for(const m of [cut,runeStone.material]) {
          const o=stroke(m,m===cut?.56:.46,m===cut?.2:.1,.05,x+.08,y,z+(m===cut?.342:.362)); o.rotation.z=.75; place.add(o);
        }
      }
    }
    for (const h of (block?AREAS.kyla:area).houses || []) {
      if(!contains(h.x,h.z)) continue;
      const o = new T.Mesh(join(wild.house(h)), solid), x = (h.x + 1.5) * CELL, z = (h.z + 1.5) * CELL; o.position.set(x, 0, z); o.castShadow = o.receiveShadow = true; o.userData.own = true; place.add(o);
      const glass = panes[h.id] = new T.MeshBasicMaterial({ color: '#ffc766', toneMapped: false });
      for (const wx of [-1.5, 1.7]) { const w = new T.Mesh(box, glass); w.position.set(x + wx, 1.4, z + 2.87); w.scale.set(0.95, 0.85, 0.06); place.add(w); }
    }
  }

  // All four chimneys share one transparent draw, including on the slow phone.
  // Lyyli says no smoke rises, so the house nearest to that line has none either
  // until the smithy's own fire burns.
  const smoke=new T.InstancedMesh(peb,
    new T.MeshBasicMaterial({color:'#8994a9',transparent:true,opacity:.32,depthWrite:false}),24);
  smoke.frustumCulled=false;
  scene.add(smoke);
  function chimneys(g,t) {
    smoke.count=0;
    if(g.area==='kyla' || g.area==='maa') for(const home of AREAS.kyla.houses) {
      // In the night picture the nearest smoke would drift across the smithy's door.
      if(home.id==='koti' && IlpoScene.shot===0) continue;
      if((home.id==='paja' || home.id==='koti') && villageStep(g)<Q.ILPO || home.id==='onni' && villageStep(g)>=Q.LOPPU) continue;
      const c=chunks.get(g.area==='maa'?Land.block(home.x,home.z):g.area);
      if(!c?.panes[home.id] || c.block?.missing) continue;
      const x=(home.x+1.5)*CELL+1.5,z=(home.z+1.5)*CELL-1;
      for(let j=0;j<6;j++) {
        const a=wrap(t*.36+j/6+home.x*.31);
        const r=(.25+.55*a)*(1-ease((a-.66)/.34));
        M.makeScale(r,r*.85,r);
        M.setPosition(x+2.6*a*a+.14*Math.sin(t*3+j),4.66+a*2.7,z+.22*Math.sin(6*a+t));
        smoke.setMatrixAt(smoke.count++,M);
      }
    }
    smoke.visible=!!smoke.count;
    if(smoke.visible) smoke.instanceMatrix.needsUpdate=true;
  }
  // Bullfinches hop between two patches of seed by the fence.
  const flock=new T.InstancedMesh(join([
    [ball,'#e94323',0,.26,0,.24,.25,.32],
    [peb,'#202139',0,.46,.18,.21,.19,.21],
    [peb,'#ffb13b',0,.43,.38,.09,.07,.13],
    [box,'#24263b',0,.24,-.36,.19,.07,.42,.3],
    ...[-1,1].map(d=>[peb,'#46526b',d*.17,.32,-.09,.12,.17,.29,.45])
  ]),solid,2);
  flock.frustumCulled=false;
  scene.add(flock);
  function birds(g,t) {
    flock.visible=g.area==='kyla' || g.area==='maa' && chunks.get(Land.block(4,12))?.block?.missing===false;
    if(!flock.visible) return;
    for(let i=0;i<2;i++) {
      const phase=wrap(.23*t+i*.38), outward=phase<.5;
      const hop=Math.min(1,(phase%.5)*4);
      const x=mid(4)-2+i*3+1.35*(outward?hop:1-hop);
      M.makeRotationY((outward?1:-1)*1.12+.35*Math.sin(7*t+i));
      M.multiply(peck.makeRotationX(hop===1?.49*Math.sin(9*t+i):-.2));
      M.setPosition(x,.41*Math.abs(Math.sin(2*Math.PI*hop)),mid(12)-.81-i*.22);
      flock.setMatrixAt(i,M.scale(S.setScalar(.81)));
    }
    flock.instanceMatrix.needsUpdate=true;
  }
  const peck=new T.Matrix4();
  function greet(f,id,t) {
    const j=f.userData.joints;
    if(!j || !FOLK[id]) return;
    const wave=ease((Math.sin(t*1.52)-.1)/.55);
    if(id==='lyyli') {
      j.armR.rotation.z=.1+wave*1.86;
      j.elbR.rotation.z=wave*(.63+.48*Math.sin(10*t));
      j.head.rotation.z=-.19*wave;
    } else if(id==='ilpo') {
      j.armR.rotation.x=-.8-.93*Math.abs(Math.sin(t*2.3));
    } else {
      j.head.rotation.y=.56*Math.sin(t*1.7);
      j.armL.rotation.x=-wave*1.2;
    }
  }
  // ---- People: the shared figure, with a sword for the hero ----
  const FOLK = {
    tytti:{top:'#44ccd2',bottom:'#2d2149',skin:'#fde7d5',hair:'#251836',s:1.1},
    lautta:{top:'#44ccd2',bottom:'#2d2149',skin:'#fde7d5',hair:'#251836',s:1.1},
    salli:{top:'#bc2943',bottom:'#493652',skin:'#e3ae88',hair:'#eeeeff',s:1},
    lyyli: { top: '#d9536b', bottom: '#59405c', skin: '#f3cfae', hair: '#e8c270', s: 0.68 },
    martta: { top: '#4f7a5a', bottom: '#6b4b3a', skin: '#edc4a0', hair: '#b9b4ae', s: 0.92 },
    onni: { top: '#3f6ea3', bottom: '#33404f', skin: '#e5b68e', hair: '#7b5a3a', s: 1 },
    ilpo: { top: '#6a4632', bottom: '#2f2f36', skin: '#dba67d', hair: '#3a2a22', s: 1.12 },
  };
  const shade = o => { o.traverse(c => { if (c.isMesh) c.castShadow = true; }); return o; };
  const make = o => window.AiPelitAsut3d ? AiPelitAsut3d.figure(T, o) : new T.Group();
  // Three visible jobs per region. Reuse actors and gold markers on chapter changes.
  const helpers=Object.values(FOLK).slice(-3).map(style=>{
    const actor=shade(make(style));
    actor.helper=true;
    const mark=new T.Mesh(new T.OctahedronGeometry(.23),new T.MeshBasicMaterial({color:0xffd24b}));
    scene.add(actor,mark);
    return {actor,mark};
  });
  const folk = {};
  for (const id in FOLK) { folk[id] = shade(make(FOLK[id])); folk[id].scale.setScalar(FOLK[id].s); folk[id].visible = false; scene.add(folk[id]); }
  const people=[...Object.values(folk),...helpers.map(o=>o.actor)];
  const villagers=Object.values(folk), shadows=contactShadows(T,scene,layer);
  let shadowCount=0;
  const sword = new T.Mesh(join([[box, '#e8eef6', 0, 0.62, 0, 0.085, 1.05, 0.045], [box, '#5f7690', 0, 0.61, 0, 0.15, 1.03, 0.025], [box, '#c79a3e', 0, 0.1, 0, 0.34, 0.07, 0.09], [box, '#5a3b28', 0, -0.04, 0, 0.06, 0.24, 0.06]]), solid);
  sword.castShadow = true;
  const forge=AREAS.kyla.houses.find(o=>o.id==='paja');
  const waitingBlade=sword.clone(false);
  waitingBlade.position.set(mid(forge.x+1)-.46,1.56,mid(forge.z+1)+3.13);
  waitingBlade.rotation.set(.31,0,-2.52);
  waitingBlade.scale.setScalar(1.58);
  waitingBlade.visible=false;
  scene.add(waitingBlade);
  function projected(o,y) {
    const p=o.localToWorld(new T.Vector3(0,y,0));
    return G3D.project(p.x,p.y,p.z);
  }
  G3D.guard=()=>waitingBlade.visible && projected(waitingBlade,.1);
  // A talk's own poses: half towards each other, half towards the view. The one
  // who speaks moves the arm on the near side, the other turns the head and nods.
  let rested=null;
  const look=new T.Vector3();
  function act(f,stage,side,me,t) {
    const j=f.userData.joints, k=stage.part, pair=Stage.pair;
    if(!j || !side) return;
    const turn=Math.atan2(side*(stage.wide?2.2:1),stage.actor?.8:1.6)-f.rotation.y;
    f.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*k;
    const speaks=pair?.speaker && (pair.speaker==='sina')===me, beat=pair?.beat??9;
    const up=speaks?ease(clamp(beat/.22,0,1))*(1-.75*ease(clamp((beat-1.6)/.5,0,1))):0;
    const stroke=up*(1+.3*Math.sin(beat*9));
    const nod=pair?.speaker && !speaks?.2*Math.max(0,Math.sin(beat*5))*(beat<2.5):0;
    const martta=f===folk.martta && speaks?.6*Math.sin(beat*9)*up:0;
    // The hand that carries the sword stays down.
    const left=side>0 || me && sword.visible, out=left?1:-1;
    const near=left?j.armL:j.armR, elbow=left?j.elbL:j.elbR, far=left?j.armR:j.armL;
    // Ilpo has the longest talks: both hands, then the near one, then the far one, over his own lines.
    const turnOf=f===folk.ilpo?lines.slice(0,pair?.line).filter(l=>l[0]==='ilpo').length%3:-1, one=turnOf===2?.15:1;
    const both=turnOf===1?.1:turnOf>=0?1:me && sword.visible?0:.3;
    const set=(o,x,y,z)=>o.rotation.set(o.rotation.x+(x-o.rotation.x)*k,o.rotation.y+(y-o.rotation.y)*k,o.rotation.z+(z-o.rotation.z)*k);
    set(j.head,nod,side*.35+martta,0);
    set(near,-.1-1.15*stroke*one,0,out*(-.1-.45*stroke*one));
    set(elbow,-.2-.7*up*one,0,0);
    if(turnOf===2) set(left?j.elbR:j.elbL,-.2-.7*up,0,0);
    set(far,-.1-1.15*stroke*both,0,out*(.1+.45*stroke*both));
    // Nobody points a sword at the one they talk to.
    if(me) sword.rotation.x+=.65*k;
    // Lyyli's arm says where the smithy is, for as long as the line is read.
    if(stage.wide && !me) set(j.armL,0,0,-2-.09*Math.sin(t*3));
    if(IlpoScene.inspecting && me) { set(j.armL,-2.9,0,-.62); set(j.armR,-2.9,0,.62); set(elbow,0,0,0); }
  }
  // The found sword is taken from its place, held up to be read and lowered, all in the hand that will carry it.
  const plate=document.createElement('canvas'); plate.width=320; plate.height=64;
  const written=new T.CanvasTexture(plate), found=new T.Group(), P=new T.Vector3(), R=new T.Quaternion(), Z=new T.Vector3();
  written.colorSpace=T.SRGBColorSpace;
  {
    const steel=new T.Mesh(join([[box,'#7f93b0',.45,0,0,1.14,.3,.03],[cone,'#7f93b0',1.19,0,0,.15,.34,.02,0,0,-Math.PI/2],
      [box,'#d5e0ee',.45,0,0,1.14,.2,.05],[cone,'#d5e0ee',1.14,0,0,.1,.24,.03,0,0,-Math.PI/2],
      [box,'#c79a3e',-.16,0,0,.09,.6,.13],[box,'#5a3b28',-.38,0,0,.36,.1,.1],[ball,'#c79a3e',-.6,0,0,.09,.09,.09]]),solid);
    const name=new T.Mesh(new T.PlaneGeometry(1.05,.21),new T.MeshBasicMaterial({map:written,transparent:true}));
    // The blade points to the left, and the name still reads from left to right.
    name.position.set(.45,0,.035); name.rotation.z=Math.PI;
    steel.castShadow=true; found.add(steel,name); found.visible=false; scene.add(found);
  }
  function engrave() {
    const c=plate.getContext('2d'), name=IlpoScene.playerName();
    if(plate.name===name) return;
    plate.name=name;
    c.clearRect(0,0,320,64); c.font='bold 54px Georgia,serif'; c.textAlign='center'; c.textBaseline='middle'; c.fillStyle='#24364a';
    c.fillText(c.measureText(name).width>0?name:'◇  ◆  ◇',160,34,308);
    written.needsUpdate=true;
  }
  // k: 0 held up, 1 in the hand, null when there is nothing to show.
  let taken=0;
  function raise(k,dt) {
    found.visible=k!==null;
    if(k===null) return void(taken=0);
    taken=Math.min(1,taken+dt/.4);
    engrave();
    sword.visible=false;
    found.position.set(hero.position.x+.3,2.52,hero.position.z+.1);
    found.quaternion.setFromEuler(new T.Euler(-.75,0,Math.PI-.06)); found.scale.setScalar(1);
    const j=hero.userData.joints, grip=new T.Vector3();
    // An arm that points at the grip.
    const aim=arm=>{
      arm.parent.updateWorldMatrix(true,false);
      Z.copy(grip); arm.parent.worldToLocal(Z).sub(arm.position).normalize();
      return R.setFromUnitVectors(P.set(0,-1,0),Z);
    };
    if(!k) {
      const back=1-ease(taken);
      R.copy(waitingBlade.quaternion).multiply(new T.Quaternion().setFromAxisAngle(Z.set(0,0,1),Math.PI/2));
      found.position.lerp(waitingBlade.position,back); found.quaternion.slerp(R,back);
      grip.set(-.38,0,0).applyQuaternion(found.quaternion).add(found.position);
      j.armR.quaternion.copy(aim(j.armR)); j.elbR.quaternion.identity();
      return;
    }
    sword.updateWorldMatrix(true,false); sword.matrixWorld.decompose(P,R,Z);
    // The held-up blade lies along x, the carried one along y.
    R.multiply(new T.Quaternion().setFromAxisAngle(Z.set(0,0,1),Math.PI/2));
    // The grip leads: out to the hand's side with the point up, then
    // down along the side. The blade never crosses the face.
    const to=P.clone().add(Z.set(-.04,0,0).applyQuaternion(R));
    grip.set(-.38,0,0).applyQuaternion(found.quaternion).add(found.position);
    const side=new T.Vector3(to.x-hero.position.x,0,to.z-hero.position.z).normalize().multiplyScalar(.95).add(hero.position).setY(1.75);
    const up=ease(clamp(k/.5,0,1)), down=ease(clamp((k-.5)/.5,0,1));
    grip.lerp(side,up);
    grip.lerp(to,down);
    found.quaternion.slerp(new T.Quaternion().setFromAxisAngle(Z.set(0,0,1),Math.PI/2),up).slerp(R,down);
    found.scale.setScalar(1-.3*Math.min(1,1.6*up));
    found.position.copy(grip).sub(Z.set(-.38*found.scale.x,0,0).applyQuaternion(found.quaternion));
    // The hand follows the grip down, and the free one just comes down.
    for(const [arm,elbow,hold] of [[j.armL,j.elbL,1-up],[j.armR,j.elbR,1-down]]) {
      arm.quaternion.slerp(arm===j.armR?aim(arm):R.setFromEuler(new T.Euler(-2.9,0,-.62)),hold);
      elbow.quaternion.slerp(R.identity(),hold);
    }
  }
  // Bake one shared mesh per draw step, including the arrow and string.
  // Five archers still cost five weapon draws on the phone.
  const bows=new Map();
  function bowFrame(pull,kick,loaded){
    const step=Math.round(16*pull-3*kick), key=step+(loaded?32:0);
    if(bows.has(key)) return bows.get(key);
    const depth=step*.022, z=-.25-depth;
    const pieces=[];
    for(const side of [-1,1]){
      pieces.push([rod,'#ebac55',0,.32*side,-.12,.05,.79,.05,-.34*side],
        [box,'#fff6ca',0,.34*side,-.25-depth/2,.028,Math.hypot(.68,depth),.028,Math.atan(depth*side/.68)]);
    }
    if(loaded) pieces.push([box,'#ffcf74',0,0,z+.54,.066,.066,1.08],
      [cone,'#edfaff',0,0,z+1.13,.13,.28,.13,Math.PI/2],
      [box,'#fa7842',0,0,z+.08,.04,.16,.17]);
    const geo=join(pieces);
    geo.userData={loaded,z};
    bows.set(key,geo);
    return geo;
  }
  const staff=join([[rod,'#845aa4',0,.27,0,.064,1.55,.064],[ball,'#8efffb',0,1.1,0,.19]]);
  const mantle=join([[box,'#168686',0,1.22,-.23,.86,.27,.54],
    [box,'#125368',0,.85,-.37,.78,.76,.12,.19],[box,'#edc467',0,.48,-.44,.78,.08,.13]]);
  const gem=join([[ball,'#ffb425',0,.14,0,.17]]);
  function dressGear(f,b,armed) {
    const blade=f.blade;
    if(!f.coat) {
      f.coat=new T.Mesh(mantle,solid);
      f.userData.joints.body.add(f.coat);
      f.gem=new T.Mesh(gem,solid);
      blade.add(f.gem);
    }
    f.coat.visible=!!b.coat;
    f.gem.visible=!!b.weapon;
    blade.visible=armed;
    blade.geometry=Saga.kind(b)===3?staff:steel;
    blade.rotation.set(Saga.kind(b)>=2?0:Math.PI/2,0,0);
    blade.position.set(0,-.3,.05);
  }
  const steel=sword.geometry;
  const friends = [];
  // On small phones draw each rigid part of a companion in one pass.
  // Keep the outfit colours, joint hierarchy, double-sided cloth and glowing details.
  const outfits=new Map();
  function batchOutfit(f) {
    const cache=outfits.get(f.outfit)||new Map();
    outfits.set(f.outfit,cache);
    for(const [name,joint] of Object.entries(f.userData.joints)) {
      if(!joint.isGroup) continue;
      const parts=joint.children.filter(m=>m.isMesh && m.material.isMeshStandardMaterial && m.material.side===T.FrontSide);
      if(!parts.length) continue;
      if(!cache.has(name)) cache.set(name,join(parts.map(m=>[
        m.geometry.type==='SphereGeometry'?ball:m.geometry,m.material.color,
        ...m.position.toArray(),...m.scale.toArray(),m.rotation.x,m.rotation.y,m.rotation.z
      ])));
      joint.remove(...parts);
      const part=new T.Mesh(cache.get(name),solid);
      part.castShadow=parts[0].castShadow;
      joint.add(part);
    }
  }
  // Keep the displayed heading independent of the action and of the Euler
  // angles used for recoil. Hidden or reassigned models have no previous pose.
  let drawing=0, elapsed=0, viewGame, viewGeneration;
  function face(model,a,immediate=false,striking=false,speed=0) {
    const p=model.facing??={};
    const {x,z}=model.position;
    if(!Number.isFinite(a)) a=p.yaw??model.rotation.y;
    const reset=p.frame!==drawing-1 || Math.hypot(x-p.x,z-p.z)>3 ||
      (model.helper && (x!==p.x || z!==p.z));
    if(reset || immediate) {
      p.yaw=a; p.left=0;
      if(reset) model.motion=null;
      if(reset && model===hero) arcs.cut();
    } else {
      const diff=a-p.yaw;
      const delta=Math.atan2(Math.sin(diff),Math.cos(diff));
      if(speed) { p.yaw+=clamp(delta,-speed*elapsed,speed*elapsed); p.left=0; }
      else {
      if(a!==p.target) p.left=.04+.12*Math.abs(delta)/Math.PI;
      if(striking) p.left=Math.min(p.left,.1);
      p.yaw+=delta*(p.left>elapsed?elapsed/p.left:1);
      p.left=Math.max(0,p.left-elapsed);
      }
    }
    Object.assign(p,{frame:drawing,x,z,target:a});
    model.rotation.set(0,p.yaw,0);
  }
  function drawFriends(others,t,dt,compact) {
    for (const f of friends) f.visible=false;
    for (const o of others || []) {
      const pt=G3D.project(o.x,1,o.z);
      if (!pt || pt[0]<-100 || pt[0]>vw+100 || pt[1]<-100 || pt[1]>vh+100) continue;
      let f=friends.find(body=>!body.visible && body.outfit===o.outfit && body.player===o.id && body.compact===compact);
      if (!f) {
        f=make(AiPelitOutfits.get(o.outfit));
        f.outfit=o.outfit; f.player=o.id; f.compact=compact;
        if(compact) batchOutfit(f);
        const blade=sword.clone(false);
        f.userData.joints?.elbR.add(blade);
        f.blade=blade;
        scene.add(f);
        friends.push(f);
      }
      f.visible=true;
      dressGear(f,o,o.sword);
      f.position.set(o.x,wild.deck(o.x,o.z),o.z);
      const seen=f.drawn=Strikes.friend(f,o,dt);
      fightPose(f,seen,face);
      pose(f,t,o.move,seen,dt);
    }
    for(let i=friends.length-1;i>=0;i--) if(!friends[i].visible){
      scene.remove(friends[i]);
      friends.splice(i,1);
    }
  }
  let hero = null;
  G3D.dress = o => {
    arcs.cut();
    if (hero) { scene.remove(hero); sword.clear(); }
    hero = shade(make(o || { top: '#2f6fd0' })); hero.scale.setScalar(1.05); scene.add(hero);
    winter.dress(hero);
    if(hero.scarf) {
      hero.outfit='hero:haalari';
      batchOutfit(hero);
    }
    const J = hero.userData.joints; if (J) { sword.position.set(0, -0.3, 0.05); sword.rotation.set(Math.PI / 2, 0, 0); J.elbR.add(sword); }
  };
  const ease=x=>{ x=clamp(x,0,1); return x*x*(3-2*x); };
  const buildTrail=ElkTrail.art(T,join,box,ball,cone,solid,gfx);
  const winter=WinterWood(T,scene,GEO,join,solid,box,cone,rod,peb,hash,ease,burst,DECOR,layer,wild);
  const target=new T.Quaternion(), angles=new T.Euler();
  const spark=new T.MeshBasicMaterial({color:0x9fffff,toneMapped:false});

  function ranged(f,kind,h,pull,kick,cast,age) {
    const blade=f.blade, J=f.userData.joints;
    if(kind===3 && !f.glow){
      f.glow=new T.Mesh(ball,spark);
      f.glow.position.y=1.1;
      blade.add(f.glow);
    }
    if(f.glow){
      f.glow.visible=kind===3 && (h.swing>0 || cast>0);
      f.glow.scale.setScalar(.12+.22*Math.max(cast,ease(age/.1)*(1-ease((age-.1)/.18))));
    }
    if(kind<2) return;
    if(kind===2){
      const loaded=h.hp>0 && !h.dodge && (h.draw>0 || h.swing<=.12) && !(h.action===5 && h.wordT>.25);
      blade.geometry=bowFrame(pull,kick,loaded);
    }
    // Keep the grip in the palm while the forearm lifts under it.
    blade.quaternion.multiplyQuaternions(J.armR.quaternion,J.elbR.quaternion).invert();
    if(kind===2) blade.rotateY(-J.body.rotation.y);
    blade.rotateZ(kind===2?-.52+.26*pull:-.18);
    blade.rotateX(kind===2?-.15*kick:.46-.85*cast);
  }

  // Solve the two arm segments in torso space. Keep the elbow out to
  // the side as the hand travels from the relaxed string to the cheek.
  const downAxis=new T.Vector3(0,-1,0), reach=new T.Vector3(), bend=new T.Vector3();
  function drawHand(f,J,dt){
    reach.set(0,0,f.blade.geometry.userData.z);
    for(const part of [f.blade,J.elbR,J.armR]) reach.applyQuaternion(part.quaternion).add(part.position);
    reach.sub(J.armL.position);
    const d=clamp(reach.length(),.04,.559);
    const along=(d*d+.27*.27-.29*.29)/(2*d);
    reach.normalize();
    bend.set(-1,-.55,0);
    bend.addScaledVector(reach,-bend.dot(reach)).setLength(Math.sqrt(.27*.27-along*along));
    bend.addScaledVector(reach,along);
    target.setFromUnitVectors(downAxis,bend.normalize());
    J.armL.quaternion.rotateTowards(target,24*dt);
    reach.multiplyScalar(d).addScaledVector(bend,-.27);
    target.copy(J.armL.quaternion).invert();
    reach.applyQuaternion(target).normalize();
    J.elbL.quaternion.rotateTowards(target.setFromUnitVectors(downAxis,reach),24*dt);
  }

  // Walk and run are two gaits, blended by the speed the hero is really drawn at. A step is so
  // long that the planted foot, which goes as far behind as it lands ahead, stays put on the snow: in the run
  // it cannot cover the whole step, and the rest of it is flown.
  const WALK=.72, RUN=1.36, LIMB=.84;
  function pose(f,t,move,h,dt) {
    const J=f.userData.joints;
    if(!J) return;
    if(!h) { face(f,f.rotation.y); J.elbL.rotation.x=J.elbR.rotation.x=-.3; return; }
    const m=f.motion??={x:h.x,z:h.z,phase:0,speed:0,pace:0,bob:0,thrust:0,fall:0,hit:0,hp:h.hp};
    const dx=h.x-m.x,dz=h.z-m.z, distance=Math.hypot(dx,dz);
    const mix=1-Math.exp(-22*dt);
    m.x=h.x; m.z=h.z;
    if(h.hp<m.hp) m.hit=.3;
    m.hp=h.hp;
    m.hit=Math.max(0,m.hit-dt);
    m.fall=clamp(m.fall+(h.hp<=0?dt:-dt)*2.6,0,1);
    const fall=ease(m.fall), hit=Math.sin(Math.PI*m.hit/.3)*(1-fall);
    const {leap,plant}=dodgePose(h.dodge,ease);
    // Half a turn of the phase is one step. A foot is on the ground `planted` each side of its middle.
    if(!h.dodge && distance<1) m.pace+=(distance/Math.max(.001,dt)/HERO.speed/f.scale.x-m.pace)*(1-Math.exp(-10*dt));
    const gait=ease((m.pace-.5)/.3), step=WALK+(RUN*Math.max(1,m.pace)-WALK)*gait, far=.36+.04*gait, planted=far*Math.PI/step;
    if(!h.dodge && distance<1) m.phase+=distance*Math.PI/(step*f.scale.x);
    m.gait=gait; m.landed=Math.floor((m.phase+planted)/Math.PI);
    m.speed+=(clamp(Math.min(move||0,distance/Math.max(.001,dt*1.6)),0,1)-m.speed)*mix;
    const run=m.speed*(1-leap)*(1-fall), stride=Math.sin(m.phase)*run, sprint=gait*run;
    winter.flutter(f,t,run);
    const breath=Math.sin(t*2.7), kind=Saga.kind(h.path||h);
    const recovering=recoverStrike(m,h,dt);
    const age=HERO.hit-h.swing, cut=ease((age-.043)/.125);
    const attack=h.swing>0?kind===1?1:ease(age/.08)*(1-ease((age-.165)/.135)):0;
    const pull=h.draw>0?clamp(1-h.draw/.26,0,1):0;
    const kick=h.swing>0 && !h.draw?1-ease(age/.21):0;
    const cast=h.wordT>0?ease((.45-h.wordT)/.105)*ease(h.wordT/.23):0;
    const thrust=kind===3?Math.max(attack,cast):0;
    // The staff cancels arm rotation, so smooth its own tilt between snapshots.
    const rate=recovering?11:20;
    m.thrust+=clamp(thrust-m.thrust,-rate*dt,rate*dt);
    let pitch=.14*run+.13*sprint+.022*breath, yaw=-(kind===1 && !cast && !h.dodge?Math.PI/30:.25)*stride, tilt=0;
    // The sword arm pumps less than the free one, or the blade would whip about.
    let right=(.62-.3*gait)*stride, left=-(.65+.5*gait)*stride, rz=.12, lz=-.12;
    let elbow=-.42-.35*run-.3*sprint, free=-.35-.35*run-.95*sprint, brace=0, wrist=Math.PI/2, stepOut=0, quick=0;
    if(kind===2){
      brace=Math.max(pull,kick,cast);
      right=-.91-.63*brace+.12*stride; rz=-.5+.18*brace;
      elbow=-.25+.21*brace;
      left=-.78-.48*brace-.16*stride; lz=.69-.6*brace;
      free=-.65-1.42*pull+.27*kick;
      yaw+=-.48*brace; pitch-=.2*kick;
    } else if(kind===3){
      right=-.32+.22*stride-thrust*(1.9-.81*cut);
      elbow=-.82+.73*thrust; rz=.3+.3*thrust;
      left+=.72*thrust; pitch+=.34*cut*thrust; yaw-=.43*thrust;
      brace=thrust;
    } else if(attack){
      const [,y,p,r,z,e,w,l,st]=Strikes.pose(h.combo,age), on=ease(age/.05)*(1-ease((age-.205)/.135));
      yaw+=(y-yaw)*on; pitch+=(p-pitch)*on; right+=(r-right)*on; rz+=(z-rz)*on; elbow+=(e-elbow)*on;
      wrist+=(w-wrist)*on; left+=(l-left)*on; lz-=.35*on; stepOut=st*on*(1-.75*run); quick=on;
      brace=.4*on;
    }
    if(cast){
      if(h.action===2){
        yaw+=1.38*Math.sin((.45-h.wordT)*15)*cast;
        rz+=1.35*cast; lz-=1.1*cast;
      } else if(h.action===11){
        left-=cast; free-=cast; lz+=.85*cast; pitch+=.3*cast;
      } else if(h.action===5){
        right-=.31*cast; left+=.72*cast; tilt-=.29*cast;
      } else {
        left-=(h.action===8?2.45:1.75)*cast;
        lz-=.45*cast; yaw+=.42*cast; tilt+=.19*cast;
      }
    }
    // Ease toward the current target even if a packet skips the wind-up or
    // a dodge cancels a charged shot. Limit angular travel in real time.
    const turn=(joint,x,y=0,z=0,quick=0)=>{
      target.setFromEuler(angles.set(x,y,z));
      const q=joint.quaternion, angle=q.angleTo(target);
      if(angle>1e-6) q.rotateTowards(target,Math.min((recovering?12:26+20*quick)*dt,angle*(1-Math.exp(-(recovering?22:48+150*quick)*dt))));
    };
    turn(J.body,(pitch+.63*leap+.23*plant-.42*hit)*(1-fall)-1.48*fall,yaw*(1-fall),tilt+.24*hit,quick);
    turn(J.head,-.2*sprint-.55*leap+.2*hit+.3*fall,-.68*yaw,.04*breath);
    turn(J.armR,right+.92*leap+.35*hit,0,rz+.67*fall,quick);
    turn(J.elbR,elbow-.55*leap,0,0,quick);
    if(kind===1) { m.wrist=(m.wrist??wrist)+clamp(wrist-(m.wrist??wrist),-30*dt,30*dt); f.blade.rotation.x=m.wrist; }
    m.out=(m.out||0)+clamp(stepOut-(m.out||0),-22*dt,22*dt);
    // Pivot around the hips rather than sending the head a metre ahead. A runner is lowest
    // over the planted foot and highest in the air.
    const p=J.body.position, lean=Math.cos(J.body.rotation.x);
    p.y-=m.bob;
    p.y+=(.018*breath+(run-sprint)*(.07-.145*Math.sin(m.phase)**2)-.07*brace-.09*Math.min(1.5,Math.abs(m.out))+
      .26*leap-.23*plant-.12*hit+.25*fall-p.y)*mix;
    p.y+=m.bob=sprint*(LIMB*(1-lean)-.085-.055*Math.cos(2*m.phase));
    p.z=-.66*Math.sin(J.body.rotation.x)*(1-fall);
    const hips=LIMB*lean+p.y, full=clamp(run/.3,0,1);
    // A planted foot travels back at ground speed. The other returns with
    // a bent knee. Counter the torso lean and twist at the hips.
    if(distance>.0001 && distance<1) m.travel=Math.atan2(dx,dz);
    const relative=(m.travel??f.facing.yaw)-f.facing.yaw;
    for(const side of [-1,1]){
      const thigh=side>0?J.legR:J.legL, shin=side>0?J.kneeR:J.kneeL;
      // From -planted to planted on the ground, then through the air to the next landing.
      const turned=m.phase+(side<0?Math.PI:0)+planted, at=turned-2*Math.PI*Math.floor(turned/(2*Math.PI))-planted;
      const air=Math.max(0,(at-planted)/(2*Math.PI-2*planted));
      const reach=full*(air?far*((2*air-1)*(1-gait)-Math.cos(Math.PI*air)*gait):-at*step/Math.PI);
      const lift=Math.sin(Math.PI*air)*run;
      let knee=.08+1.24*lift;
      if(sprint) {
        // The planted knee gives just as much as the hips come down. The heel comes up high behind.
        const bent=2*Math.acos(clamp(Math.hypot(reach,hips)/LIMB,.5,1));
        knee+=((air?.2+1.85*Math.sin(Math.PI*air**.8):bent)-knee)*sprint;
      }
      const foot=m.out*side, stance=foot>0?.42*foot:.34*foot;
      if(m.out) knee+=(2*Math.acos(clamp(Math.hypot(stance,hips)/LIMB,.5,1))-knee)*Math.min(1,Math.abs(m.out))*(1-run);
      knee+=.92*plant+.28*brace+(side>0?1.52:.63)*leap+.45*hit+.48*fall;
      const hip=LIMB*Math.cos(knee/2);
      const forward=Math.asin(clamp(reach*Math.cos(relative)/hip,-.8,.8));
      const across=Math.asin(clamp(reach*Math.sin(relative)/hip,-.8,.8));
      turn(thigh,-forward-Math.asin(clamp(stance/hip,-.8,.8))-knee*.5-.4*sprint*Math.sin(Math.PI*air)-pitch*run+side*(.29*brace+.81*leap),
        .3*side*lift*(1-gait),across+side*(.06+.17*brace),Math.max(sprint,quick));
      turn(shin,knee,0,0,Math.max(sprint,quick));
    }
    ranged(f,kind,h,pull,kick,m.thrust,age);
    if(kind===2 && f.blade.geometry.userData.loaded && !cast && !hit) drawHand(f,J,recovering?dt*.5:dt);
    else {
      turn(J.armL,left-.54*leap,0,lz-.82*fall-.5*hit);
      turn(J.elbL,free-.5*hit);
    }
  }

  // ---- Enemies: a body and legs each ----
  const eyes = [-1,1].flatMap(s=>[
    [ball,'#ffe78e',s*.24,.85,.48,.13],[ball,'#182633',s*.24,.85,.59,.06]
  ]);
  const necks=new Map();
  function animal(parts,start,end,y,z) {
    const neck=join(parts.splice(start,end-start)).translate(0,-y,-z);
    const body=join(parts);
    necks.set(body,{neck,y,z});
    return body;
  }
  const taper=new T.CylinderGeometry(.62,1,1,8);
  // The trunk's skin from the rump over the narrow waist to the hump: [z, height, half width, half depth].
  const trunk=[[-1.54,2.2,.001,.001],[-1.44,2.15,.34,.4],[-1.05,2.07,.6,.64],[-.45,2.13,.52,.5],[.1,2.18,.62,.66],
    [.58,2.27,.76,.86],[1,2.28,.7,.82],[1.36,2.3,.44,.56],[1.52,2.36,.001,.001]];
  // Rows of corners [x, y, z, colour] sewn into one smooth sheet; tubes close round.
  function sheet(rows,round) {
    const pos=[],col=[],idx=[],C=new T.Color(),n=rows[0].length;
    rows.forEach((row,j)=>row.forEach(([x,y,z,c],i)=>{
      C.set(c); pos.push(x,y,z); col.push(C.r,C.g,C.b);
      if(!j || !round && i===n-1) return;
      const p=(j-1)*n+i,q=(j-1)*n+(i+1)%n;
      idx.push(p,p+n,q,q,p+n,q+n);
    }));
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(col,3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  const elkTrunk=sheet(trunk.map(([z,y,w,h],j)=>Array.from({length:10},(_,i)=>{
    const a=i*TAU/10,up=Math.cos(a);
    return [Math.sin(a)*w,y+up*h,z,up<-.3?'#46362b':j>4?'#6d5441':'#5b4636'];
  })),true);
  // Moss hangs over the back like a coat of long hair: every second lock is
  // long, and it reaches lowest at the hump and the rump.
  const elkMoss=[-1,1].map(s=>sheet(Array.from({length:27},(_,i)=>{
    const z=-1.4+i*.103, n=trunk.findIndex(r=>r[0]>z), [p,q]=[trunk[n-1],trunk[n]], k=(z-p[0])/(q[0]-p[0]);
    const [,y,w,h]=p.map((v,m)=>v+(q[m]-v)*k), r=hash(i*7,s+3), waist=Math.exp(-(((z+.35)/.38)**2));
    // Clumps of three or four locks share a length, so the hem climbs and falls.
    const clump=hash(Math.floor((i+s)/3.4),s*4), side=(.62+.5*clump)*(1-.4*waist);
    const drop=(i%2?.5:.12)*(1.1-.6*waist)*(.4+r)*(.6+.7*clump);
    const at=(a,out,c)=>[s*(Math.sin(a)*w+out),y+Math.cos(a)*(h+out),z,['#3c5a41','#4d6a44','#55714a','#648054'][Math.floor(4*c)]];
    const end=at(1.5*side,.1,0);
    const row=[at(-.12,.05,r),at(.7*side,.08,hash(i,s+8)),at(1.25*side,.1,hash(i,s+6)),
      [end[0]+s*.04,end[1]-drop,z+.08*(r-.5),i%2?'#86a067':'#4a4a35']];
    return s>0?row:row.reverse();
  })));
  const BODY = {
    rapu:join([[ball,'#aa4036',0,.52,0,.68,.38,.53],...eyes,
      ...[-1,1].flatMap(s=>[[ball,'#f77b47',s*.7,.6,.54,.24,.31,.38],
        ...[-.4,0,.4].map(z=>[rod,'#722c37',s*.6,.22,z,.07,.68,.07,0,0,s*.9])])]),
    usva:join([[ball,'#508db8',0,.7,0,.54,.55,.5],...eyes,
      ...[-1,0,1].map(s=>[cone,'#acf0ed',s*.31,1.3,0,.23,1,.23,0,0,-s*.3])]),
    uppo:join([[rod,'#49394a',0,.9,0,.64,1.8,.64],[rod,'#83ba85',0,1.7,0,.7,.25,.7],
      ...eyes.map(([shape,c,x,y,z,r])=>[shape,c,x,y+.35,z+.17,r]),
      ...[-1,1].map(s=>[rod,'#62454c',s*.85,.9,0,.19,1.4,.19,0,0,s*.45])]),
    turso:join([[ball,'#18415a',0,1.65,0,1.35,1.6,1.17],
      [ball,'#238480',0,2.4,-.23,1.24,1.14,1.32],
      ...[-1,1].flatMap(s=>[[ball,'#f9b851',s*.54,2.16,1,.35,.27,.25],
        [ball,'#161c32',s*.54,2.16,1.2,.09,.22,.07]]),
      ...Array.from({length:8},(_,i)=>{
        const a=i*Math.PI/4;
        return Array.from({length:6},(_,j)=>{
          const r=.8+.24*j, bend=a+.035*j*j;
          return [ball,j%2?'#247879':'#24616e',Math.cos(bend)*r,.47+.14*Math.cos(j)+.03*j*j,Math.sin(bend)*r,.48-.05*j];
        });
      }).flat()]),

    susi: animal([[box, '#29324a', 0, 0.62, -0.05, 0.42, 0.42, 1.05], [box, '#46516a', 0, 0.78, 0.25, 0.5, 0.45, 0.5], [box, '#37405a', 0, 0.98, 0.68, 0.34, 0.32, 0.4], [box, '#3b4352', 0, 0.9, 0.95, 0.18, 0.16, 0.26], [cone, '#4a5464', -0.12, 1.24, 0.6, 0.08, 0.22, 0.08], [cone, '#4a5464', 0.12, 1.24, 0.6, 0.08, 0.22, 0.08], [box, '#9fe8ff', -0.1, 1.04, 0.89, 0.07, 0.06, 0.04], [box, '#9fe8ff', 0.1, 1.04, 0.89, 0.07, 0.06, 0.04], [cone, '#29324a', 0, 0.75, -0.8, 0.13, 0.7, 0.13, -1.9]],2,8,.81,.41),
    halla: join([[cone, '#21428e', 0, 0.75, 0, 0.42, 1.2, 0.42, Math.PI], [ball, '#3972be', 0, 1.45, 0, 0.32], [box, '#c6ffff', -0.11, 1.48, 0.28, 0.07, 0.11, 0.06], [box, '#c6ffff', 0.11, 1.48, 0.28, 0.07, 0.11, 0.06], [cone, '#18a3d8', 0, 1.9, 0, 0.13, 0.5, 0.13], [cone, '#18a3d8', 0.22, 1.8, 0, 0.1, 0.4, 0.1, 0, 0, -0.5], [cone, '#18a3d8', -0.22, 1.8, 0, 0.1, 0.4, 0.1, 0, 0, 0.5]]),
    kanto: join([[rod, '#6a5040', 0, 0.95, 0, 0.72, 1.4, 0.65], [rod, '#c9a877', 0, 1.67, 0, 0.62, 0.06, 0.56], [ball, '#5f7d4c', -0.4, 1.5, 0.3, 0.3, 0.2, 0.3], [box, '#ffcf5a', -0.24, 1.2, 0.62, 0.15, 0.13, 0.08], [box, '#ffcf5a', 0.24, 1.2, 0.62, 0.15, 0.13, 0.08], [box, '#2b1f18', 0, 0.85, 0.63, 0.5, 0.12, 0.08], [rod, '#5a4234', -0.85, 0.9, 0.15, 0.18, 1.1, 0.18, 0.3, 0, -0.4], [rod, '#5a4234', 0.85, 0.9, 0.15, 0.18, 1.1, 0.18, 0.3, 0, 0.4]]),
    // The trunk first, then what follows the neck, then the moss on the back.
    hirvi: animal([[elkTrunk,null,0,0,0],
      [taper,'#5d4838',0,2.72,1.38,.5,1.25,.52,.72],[taper,'#6d5441',0,3.26,1.98,.27,.95,.3,1.78],[ball,'#6d5441',0,3.38,1.66,.35,.36,.42],
      [ball,'#4a382c',0,3.13,2.28,.25,.22,.21],
      [box,'#8affc4',-.29,3.42,1.86,.06,.14,.2],[box,'#8affc4',.29,3.42,1.86,.06,.14,.2],
      ...[-1,1].map(s=>[cone,'#6d5441',s*.52,3.5,1.42,.13,.5,.08,0,0,-s*1.25]),
      // The beard under the throat.
      ...[[0,2.56,1.86,.95,.2],[-.16,2.68,1.68,.8,.17],[.17,2.6,1.62,1,.17]]
        .map(([x,y,z,l,r],i)=>[cone,i%2?'#648054':'#4d6a44',x,y,z,r,l,r*.7,Math.PI,0,x*.5]),
      ...[-1, 1].flatMap(s => [[rod, '#b79f7c', s * 0.75, 3.9, 1.5, 0.09, 1.5, 0.09, 0, 0, -s * 1], [rod, '#b79f7c', s * 1.35, 4.6, 1.5, 0.07, 1, 0.07, 0, 0, -s * 0.2], [rod, '#b79f7c', s * 0.95, 4.5, 1.6, 0.06, 0.9, 0.06, 0.3, 0, s * 0.1], [rod, '#b79f7c', s * 1.6, 4.3, 1.7, 0.06, 0.8, 0.06, 0.6, 0, -s * 0.9]]),...elkMoss.map(g=>[g,null,0,0,0]),
      ...[-1,1].flatMap(s=>[[ball,'#5b4636',s*.4,1.8,-1,.25,.5,.42],[ball,'#6d5441',s*.46,1.85,.8,.27,.56,.38]])],1,20,2.38,1.01),
  };
  // The wings pivot about their shoulders independently of the breast.
  const wings={};
  for(const [kind,coat,tip] of [['salpa','#30354d','#ffac38'],['louhi','#624070','#ffc76c'],['yosiipi','#273056','#9ab0ff'],['valkosiipi','#fffbe7','#68e9ff']]) {
    BODY[kind]=join([[ball,coat,0,.7,0,.45,.48,.69],[ball,coat,0,1,.47,.36],
      [cone,'#ffc450',0,.95,.87,.19,.53,.19,1.82],
      ...[-1,1].flatMap(d=>[[ball,tip,d*.23,1.09,.73,.079],
        [box,tip,d*.12,.7,-.69,.2,.08,.75,0,-d*.19],
        [cone,tip,d*.19,1.32,.42,.09,.39,.09,-.34,0,-d*.35]])]);
    wings[kind]=[-1,1].map(d=>join([
      [ball,coat,d*.54,0,0,.69,.15,.4],
      ...Array.from({length:6},(_,i)=>[ball,i%2?coat:tip,d*(.34+.174*i),-.01,.11-i*.1,.69,.066,.136,0,d*(1.22-.15*i)])]));
  }
  BODY.nielu=join([[cone,'#393060',0,1.3,0,1.45,3.8,1.45],
    [ball,'#8b7bda',0,2.4,0,1.2,1.17,.92],[ball,'#19132c',0,2.32,.42,1,1,.76],
    ...[-1,1].flatMap(d=>[[ball,'#ffb34e',d*.39,2.65,1.13,.14,.08,.08],
      [cone,'#c4faff',d*.86,3.36,.1,.32,1.61,.3,0,0,-d*.48],
      [cone,'#8975ca',d*1.35,1.44,.45,.47,2,.48,.7,0,-d*.42],
      [cone,'#fff2ba',d*.32,1.96,1.13,.1,.53,.1,Math.PI]])]);
  BODY.kehraaja=join([[cone,'#544281',0,.84,0,.65,1.67,.65],[ball,'#c7ffff',0,1.57,0,.33],
    ...[-1,1].map(d=>[cone,'#73deff',d*.52,1,0,.18,1.7,.18,0,0,-d*.55])]);
  BODY.vahti=BODY.kilina=BODY.susi;
  BODY.kupari=BODY.halla;
  BODY.neito=join([[cone,'#df8216',0,1.52,0,1.52,3.8,1.52],[rod,'#ffd961',0,.19,0,1.49,.24,1.49],
    [ball,'#ffe186',0,3.16,0,.72,.84,.71],[ball,'#ac5217',0,3.43,-.29,.89,.86,.75],
    [rod,'#642b43',0,2.06,0,.73,.26,.73],[ball,'#56e5d1',0,2.09,.72,.19],
    ...[-1,1].flatMap(d=>[[ball,'#442343',d*.26,3.25,.67,.11,.08,.08],
      [rod,'#ffd05e',d*.94,2.21,.19,.23,1.66,.23,0,0,d*.83],
      [rod,'#cf7520',d*.7,2.94,-.08,.22,1.98,.22]]),
    ...Array.from({length:7},(_,i)=>[cone,'#ffd63c',.68*Math.cos(i*.9),4,.68*Math.sin(i*.9),.29,1.15,.29])]);
  BODY.varjo8=BODY.susi;
  BODY.kipina8=BODY.halla;
  BODY.ahneus=join([[rod,'#362749',0,1.3,0,1.32,2.6,1.32],[rod,'#ffd56b',0,2.58,0,1.68,.28,1.68],
    [cone,'#1ccaba',0,3.2,0,1.64,1.18,1.64],[ball,'#ffb134',0,3.85,0,.37],
    ...Array.from({length:12},(_,i)=>{
      const a=i*Math.PI/6;
      return [box,i%2?'#e99c43':'#fff8ba',1.42*Math.sin(a),1.5,1.42*Math.cos(a),.28,1.7,.42,0,a];
    })]);
  BODY.riutta=BODY.susi;
  BODY.huuto=BODY.susi;
  BODY.ulappa=BODY.halla;
  BODY.harka=join([[ball,'#246078',0,1.5,0,1.23,1.18,1.85],[ball,'#17415c',0,1.72,1.44,1.04,1.13,.91],
    [ball,'#428695',0,1.35,2.16,.83,.49,.42],
    ...[-1,1].flatMap(d=>[[cone,'#f9df92',d*1.14,2.69,1.6,.38,1.94,.37,0,0,-d*.76],
      [ball,'#ff7335',d*.51,1.99,2.14,.2],[rod,'#1b3853',d*.72,.63,.95,.32,1.26,.32],
      [rod,'#1b3853',d*.72,.63,-.97,.32,1.26,.32],
      ...[0,1,2,3].map(i=>[cone,'#dffcff',d*.57,2.54-i*.13,.68-i*.6,.44,1.64,.42,-.49,0,-d*.38])])]);
  const fracture=join(Array.from({length:11},(_,i)=>[box,'#135068',Math.sin(i*2.4)*1.2,.11,Math.cos(i*2.4)*1.2,.11,.04,2+i%3*.42,0,i*2.4]));
  BODY.olki=BODY.susi;
  BODY.musta=join([[ball,'#35253b',0,.66,0,.54,.42,.8],[cone,'#31223c',0,.92,.6,.54,1,.54,1.4],
    ...[-1,1].map(d=>[ball,'#fdaa36',d*.23,1,.94,.1])]);
  BODY.akana=join([[cone,'#a64921',0,.78,0,.78,1.6,.78],[ball,'#ffdf67',0,1.45,0,.4],
    ...[-1,1].map(d=>[box,'#5e2e1a',d*.42,1.66,0,.14,1.13,.14,0,0,-d*.52])]);
  BODY.tonttu=join([[cone,'#392731',0,1.4,0,1.6,3,1.6],[ball,'#4e3432',0,2.6,.22,1],
    [cone,'#bb3d21',0,3.98,0,1.33,2.36,1.33,0,0,-.24],[ball,'#ffe0a6',0,2.43,1.24,.32],
    [cone,'#dfccb7',0,1.84,1.12,.8,1.73,.46,Math.PI],
    ...[-1,1].flatMap(d=>[[ball,'#ffe549',d*.38,2.76,1.12,.14],
      [rod,'#67403c',d*1.27,1.7,0,.4,1.74,.4,0,0,d*.34],
      [ball,'#ffb35b',d*1.53,1.22,.28,.48]])]);
  BODY.suohukka=BODY.kellohukka=BODY.susi;
  BODY.virvatuli=BODY.kehraaja;
  BODY.velka=join([[cone,'#231636',0,.92,0,1,2.35,1],[ball,'#19192c',0,1.84,0,.62],
    ...[-1,1].flatMap(d=>[[ball,'#ffb854',d*.25,1.86,.55,.09],
      ...Array.from({length:6},(_,i)=>[cone,i%2?'#23686d':'#1f163c',d*(.66+i*.23),1.48+i*.13,-i*.18,.36,2.25-i*.12,.34,0,0,-d*.48])])]);
  const LEG = { susi: join([[box, '#4a5464', 0, -0.25, 0, 0.13, 0.5, 0.15]]), hirvi: join([[rod, '#4a382c', 0, -0.75, 0, 0.17, 1.6, 0.17], [box, '#2b1f18', 0, -1.5, 0.05, 0.34, 0.2, 0.4]]) };
  const thigh=join([[rod,'#4a382c',0,-.36,0,.17,.82,.17]]);
  const shin=join([[rod,'#4a382c',0,-.36,0,.17,.82,.17],[box,'#2b1f18',0,-.72,.05,.34,.2,.4]]);
  const LEGS = { susi: [[-0.15, 0.5, 0.35], [0.15, 0.5, 0.35], [-0.15, 0.5, -0.4], [0.15, 0.5, -0.4]], hirvi: [[-0.45, 1.6, 0.8], [0.45, 1.6, 0.8], [-0.45, 1.6, -1], [0.45, 1.6, -1]] };
  const beasts = new Map();
  function beast(f) {
    // Snapshots replace objects. Match the movement tracks in online.js.
    const id=f.life??[f.kind,f.x0,f.z0].join();
    let b = beasts.get(id);
    if (b) return b;
    b = new T.Group(); b.userData.body = new T.Mesh(BODY[f.kind], solid); b.userData.body.castShadow = true; b.add(b.userData.body);
    if(f.kind==='harka') b.add(b.userData.crack=new T.Mesh(fracture,solid));
    if(f.kind==='kellohukka' || f.kind==='huuto') b.userData.body.add(new T.Mesh(join([[ball,'#ffcf49',0,.61,.66,.23]]),fireMat));
    const gait=KIND[f.kind].ai==='susi'?'susi':f.kind;
    const head=necks.get(BODY[f.kind]);
    if(head) {
      const neck=b.userData.neck=shade(new T.Mesh(head.neck,solid));
      neck.position.set(0,head.y,head.z); b.userData.body.add(neck);
    }
    b.userData.legs = (LEGS[gait] || []).map(([x,y,z],i)=>{
      const front=f.kind==='hirvi' && i<2;
      const l=shade(new T.Mesh(front?thigh:LEG[gait],solid));
      if(front) {
        const lower=l.userData.knee=shade(new T.Mesh(shin,solid));
        lower.position.y=-.78;
        l.add(lower);
      }
      l.position.set(x,y,z);
      if(f.kind==='hirvi') l.userData.rest=l.position.clone();
      b.add(l); return l;
    });
    if(f.kind==='halla') spirit.dress(b);
    if(wings[f.kind]) b.userData.wings=wings[f.kind].map(geo=>{
      const wing=new T.Mesh(geo,solid);
      wing.position.y=.84;
      b.userData.body.add(wing);
      return wing;
    });
    b.userData.radius=KIND[f.kind].r || .6;
    b.userData.x = f.x; b.userData.z = f.z; b.userData.walk = 0;
    scene.add(b); beasts.set(id, b); return b;
  }
  function drawBeast(f, t, dt) {
    const b = beast(f), u = b.userData, gone = Math.hypot(f.x - u.x, f.z - u.z);
    const jump=gone>=4, distance=jump || u.flight?0:gone;
    if(jump) {u.walk=u.bound=u.pace=0; u.launched=u.gallop=false;}
    u.walk += Math.min(1, distance) * (KIND[f.kind].boss ? 1.6 : 4); u.x = f.x; u.z = f.z;
    b.scale.setScalar(f.kind==='velka'?1.6:f.kind==='salpa'?2:f.kind==='louhi'?2.35:f.kind==='valkosiipi'||f.giant?1.45:1);
    b.position.set(f.x, f.kind === 'halla' ? 0.25 + Math.sin(t * 3 + f.x0) * 0.12 : 0, f.z);
    const directed=(f.st==='wind' || f.st==='act') && (f.dx || f.dz);
    // Ice throwers keep aiming after the first wind-up vector is set.
    // The elk turns its body round in sight, half a turn in .3 s, well before it can run.
    const turning=f.kind==='hirvi';
    face(b,f.a,directed && !turning,false,turning?Math.PI/.3:0);
    drawRecoil(b,f,dt,ease,hot,solid);
    if(u.flight) {
      const v=u.flight,w=ease(v.age/.24);
      b.position.set(v.x*(1-w)+v.end[0]*w,b.position.y+.8*Math.sin(Math.PI*w),v.z*(1-w)+v.end[1]*w);
      if((v.age+=dt)>=.24) u.flight=null;
    }
    b.visible=true;
    const wind=f.st==='wind'?ease(1-f.t/f.t0):0;
    const elk=f.kind==='hirvi', wolf=f.kind==='susi' || KIND[f.kind].ai==='susi', act=f.st==='act', stun=f.st==='stun';
    const mix=1-Math.exp(-17*dt), beat=Math.sin(t*3+f.x0);
    if(u.wings) {
      const queen=f.kind==='louhi';
      b.position.y=stun?0:queen?.46+wind*1.6:.31+beat*.1;
      if(queen && f.landing && f.st==='wind') {
        const dive=clamp(1-f.t/.32,0,1)**2;
        b.position.x+=(f.landing.x-f.x)*dive;
        b.position.z+=(f.landing.z-f.z)*dive;
        b.position.y*=1-dive;
      }
      u.wings.forEach((wing,i)=>{
        const side=i?1:-1;
        wing.rotation.z=side*(stun?-.38:wind*(queen?.68:-.5)+Math.sin(t*(queen?5:10))*.31);
        wing.rotation.y=side*(queen?.14:wind*.95);
      });
    }
    const remaining=elk && stun?FightView.remaining(f):0;
    const crash=elk && stun?1-ease((2.4-remaining)/.26):0;
    const dazed=elk && stun?ease(remaining/.2):0;
    const spring=f.kind==='susi' && !u.flight;
    if(!spring || !['act','rest'].includes(f.st)) u.launched=false;
    if(spring && act && !jump) u.launched=true;
    const land=u.launched && f.st==='rest'?ease((f.t-.63)/.27):0;
    // After a leap the wolf is off its balance: a foreleg gives, it tips over that shoulder and
    // gets up again. Only the drawing of the rest it already takes.
    u.stumble=spring && u.launched && f.st==='rest'?Math.sin(Math.PI*clamp((.84-f.t)/.78,0,1)):0;
    const gallop=u.neck && act && !u.flight;
    if(gallop && elk && f.lane) u.bound=-Math.hypot(f.lane.x-f.x,f.lane.z-f.z)*1.13;
    else if(gallop && spring && !u.gallop) u.bound=Math.max(0,leapTime(f)-f.t)*11*2.08;
    u.gallop=gallop;
    if(!gallop) u.bound=0;
    else if(!elk || !f.lane) u.bound=(u.bound||0)+Math.min(distance,dt*16)*(elk?1.13:2.08);
    const drive=gallop?Math.sin(u.bound):0;
    const recoilPose=wolf && u.contact?1-ease(u.contact.age/.21):0;
    // Bodies without a separate neck telegraph the attack with the whole torso.
    const rigid=wolf && !u.neck;
    const rock=elk && stun?.34*dazed+.12*crash:stun?.25+.05*beat:gallop?(elk?.09:-.11)+.16*drive:act?(wolf?-.32:.18):
      (rigid?.37:wolf?.18:elk?-.04:-.21)*wind+.025*beat;
    if(elk) {
      winter.glance(f,u.body,crash);
      u.body.rotation.z+=(.14*dazed*Math.sin(t*5)+.055*Math.sin(u.walk)*(u.pace||0)-u.body.rotation.z)*mix;
      // The trunk recoils over the feet. Keep the root at the collision point.
      u.body.position.z=stun?-.53*Math.sin(Math.PI*clamp((2.4-remaining)/.32,0,1)):0;
    }
    if(wolf) u.body.position.z+=(-.38*wind-.25*recoilPose-u.body.position.z)*mix;
    u.body.rotation.x+=(rock+.3*u.stumble-.38*recoilPose-u.body.rotation.x)*mix;
    if(u.crack) u.crack.visible=stun;
    const rise=-.15*land-.13*u.stumble-.34*dazed+(u.crack && stun?-.88:0)+(gallop?.08+.15*drive:wolf && act?.19:0)-(rigid?.32:wolf?.17:elk?.32:.14)*wind-.19*crash+.03*beat+.07*Math.abs(Math.sin(u.walk));
    u.body.position.y+=(rise-u.body.position.y)*mix;
    u.body.scale.y+=((1-(rigid?.33:wolf?.19:.09)*wind-.14*crash+(act?.05:0))-u.body.scale.y)*mix;
    u.legs.forEach((leg,i)=>{
      const step=Math.sin(u.walk)*(i===0 || i===3?1:-1);
      const swing=gallop?(elk?.68:1.04)*Math.sin(u.bound+(i<2?0:2.45)+(i%2?.39:-.39)):
        wolf && act?(i<2?-.96:.87):step*Math.min(.59,distance/Math.max(.001,dt)*.18);
      if(u.neck) {leg.userData.swing=swing;return;}
      leg.rotation.x+=(swing-leg.rotation.x)*mix;
      if(rigid) {
        // Lower the hips with the shell or wings so the legs stay underneath.
        leg.position.y+=(.5-.4*wind-leg.position.y)*mix;
        leg.rotation.z=(i%2?1:-1)*.52*wind;
      }
    });
    if(u.neck) animalStep(u,f,wind,distance,dt,mix,gallop,dazed,land);
    if(u.frost) spirit.pose(u,f,t,dt,wind,mix);
  }

  // ---- The ground paint that warns, and the things that fly ----
  const pool = (n, mk) => Array.from({ length: n }, () => { const m = mk(); m.visible = false; scene.add(m); return m; });
  // The bodies of later chapters copied the old spirit above and keep it.
  const spirit=FrostPictures(T,{scene,pool,join,box,ball,cone,rod,peb,solid,fireMat,ease});
  BODY.halla=spirit.body;
  const flat = (geo, color, op) => layer(new T.Mesh(geo, new T.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false })), 2);
  const disc = new T.CircleGeometry(1, 32).rotateX(-Math.PI / 2), lane = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
  // Borders inherit the exact clipped attack footprint, including its end time.
  function border(parts,width) {
    return join([-1,1].flatMap(side=>Array.from({length:parts},(_,i)=>
      [box,'#fff',side*(.5-width/2),.012,(i+.5)/parts,width,.006,(parts===1?1:.6)/parts])));
  }
  function edge(parent,geo,color) {
    const mesh=flat(geo,color,.85);
    mesh.renderOrder=3;
    parent.add(mesh);
    return mesh;
  }
  const charging=flat(lane,'#ed3328',.21);
  edge(charging,border(1,.026),'#8f173b');
  const ends=[0,1].map(i=>flat(new T.CircleGeometry(2,20,i?Math.PI:0,Math.PI).rotateX(-Math.PI/2),'#ed3328',.21));
  scene.add(charging,...ends);
  const discs = pool(4, () => flat(disc, '#ff4b3e', 0.35)), fills = pool(4, () => flat(disc, '#ff4b3e', 0.35)), lanes = pool(4, () => flat(lane, '#ff4b3e', 0.35));
  // A wolf's leap: all the ground its body can still hit, round at both ends, with a rim and
  // a point that says which way. One drawn shape; only its length and its strength change.
  const leaps=pool(2,leapMark);
  function leapMark() {
    const at=[],color=[],index=[],far=[],red=new T.Color('#ff4b3e'),pale=new T.Color('#ffcb83'),n=16;
    const put=(x,z,ahead,c,a)=>{ at.push(x,0,z); far.push(ahead); color.push(c.r,c.g,c.b,a); };
    const round=(r,c,a)=>{ for(let i=0;i<n;i++) {
      const front=i<n/2,w=Math.PI*(front?i/(n/2-1)-.5:(i-n/2)/(n/2-1)+.5);
      put(r*Math.sin(w),r*Math.cos(w),front,c,a);
    } };
    // The last shape is the part up to the first one it would bite, drawn over the whole strip.
    round(1.1,red,0); round(1.1,pale,.85); round(1.035,pale,.85); round(1.1,red,0);
    for(let i=1;i<n-1;i++) index.push(0,i,i+1);
    for(let i=1;i<n-1;i++) index.push(3*n,3*n+i,3*n+i+1);
    for(let i=0;i<n;i++) { const j=(i+1)%n; index.push(n+i,n+j,2*n+i,n+j,2*n+j,2*n+i); }
    put(0,.86,true,pale,.8); put(-.7,.1,true,pale,.8); put(0,.36,true,pale,.8); put(.7,.1,true,pale,.8);
    index.push(4*n,4*n+2,4*n+1,4*n,4*n+3,4*n+2);
    const geo=new T.BufferGeometry(), place=new T.Float32BufferAttribute(at,3), paint=new T.Float32BufferAttribute(color,4);
    geo.setAttribute('position',place); geo.setAttribute('color',paint); geo.setIndex(index);
    const o=flat(geo,'#fff',1);
    o.material.vertexColors=true; o.material.side=T.DoubleSide; o.frustumCulled=false;
    o.userData.set=(length,strength,bite=length)=>{
      o.userData.sweep=length;
      const near=bite<length-.05, past=near?.55*strength:strength;
      far.forEach((ahead,i)=>place.setZ(i,at[i*3+2]+(ahead?i>=3*n?bite:length:0)));
      for(let i=0;i<n;i++) { paint.setW(i,past); paint.setW(3*n+i,near?(strength-past)/(1-past):0); }
      place.needsUpdate=paint.needsUpdate=true;
    };
    return o;
  }
  // One merged mesh per target. The field only shows the next cut.
  const wheat=join(Array.from({length:7},(_,i)=>{
    const x=(i-3)*.28;
    return [[rod,'#c68b28',x,.75,x*x,.08,1.5,.08,0,0,-x*.2],
      [cone,'#ffe074',x*1.2,1.74,x*x,.28,.98,.28,0,0,-x*.2]];
  }).flat());
  const spring=join([[ball,'#1782ac',0,.1,0,1.55,.3,1.55],[ball,'#70ffff',0,.7,0,.8,1.8,.8]]);
  const skiff=join([[ball,'#703327',0,.4,0,1.65,.45,.82],[box,'#f9b85c',0,.76,0,2.5,.17,1.1],
    [rod,'#4e2319',0,1.8,0,.07,2.2,.07],[box,'#ffeee1',.58,2.2,0,1.08,1.2,.09]]);
  const shutter=join([[box,'#682c26',0,1,0,1.8,2,.34],[cone,'#ed9236',0,2.4,0,1.55,1,1],
    ...[-1,1].map(d=>[box,'#e1a533',d*.82,1,.2,.17,2,.16]),
    [box,'#ffdc67',0,1,.24,1.9,.26,.12],[ball,'#ffe493',0,1,.42,.4,.4,.22]]);
  const anvil=join([[box,'#345066',0,.52,0,1.7,1,1.2],[box,'#aacbdf',0,1.1,0,2.4,.4,1.5],
    [box,'#ffb739',0,1.34,0,.24,.1,1.55],[rod,'#ac6034',0,2,0,.11,1.4,.11,0,0,-.6],
    [box,'#ffdb6e',.38,2.56,0,1,.55,.5,0,0,-.6]]);
  const frost=join([-1,0,1].map(d=>[cone,d?'#80dfff':'#cfffff',d*.68,.95,0,.76,2.5,.76,0,0,-d*.42]));
  const gates=pool(4,()=>new T.Mesh(shutter,solid));
  const supplies=[wheat,spring,skiff,skiff,skiff,skiff,skiff].map(geo=>pool(1,()=>new T.Mesh(geo,solid))[0]);
  const [danger,blade]=pool(2,()=>flat(lane,'#ff3022',.46));
  blade.material.color.set('#ffed87');
  blade.material.opacity=.95;
  const lightEdge=new T.RingGeometry(2.84,3,48).rotateX(-Math.PI/2);
  const swan=new T.Mesh(join([
    [ball,'#fff7e2',0,.47,0,.78,.55,1.34],
    ...[-1,1].flatMap(d=>Array.from({length:5},(_,i)=>
      [ball,i%2?'#cfdefe':'#fffcf0',.58*d,.65+i*.07,-.2-i*.16,.28,.3,.86,.27])),
    ...Array.from({length:9},(_,i)=>[ball,'#fffaf1',0,.72+i*.163,.85+Math.cos(i*.63)*.17,.23,.29,.23]),
    [ball,'white',0,2.1,1.12,.32,.3,.48],
    ...[-1,1].map(d=>[ball,'#13162e',.27*d,2.16,1.25,.06]),
    [cone,'#ed9f39',0,2,1.68,.17,.65,.18,Math.PI/2]
  ]),solid);
  scene.add(swan);
  const wheel=new T.Mesh(join([[rod,'#65371e',0,0,0,.41,1,.41,Math.PI/2],
    ...Array.from({length:6},(_,i)=>[box,i%2?'#e09636':'#a85222',0,0,0,.32,4,.28,0,0,i*Math.PI/6])]),solid);
  wheel.position.set(mid(51),3,mid(-192)+3.6);
  scene.add(wheel);
  const sickle=new T.Mesh(join([[rod,'#79431c',0,0,0,.08,1.1,.08],
    ...Array.from({length:9},(_,i)=>[box,'#c5cfee',.31-.33*Math.cos(.42*i),.55+.33*Math.sin(.42*i),0,.19,.12,.08,0,0,1.57-.42*i])]),solid);
  scene.add(sickle);
  const kernels=pool(30,()=>new T.Mesh(join([[ball,'#ffe470',0,0,0,.11,.08,.2]]),fireMat));
  function harvest(g,region,t) {
    const done=g.chapter>5 || g.chapter===5 && g.q>=3;
    wheel.visible=region.startsWith('5:');
    wheel.rotation.z=done?0:t*.9;
    sickle.visible=region==='5:kyla';
    sickle.position.set(mid(48)+.6,done?.12:1.04,mid(-182)+.32);
    sickle.rotation.set(done?Math.PI/2:0,0,done?1:.4+Math.sin(4*t)*.78);
    kernels.forEach((o,i)=>{
      o.visible=wheel.visible;
      if(!o.visible) return;
      const phase=i/30+(done?-1:1)*t*.065;
      const u=phase-Math.floor(phase);
      const x=u<.2?46+u*25:51;
      o.position.set(mid(x)+.4*Math.sin(i),.25+.13*Math.cos(i+t*6),mid(-170-20*Math.max(0,u-.2)/.8));
    });
  }
  const traces=pool(3,()=>new T.Mesh(join([-1,1].flatMap(d=>[
    [ball,'white',d*.26,.11,d*.21,.19,.04,.39],
    [ball,'white',d*.26,.11,d*.21+.46,.17,.04,.15]
  ])),fireMat));
  const threshold=pool(1,()=>flat(lightEdge,'#ffe056',1))[0];
  const ripples=pool(6,()=>flat(lightEdge,'white',1));
  const wake=pool(1,()=>flat(lane,'#1c1027',.85))[0];
  function river(g,h,now,region) {
    const time=g.serverTime+Math.min(.25,(now-g.received)/1000);
    swan.visible=region==='4:suvanto';
    if(swan.visible) {
      const free=g.chapter>4 || g.chapter===4 && g.q>=3;
      swan.position.set(mid(free?53:60),.1*Math.sin(now*.002),mid(free?-160:-150));
      swan.rotation.y=-1+.23*Math.sin(now*.001);
    }
    for(const o of traces) o.visible=false;
    const foot=traces[0];
    foot.visible=region==='4:laituri' && g.chapter===4 && g.q===1;
    if(foot.visible) foot.position.set(mid(51),0,mid(-118));
    wake.visible=false;
    for(const o of ripples) o.visible=false;
    let n=0;
    function rim(at,r,color) {
      const o=ripples[n++];
      if(!o || !(r>0)) return;
      o.visible=true;
      o.position.set(at.x,.15,at.z);
      o.scale.setScalar(r/3);
      o.material.color.set(color);
    }
    if(region==='4:ruoko' && g.chapter===4 && g.field) {
      for(const [i,p] of Chapters.get(4).next(g).entries()) {
        const o=traces[i];
        o.visible=true;
        o.position.set(p.x,.07,p.z);
        rim(p,1.42,({a:'#fff9dc',h:'#ff8464',r:'#6ee4ff',t:'#ffd65c'})[p.action]);
      }
    }
    if(g.call) {
      const left=g.call.at-time, green=left<=Saga.GREEN;
      rim(g.call,.7,green?'#5aff94':'#250d42');
      rim(g.call,.6+Math.max(0,left)*2.1,green?'#5aff94':'#ffec92');
    }
    if(h.action===-3 && h.wordT>0) rim(h,.7+h.wordT,'#65ffed');
    for(const w of g.waves||[]) {
      const r=(time-w.start)*w.speed;
      if(r>w.radius) continue;
      rim(w,r+.22,'#25103d');
      rim(w,r,'#ffe792');
    }
  }
  // Unlit geometry avoids a new lighting shader for every party size.
  const wick=join([[ball,'#ff9434',0,0,0,.24,.31,.24],[cone,'#ffcf55',0,.33,0,.21,.69,.21],
    [ball,'#fff7bc',0,.04,.12,.17,.24,.17]]);
  const post=join([[rod,'#473556',0,.8,0,.11,1.6,.11],[rod,'#dda251',0,1.5,0,.42,.12,.42],
    [cone,'#394060',0,2.44,0,.56,.45,.56],...[-1,1].map(d=>[rod,'#e5ac65',d*.32,1.91,0,.04,.82,.04])]);
  const posts=[], lightsOnRoad=[];
  const haze=disc.clone();
  const colors=Array.from({length:haze.attributes.position.count},(_,i)=>[1,1,1,i?0:1]);
  haze.setAttribute('color',new T.Float32BufferAttribute(colors.flat(),4));
  function glowMesh() {
    const m=flat(haze,'#ffb13e',.67);
    m.material.vertexColors=true;
    return m;
  }
  // Bake the fins, scales and cheeks together. A flat silhouette swims
  // under the ice between breaches. The tail follows the bend separately.
  function fishBody(back,belly) {
    return join([
      [ball,back,0,0,0,1.26,1.17,3.8],
      [ball,belly,0,-.42,.4,1.2,.83,3.55],
      [ball,back,0,-.16,2.7,.96,.68,1.95],
      [ball,'#3e2132',0,-.37,3.7,.79,.18,1.1],
      [ball,belly,0,-.59,3.45,.84,.21,1.34],
      [cone,belly,0,1,-1.23,.62,1.55,.97,-.66],
      ...[-1,1].flatMap(d=>[
        [ball,'#ffc452',d*.8,.18,2.72,.24,.25,.32],
        [ball,'#161538',d*.96,.24,2.79,.15,.18,.19],
        [ball,belly,d*1.41,.03,.35,.55,.13,1.37,0,-d*.61,d*.25],
        ...Array.from({length:7},(_,i)=>[ball,i%2?'#9ae9d9':'#ffe594',d*.7,.78-i*.04,1.55-i*.62,.18,.22,.33])
      ])
    ]);
  }
  let school;
  function lake(g,h,t,region,light) {
    if(school) for(const mesh of Object.values(school)) mesh.visible=false;
    if(region==='10:pirtti' && (g.chapter>10 || g.q===34)) light(mid(51),1,mid(-470),90);
    if(region!=='11:selka' && !(region==='10:pirtti' && g.q===34)) return;
    if(!school) {
      const part=(geo,mat=solid)=>pool(1,()=>new T.Mesh(geo,mat))[0];
      const plain=new T.MeshBasicMaterial({vertexColors:true});
      const trail=join(Array.from({length:12},(_,i)=>[box,'#daffff',(i%2?1:-1)*(.9+i*.21),0,-i*.63,.12,.08,1.36,0,i%2?-.31:.31]));
      school={
        pike:part(fishBody('#164554','#72c69e')),
        salmon:part(fishBody('#99213e','#ff733c')),
        tail:part(join([-1,1].map(d=>[ball,'#fdac4b',d*.61,0,-.48,.61,.22,1.32,0,-d*.55]))),
        opening:part(join([[ball,'#142d52',0,0,0,2.2,.09,4.7],
          ...Array.from({length:24},(_,i)=>[cone,'#d7fafd',2.2*Math.sin(i*1.83),.2,4.5*Math.cos(i*1.83),.37,.5+i%4*.25,.47,i*.3])])),
        wake:part(trail,plain),
        blades:part(join([-1,1].map(d=>[box,'#edffff',d*.32,0,-1.02,.08,.08,2])) ,plain),
        buoy:part(join([[ball,'#ffb21f',0,.78,0,.49,.79,.49],[ball,'#fff6b8',0,.88,0,.51,.28,.51],
          [rod,'#853142',0,1.62,0,.065,1.56,.065],[box,'#ff4c36',.44,2.05,0,.91,.53,.08]]),plain),
        blaze:part(join(Array.from({length:15},(_,i)=>[cone,i%2?'#ff8b38':'#dc3054',i*.5-3.5,.51,0,.4,1+i%3*.45,.45,0,0,-.32])),plain),
        net:part(join(Array.from({length:16},(_,i)=>[box,i%2?'#ff8b38':'#dc3054',Math.floor(i/2)-3.5,.57,0,.09,1.46,.11,0,0,i%2?.72:-.72])),plain),
        hook:part(join(Array.from({length:10},(_,i)=>[ball,'#ffd56a',.51*Math.sin(i*.48),1.2+.51*Math.cos(i*.48),0,.16])),plain)
      };
    }
    if(region!=='11:selka') return;
    const story=Chapters.get(11),f=story.course(g.lakeTime??g.serverTime??0);
    const s=g.chapter===11 && story.steps[g.q];
    const {pike,salmon,tail,opening,wake,blades,buoy,net,hook}=school;
    const show=(m,x,y,z,a=0)=>{
      m.visible=true;
      m.position.set(x,y,z);
      m.rotation.y=a;
    };
    if(h.move>.6) show(blades,h.x,.13,h.z,h.a);
    if(h.tow) for(const o of [h,...g.others||[]]) if(o.tow) light(o.x,.84,o.z,56);
    if(Math.hypot(f.x-h.x,f.z-h.z)<30) {
      // Flatten the silhouette where it would hide the local skater.
      const clear=clamp((Math.hypot(f.x-h.x,f.z-h.z)-3.4)/2,0,1);
      const rise=clamp((Math.abs(f.age-4)-1.2)*.82,0,1)*clear;
      const leap=Math.sin(Math.max(0,rise)*Math.PI*.79);
      const a=f.heading, y=.19+leap*1.32;
      show(pike,f.x,y,f.z,a);
      pike.scale.y=.09+.91*rise;
      pike.rotation.x=-.24*leap;
      show(opening,f.x,.12,f.z,a);
      opening.scale.set(.55+.55*rise,.04+.96*rise,1);
      show(wake,f.x,.24,f.z,a);
      show(tail,f.x-3.46*Math.sin(a),y,f.z-3.46*Math.cos(a),a+.52*Math.sin(10*t));
      if(s && g.q>=story.bossStep && g.q<=36) {
        show(salmon,f.x+1.6*Math.cos(a),.31+clear*(2+leap),f.z-1.6*Math.sin(a),a+.24);
        salmon.scale.set(.54,.07+.47*clear,.54);
      }
      if(s && g.q<=36) light(f.x,y+.32+clear*.75,f.z,75+40*clear);
    }
    if(!s) return;
    const goal=story.target(g);
    if(!s.action) {
      if(!g.q || g.q===36) light(goal.x,1,goal.z,100);
      else if(s!==story.spots.at(-1)) {
        const {actor}=helpers[2];
        show(actor,goal.x,0,goal.z,Math.atan2(h.x-goal.x,h.z-goal.z));
        pose(actor,t,0);
      }
      return;
    }
    const marker=s.action==='r'?(g.q>=story.bossStep?school.blaze:net):s.action==='h'?hook:buoy;
    marker.scale.y=f.age>=5.4 && h.caught!==f.pass?1.4+.24*Math.sin(t*12):1;
    show(marker,goal.x,.15+.09*Math.sin(t*5),goal.z,s.action==='r'?story.course((f.pass+(h.caught===f.pass?1:0))*8).angle:t*2);
  }
  // The rock, loom and song belong to the viewer. None blocks a shared tile.
  let valley;
  function morning(g,h,t,region,light) {
    if(valley) for(const m of Object.values(valley)) m.visible=false;
    if(region==='11:selka' && (g.chapter>11 || g.q===Chapters.get(11).last)) light(mid(51),1,mid(-524),94);
    // Prepare the loom before stepping off the lake.
    if(region!=='12:aamu' && !(region==='11:selka' && g.chapter===11 && g.q>=36)) return;
    if(!valley) {
      const silk=new T.MeshBasicMaterial({vertexColors:true});
      const mesh=(parts,material=silk)=>pool(1,()=>new T.Mesh(join(parts),material))[0];
      const half=d=>mesh([[ball,'#575076',d*2,1.4,0,2.1,3.8,1.7],
        [ball,'#858699',d*3.4,.7,0,2.3,2.2,2],[ball,'#fff2e1',d*2,4,0,1.8,1.3,1.5]],solid);
      valley={
        left:half(-1),right:half(1),
        veil:mesh(Array.from({length:21},(_,i)=>[box,i%2?'#99ece9':'#ddd7ff',(i-10)*.32,2,0,.07,4,.09,0,0,i%2?.33:-.33])),
        spindle:mesh([[rod,'#723141',0,1,0,.13,2.6,.13],[cone,'#ffd164',0,1.8,0,.9,1,.9],
          ...Array.from({length:7},(_,i)=>[rod,i%2?'#f57851':'#ffeba0',0,.6+i*.12,0,.45,.1,.45])]),
        face:mesh([[ball,'#552245',0,1.8,0,1.7,1.8,.26],[ball,'#ff8366',0,1.2,.28,.45,.65,.1],
          ...[-1,1].map(d=>[ball,'#ffe9ae',d*.66,2.4,.25,.35,.13,.1]),
          ...Array.from({length:15},(_,i)=>[box,'#f64052',(i-7)*.5,.4,0,.17,1.2+Math.cos(i),.18,0,0,.35])]),
        disc:mesh([[ball,'#fff8c4',0,0,0,1.7,1.7,.5],
          ...Array.from({length:24},(_,i)=>[cone,i%2?'#ffa431':'#ffdd60',2.4*Math.sin(i*Math.PI/12),2.4*Math.cos(i*Math.PI/12),0,.21,i%2?1:1.9,.25,0,0,-i*Math.PI/12])]),
        ring:pool(1,()=>flat(lightEdge,'#ffd357',1))[0],
        thread:mesh([[box,'#ffe16e',0,0,0,.11,.08,1]]),
        grain:mesh(Array.from({length:36},(_,i)=>[cone,i%2?'#e09535':'#ffcf52',(i%6-2.5)*.49,.6,Math.floor(i/6)*.6,.13,1.5,.13,0,0,.25]))
      };
    }
    if(region!=='12:aamu') return;
    const c=Chapters.get(12),s=g.chapter===12 && c.steps[g.q],v=valley;
    const show=(m,x,y,z)=>{m.visible=true; m.position.set(x,y,z);};
    const rock=c.point(c.spots[1]),end=c.point(c.steps.at(-1));
    const open=g.sun || g.q>=5;
    show(v.left,rock.x-(open?3:0),0,rock.z-3);
    show(v.right,rock.x+(open?3:0),0,rock.z-3);
    if(open && g.sun!==1) show(v.veil,rock.x,0,rock.z-3);
    if(open) {
      show(v.disc,end.x,3.7+.17*Math.sin(t),end.z-4);
      v.disc.scale.setScalar(g.sun===1?.82:g.sun?.55:.35);
      v.disc.rotation.set(-.86,0,t*.15);
      if(g.sun===2) show(v.veil,end.x,1.8,end.z-3.3);
      if(g.sun===1) {
        show(v.grain,end.x+2.6,0,end.z);
        show(v.face,end.x-3,.15,end.z-1);
        v.face.rotation.set(-.88,.33,0);
      }
    }
    if(!s) return;
    const goal=c.target(g),center=c.point(s);
    light(h.x+.6,1.3,h.z,h.flame||30);
    show(v.ring,goal.x,.18,goal.z);
    v.ring.scale.setScalar(h.paired?.96:.75);
    v.ring.material.color.set(s.action==='roll'?'#ff3e59':s.action==='hush'?'#4cdeff':'#ffbf39');
    if(s.action==='roll') {
      show(v.face,goal.x,.24+.19*Math.sin(5*t),goal.z);
      v.face.rotation.set(-.88,.48*Math.sin(t),0);
    } else if(s.action==='spin' || s.action==='hit') {
      show(v.spindle,center.x,0,center.z);
      v.spindle.rotation.y=t*4;
      if(s.action==='spin' && Math.hypot(center.x-h.x,center.z-h.z)<11) {
        show(v.thread,(center.x+h.x)/2,.8,(center.z+h.z)/2);
        v.thread.scale.z=Math.hypot(center.x-h.x,center.z-h.z);
        v.thread.rotation.y=Math.atan2(center.x-h.x,center.z-h.z);
      }
    } else if(s.action==='talk' || s.action==='choose') {
      const {actor}=helpers[2];
      show(actor,goal.x,0,goal.z);
      actor.rotation.y=Math.atan2(h.x-goal.x,h.z-goal.z);
      pose(actor,t,0);
    }
    if(s.action!=='hush' && s.action!=='roll') light(goal.x,.7,goal.z,100);
  }
  let grove;
  function forest(g,h,t,region,light) {
    if(grove) for(const m of grove.shown) m.visible=false;
    const approach=region==='12:aamu' && g.sun;
    if(approach) light(mid(51),1,mid(-604),95);
    // Prepare the sound rings while the crossing beacon is visible.
    if(region!=='13:lehto' && !(approach && h.z<mid(-590))) return;
    if(!grove) {
      const mesh=parts=>pool(1,()=>new T.Mesh(join(parts),solid))[0];
      const ring=()=>pool(1,()=>flat(lightEdge,'white',1))[0];
      const pair=f=>[-1,1].flatMap(f);
      // Each prop is built on its first scene. In particular the den is
      // hundreds of metres away when the player first crosses the border.
      const models={
        body:()=>mesh([[ball,'#51312d',0,1.1,0,3.8,1.95,2.1],
          ...pair(d=>[[ball,'#372126',2.4*d,.55,1.4,.84,.59,1.4],
            ...[-1,0,1].map(i=>[cone,'#edc484',2.4*d+i*.38,.48,2.77,.16,.66,.16,1.4])])]),
        face:()=>mesh([[ball,'#814630',0,0,0,1.85,1.55,1.3],
          ...pair(d=>[[ball,'#55302b',d*1.35,1.03,0,.62,.65,.41],[ball,'#bd7153',d*1.35,1.03,.22,.37,.43,.3],
            [ball,'#341f24',d*.77,.36,1.09,.34,.075,.09]]),
          [ball,'#e1a868',0,-.22,1.23,.99,.74,.72],[ball,'#291c24',0,.12,1.81,.49,.28,.26]]),
        eyes:()=>mesh(pair(d=>[[ball,'#ffcb60',d*.77,.36,1.1,.23,.26,.16],[ball,'#311620',d*.77,.34,1.23,.13,.2,.08]])),
        stump:()=>mesh([[rod,'#6d4032',0,.42,0,1.07,.86,1.07],[rod,'#ffc177',0,.88,0,.94,.06,.94],
          ...Array.from({length:5},(_,i)=>[box,'#773429',i*.24-.5,.93,0,.09,.04,1,0,.19])]),
        ear:()=>mesh([[rod,'#783825',0,.86,0,.78,1.75,.78],[ball,'#ebb354',0,2,0,1,1.37,.64],
          [ball,'#783825',0,2,.37,.67,1,.45],[ball,'#ffdf89',.2,1.76,.7,.42,.55,.24]]),
        bird:()=>mesh([[ball,'#19679a',0,0,0,.66,.54,1],[ball,'#46c7ea',0,.55,.49,.58],
          [cone,'#ffb32a',0,.52,1.22,.24,.68,.23,1.57],
          ...pair(d=>[[ball,'#142144',d*.31,.72,.95,.1],[ball,'#367bc0',d*.84,.24,0,.76,.14,.53,0,0,d*.52]])]),
        axe:()=>mesh([[rod,'#502343',0,0,0,.15,3,.15],[box,'#e3efff',.48,.93,0,1.25,.78,.36],
          [box,'#70acde',1.14,.93,0,.33,1.34,.44]]),
        jaws:()=>mesh(pair(d=>Array.from({length:7},(_,i)=>[cone,'#ffe5bf',.49*(i-3),.4,d*(1.6-.13*(i-3)**2),.2,.95,.21]))),
        feather:()=>mesh([[ball,'#7aeaff',0,0,0,.36,1,.12,0,0,-.48],[box,'#ffffff',0,-.3,.12,.07,1.95,.07,0,0,-.48]]),
      };
      grove={shown:new Set(),rim:ring(),other:ring(),wave:ring(),pulse:ring()};
      for(const [key,build] of Object.entries(models)) {
        let model;
        Object.defineProperty(grove,key,{get:()=>model??=build()});
      }
    }
    if(approach) return;
    const a=grove,c=Chapters.get(13),s=c.scene(g),v=h.forest||{};
    function show(m,{x,z},y) {
      a.shown.add(m);
      m.visible=true;
      m.position.set(x,y,z);
    }
    function circle(m,p,r,color) {
      show(m,p,.13);
      m.scale.setScalar(r/3);
      m.material.color.set(color);
    }
    const stump=c.point([35,6]),den={x:stump.x,z:stump.z-4};
    if(Math.hypot(den.x-h.x,den.z-h.z)<36) {
      const awake=g.chapter>13 || g.q===c.last;
      const rise=(awake?2.45:1.04)+.09*Math.sin(t*2);
      show(a.body,den,0);
      show(a.face,{x:den.x,z:den.z+1.6},rise);
      a.face.rotation.x=awake?-.43:.15;
      if(awake) {show(a.eyes,a.face.position,rise);a.eyes.rotation.x=a.face.rotation.x;}
      show(a.stump,stump,0);
    }
    const volume=Chapters.noise(h);
    if(volume) circle(a.wave,h,.6+(t*1.8%1)*volume,volume===1?'#96faff':'#ffc854');
    if(!s) return;
    for(const [i,p] of c.next(g).entries()) {
      const danger=v.phase==='rush',blue=v.phase==='open' || p.act==='s' || p.act==='pass';
      circle(i?a.other:a.rim,p,danger?v.radius:2.08,danger || p.act==='d'?'#ff4339':blue?'#68faff':'#ffe267');
      if(p.act==='e') {
        const left=Math.max(0,v.until-g.lakeTime);
        show(a.axe,p,danger?1+left*1.6:blue?.38:2+.2*Math.sin(t*3));
        a.axe.rotation.z=blue?1.6:danger?-1.4+left:.45;
        if(danger) circle(a.pulse,p,v.radius*Math.min(1,left/v.delay),'#ff9983');
      } else if(p.act==='d') show(a.jaws,p,0);
      else if(p.act==='s') show(a.feather,p,1.4+.22*Math.sin(t*4));
      else if(p.act==='h') show(a.stump,p,0);
      else if(s.gate) {
        const ear={x:p.x,z:p.z-2.65},source=v.source || (v.open?s.bird:h);
        show(a.ear,ear,0);
        a.ear.rotation.y=Math.atan2(source.x-ear.x,source.z-ear.z);
        show(a.bird,s.bird,1.4+.3*Math.sin(t*6));
        if(v.open || v.alert) circle(a.pulse,source,1+t*3%3,v.open?'#84ff95':'#ff5949');
      } else light(p.x,1.25,p.z,94);
    }
  }
  function moon(g,h,t,region) {
    posts.forEach(o=>o.visible=false);
    for(const {glow,fire} of lightsOnRoad) glow.visible=fire.visible=false;

    let used=0;
    function light(x,y,z,power) {
      if(!lightsOnRoad[used]) lightsOnRoad.push({
        glow:pool(1,glowMesh)[0],fire:pool(1,()=>new T.Mesh(wick,fireMat))[0]});
      const {glow,fire}=lightsOnRoad[used++];
      glow.visible=fire.visible=true;
      glow.position.set(x,.055,z);
      glow.scale.setScalar(.85+power*.047);
      fire.position.set(x,y+.07*Math.sin(5*t+x),z);
      fire.scale.setScalar(.46+power*.007+.08*Math.sin(13*t));
    }
    lake(g,h,t,region,light);
    morning(g,h,t,region,light);
    forest(g,h,t,region,light);
    // Lead the hero north and warm up the glow shader before the crossing.
    if(region==='9:pesä' && (g.chapter>9 || g.q===5)) light(mid(51),1.2,mid(-414),58);
    if(Land.chapter(region)!==10) return;
    const story=Chapters.get(10);
    for(const o of [h,...g.others||[]]) if(o.hp>0 && o.flame) light(o.x+.68,1.42,o.z,o.flame);
    story.lamps.forEach((s,i)=>{
      const {x,z}=story.point(s);
      if(Math.hypot(x-h.x,z-h.z)>24) return;
      const m=posts[i]??=pool(1,()=>new T.Mesh(post,solid))[0];
      m.visible=true; m.position.set(x,0,z);
      if(g.q>s.q) light(x,1.82,z,77);
    });
    const s=story.steps[g.q];
    if(!s || s.area!==region || s.action==='fight') return;
    const {x,z}=story.point(s),{mark,actor}=helpers[2];
    mark.visible=true; mark.rotation.y=t*2;
    mark.position.set(x,2.94+.14*Math.sin(t*3),z);
    if(s.action==='talk' && s.q && s.label!=='Sukkula' && s.q<story.bossStep) {
      actor.visible=true;
      actor.position.set(x,0,z);
      actor.rotation.y=Math.atan2(h.x-x,h.z-z);
      pose(actor,t,0);
    }
  }
  const halos=[];
  const stripes=join(Array.from({length:9},(_,i)=>{
    const z=(i-4)*.6;
    return [box,'#fff0c1',0,0,z,2*Math.sqrt(SLAM**2-z**2),.015,.13];
  }));
  const marks=pool(1,()=>new T.Mesh(stripes,new T.MeshBasicMaterial({vertexColors:true})));
  const arrows=pool(24,()=>new T.Mesh(join([[box,'#ffcf74',0,0,0,.08,.08,1.1],
    [cone,'#edfaff',0,0,.6,.15,.32,.15,Math.PI/2]]),fireMat));
  const runes=pool(24,()=>new T.Mesh(ball,new T.MeshBasicMaterial({color:'#69eeff'})));
  const shards=pool(8,()=>new T.Mesh(spirit.dart,fireMat)), flames = pool(4, () => new T.Mesh(ball, new T.MeshBasicMaterial({ color: '#ff9a3c', toneMapped: false })));
  const berries = pool(8, () => new T.Mesh(join([[ball, '#d8263b', -0.14, 0.2, 0, 0.17], [ball, '#e8364b', 0.14, 0.2, 0.05, 0.17], [ball, '#c81f33', 0, 0.4, 0, 0.17], [box, '#4c8a4a', 0.05, 0.6, 0, 0.28, 0.05, 0.16]]), solid));
  const N = 90, bits = new T.InstancedMesh(peb, new T.MeshBasicMaterial({ toneMapped: false }), N), bit = Array.from({ length: N }, () => ({ t: 0 }));
  bits.frustumCulled = false; for (let i = 0; i < N; i++) bits.setColorAt(i, new T.Color('#fff')); scene.add(bits);
  const arcs=Strikes.arcs(T,scene), trail=arcs.trail;
  const ranks=RankPictures(T,pool,join,box,cone,trail,cam);
  // After the joints have been posed, so that every place is where the blade is seen.
  function bladeTrail(h,t) {
    if(sword.visible && Saga.kind(h.path)<2 && HERO.hit-h.swing<.3) Touch.blade(viewGame,h,sword.localToWorld(V.set(0,1.14,0)));
    arcs.hero(h,sword,t);
    arcs.friends(friends,h,t);
  }
  // Only the rendered body reacts. Never pause input, prediction or warning clocks.
  // A lightened skin: eyes, moss and antlers can still be told apart.
  const hot=lam({emissive:'#ffd9a8',emissiveIntensity:.1}); hot.color.setRGB(2.5,2.3,2);
  const glint=join(Array.from({length:8},(_,i)=>{
    const a=i*Math.PI/4, length=i%2?.44:1;
    return [cone,i%2?'#ffffff':'#ffe6d4',-Math.sin(a)*length*.5,Math.cos(a)*length*.5,0,.105,length,.075,0,0,a];
  }));
  const flashes=pool(6,()=>new T.Mesh(glint,new T.MeshBasicMaterial({toneMapped:false,vertexColors:true})));
  let lastShots=[];
  // The corner of the drawn skin nearest to the blade's last sweep, a little towards the eye.
  // Never the antlers round or behind the hero.
  function bladeOn(b) {
    const sweep=arcs.sweep().slice(-4).flatMap(({tip,base})=>[.5,.75,1].map(k=>base.clone().lerp(tip,k)));
    let best=Infinity;
    const at=new T.Vector3(), p=new T.Vector3(), away=Math.hypot(hero.position.x-b.position.x,hero.position.z-b.position.z)-.6;
    b.updateWorldMatrix(true,true);
    if(sweep.length) b.userData.body.traverseVisible(o=>{
      const corners=o.isMesh && o.geometry.attributes.position;
      if(corners) for(let i=0;i<corners.count;i++) {
        p.fromBufferAttribute(corners,i).applyMatrix4(o.matrixWorld);
        if(Math.hypot(p.x-b.position.x,p.z-b.position.z)<Math.max(away,1)) for(const s of sweep) { const d=p.distanceToSquared(s); if(d<best) { best=d; at.copy(p); } }
      }
    });
    return best<Infinity && at.add(p.copy(cam.position).sub(at).setLength(.25));
  }
  let metSwing,metAt=0;
  function contact(x,z,damage,armour,impact) {
    const b=beasts.get(impact?.life), u=b?.userData;
    // A projectile may belong to another hero. Size by confirmed damage.
    const heavy=damage>=30, color=armour?'#bddfff':heavy?'#ff9331':'#fff1e4';
    const remote=!!impact?.remote, force=(armour?.68:heavy?1.35:1)*(remote?.6:1);
    const way=u && !u.fall && impactDirection(viewGame,lastShots,x,z,impact.cue,b.rotation.y);
    if(way && !armour && !(remote && u.contact)) u.contact={age:0,force,...way};
    const flash=flashes.find(o=>!o.visible) || flashes[0];
    flash.visible=true;
    flash.userData={age:0,force:armour?force:(heavy?.89:.48)*(remote?.7:1)};
    flash.position.set(b?.position.x??x,1.35,b?.position.z??z);
    // On a big animal the sword shows exactly where it met the skin. Else on the side the
    // blow came from, not inside the body.
    const met=way && !remote && u.radius>1 && impact.cue && impact.cue===viewGame.heroes[0].swingId && bladeOn(b);
    if(met) flash.position.copy(met);
    else if(way) { const r=u.radius*b.scale.x*(armour?.95:.6); flash.position.x-=way.dx*r; flash.position.z-=way.dz*r; }
    if(impact?.cue!=null) {
      if(landed.size>60) landed.clear();
      landed.set(blow(impact),flash.position.clone());
      // The rest of this swing turns to the first one it met.
      const me=viewGame.heroes[0];
      if(b && !remote && impact.cue===me.swingId && metSwing!==me.swingId && me.attack?.kind<2) { metSwing=me.swingId; metAt=Math.atan2(b.position.x-hero.position.x,b.position.z-hero.position.z); }
    }
    flash.material.color.set(color);
    // Bark turns the blow away where it landed. The big body never hides that spark.
    flash.material.depthTest=!armour; flash.renderOrder=armour?9:0;
    if(armour) flash.material.color.setRGB(.52,1,1.9);
    const from=armour?flash.position:b?.position;
    burst((met||from)?.x??x,met?met.y:1,(met||from)?.z??z,armour?3:heavy?7:3,color,force*3);
  }
  G3D.touch=contact;
  // Where on the picture a blow landed, for its number. The spark may have been drawn before the world's word.
  const landed=new Map(), blow=i=>i.life+'|'+String(i.cue).split('.')[0];
  G3D.landed=impact=>impact?.cue==null?null:landed.get(blow(impact));
  G3D.bodyAt=life=>{ const b=beasts.get(life); return b && {x:b.position.x,z:b.position.z}; };
  const downed=new Set(); // An elk dies once.
  G3D.resetCombat=()=>{
    downed.clear();
    lastShots=[];
    drawing++;
    arcs.clear(friends);
    for(const b of beasts.values()) scene.remove(b);
    beasts.clear();
    for(const o of flashes) o.visible=false;
    for(const p of bit) p.t=0;
  };
  function finishBeasts(dt) {
    for(const [id,b] of beasts) {
      if(b.visible) continue;
      const u=b.userData, fall=u.fall, elk=fall?.kind==='hirvi';
      if(elk && !fall.turned && fall.age-(fall.flight?.24:0)>=ELK.moss) {
        fall.turned=true;
        burst(fall.x,.7,fall.z,16,'#6f8a55',4);
        burst(fall.x,.7,fall.z,18,'#f4f9ff',4);
      }
      if(!fall || !fallPose(b,dt,ease,winter,hot,solid,beasts,[viewGame.heroes[0],...viewGame.others||[]].filter(o=>o.hp>0))) {
        scene.remove(b); beasts.delete(id);
      }
    }
    spirit.overgrow([...beasts.values()].map(b=>b.userData.fall).find(f=>f?.kind==='hirvi'));
    spirit.crumble([...beasts.values()].map(b=>b.userData.fall).filter(f=>f && spirit.breaks(f.kind)));
    for(const o of flashes) if(o.visible) {
      const c=o.userData;
      o.quaternion.copy(cam.quaternion);
      o.rotateZ(.48+c.age*1.7);
      const r=c.force*(1-ease(c.age/.17));
      o.scale.setScalar(r);
      c.age+=dt;
      if(!r) o.visible=false;
    }
  }
  // Seconds a fallen enemy can still be seen. Its last numbers go with it.
  G3D.fallLeft=life=>{
    const fall=beasts.get(life)?.userData.fall;
    return fall?fallTime(fall)+(fall.flight?.24:0)-fall.age:0;
  };
  G3D.elkFall=life=>{
    // Without a life, any elk still going down. The body is there until the snow has it.
    const b=life==null?[...beasts.values()].find(b=>b.userData.fall?.kind==='hirvi'):beasts.get(life);
    return b?.userData.fall?.kind==='hirvi'?{x:b.position.x,z:b.position.z}:null;
  };
  // How many steps the hero has run. Nothing while walking.
  G3D.running=()=>hero.motion?.gait>.9?hero.motion.landed:undefined;
  G3D.motion=()=>({
    sparks:flashes.filter(o=>o.visible).map(o=>[...o.position.toArray(),o.scale.x]),
    lit:[...beasts].filter(([,b])=>b.userData.body.material===hot).map(([id])=>id),
    waves:rings.filter(o=>o.visible).map(o=>[o.scale.x,o.material.opacity]),
    blade:sword.visible?[.21,1.14].map(y=>{sword.updateWorldMatrix(true,false);return sword.localToWorld(new T.Vector3(0,y,0)).toArray()}):null,
    bodies:[...beasts].map(([id,b])=>[id,b.position.x,b.position.z,b.visible]),
    arrowsAt:arrows.filter(o=>o.visible).map(o=>[o.position.x,o.position.z]),
    scale:aim.scale,lean:FightFrame.lean,ranks:ranks.info(),
    winter:winter.info(hero),walks:winter.trodden,hips:hero.userData.joints.body.position.y,
    animals:[...beasts.values()].map(({position,userData:u})=>({
      knee:u.legs[0]?.userData.knee?.rotation.x,nose:u.nose,land:u.land,
      hind:u.legs[2]?.userData.rest && u.legs.slice(2).map(l=>[
        l.position.distanceTo(l.userData.rest.clone().applyMatrix4(u.body.matrix)),
        new T.Vector3(0,-1.6,0).applyMatrix4(l.matrix).distanceTo(
          new T.Vector3(l.userData.rest.x,0,-1))]),
      hooves:u.legs.map(l=>(l.userData.knee||l).localToWorld(new T.Vector3(0,l.userData.knee?-.8:-1.6,0)).y),
      x:position.x,rise:u.body.position.y,tip:[u.body.position.x,u.body.rotation.z],head:u.neck?.rotation.x,
      front:u.legs[0]?.rotation.x,rear:u.legs[2]?.rotation.x})),
    charge:charging.visible?charging.scale.z:0,
    friends:friends.map(o=>o.rotation.y),
    foes:[...beasts.values()].map(o=>[o.facing?.yaw,o.userData.body.rotation.x,o.userData.body.position.z]),
    ribbon:trail.visible?trail.geometry.drawRange.count:0,
    groupedCasters:villagers.filter(f=>f.visible && f.compact).flatMap(f=>
      Object.values(f.userData.joints).flatMap(j=>j.children.filter(m=>m.material===solid).map(m=>m.castShadow))),
    darts:shards.filter(o=>o.visible).map(o=>[o.position.x,o.position.z,o.rotation.y]),
    leaps:leaps.filter(o=>o.visible).length,
    shadowCount,heading:hero.rotation.y,x:hero.position.x,run:hero.motion?.speed,gait:hero.motion?.gait,steps:hero.motion?.landed,
    soles:['kneeL','kneeR'].map(k=>hero.userData.joints?.[k].localToWorld(new T.Vector3(0,-.42,0)).toArray()),arrow:arrows[0].position.x,
    chimneys:smoke.count/6,plume:smoke.instanceMatrix.array[13],
    contacts:[...beasts].filter(([,b])=>b.userData.contact).map(([id])=>id),
    falling:[...beasts].filter(([,b])=>b.userData.fall).map(([id])=>id),
    dying:[...beasts.values()].map(b=>b.userData.fall).filter(f=>f?.kind==='hirvi').map(f=>elkStages(f.age-(f.flight?.24:0),ease)),
    flash:flashes.some(o=>o.visible),broken:spirit.info(),rings:rings.filter(o=>o.visible).map(o=>[o.position.x,o.position.z,o.material.color.getHexString()]),
    frost:[...beasts.values()].filter(b=>b.userData.frost && !b.userData.fall).map(({userData:{frost:s}})=>[s.arms[0].rotation.x,s.ice.visible,s.skirt.rotation.y]),
    points:arcs.sweep().length,arm:hero.userData.joints.armR.rotation.toArray().slice(0,3),
    lake:Object.keys(school||{}).filter(key=>school[key].visible),
    body:hero.userData.joints.body.rotation.toArray().slice(0,3),builds,blocks:chunks.size,animal:wildlife.running,
    homes:[...chunks.values()].flatMap(c=>c.place.userData.wild?.userData.piece.animal||[]),geometries:rd.info.memory.geometries});
  const rings = pool(4, () => flat(new T.RingGeometry(0.82, 1, 36).rotateX(-Math.PI / 2), '#ffffff', 0.7));
  let nextBit = 0, shake = 0;
  function burst(x, y, z, n, color, v) { for (let i = 0; i < n; i++) { const k = nextBit++ % N, a = Math.random() * TAU, s = v * (0.4 + Math.random()); bit[k] = { color:new T.Color(color), x, y, z, vx: Math.cos(a) * s, vy: 1.5 + Math.random() * v, vz: Math.sin(a) * s, t: 0.6, r: 0.07 + Math.random() * 0.09 }; } }
  // 'whole' stands at its full size from the start: the area the blow really covered.
  function ring(x, z, r, color, own, whole) { const o = rings.find(q => !q.visible) || rings[0]; o.visible = true; o.position.set(x, 0.09, z); o.userData = { t: 0.4, r, own, whole }; o.material.color.set(color); }
  G3D.fx = ([k, x, z, a, extra, impact]) => {
    // A second amount from the same blow, or a touch already seen, starts nothing anew.
    if (k === 'hit') { if(!Touch.told(impact)) contact(x,z,a,extra,impact); }
    else if (k === 'ouch') { burst(x, 1.1, z, 8, '#ff5a5a', 3); shake = 0.25; }
    else if(k==='flight') {
      const b=beasts.get(extra);
      if(b && !b.userData.fall) b.userData.flight={x,z,end:a,age:0};
    }
    else if (k === 'fell') {
      let b=beasts.get(extra);
      // Pieces need a body somebody saw. The others may still lie down unseen.
      if(!b && spirit.breaks(a)) return;
      if(!b && extra && BODY[a] && KIND[a]) {
        b=beast({kind:a,life:extra,x,z});
        b.position.set(x,0,z);
      }
      if(b?.userData.fall || a==='hirvi' && downed.has(extra)) return;
      if(a==='hirvi' && extra!=null) downed.add(extra);
      if(b) {
        b.userData.contact=null;
        b.userData.fall={wolf:!!b.userData.neck,flight:impact,kind:a,age:0,x:impact?x:b.position.x,z:impact?z:b.position.z,a:b.facing?.yaw??b.rotation.y,scale:b.scale.x};
      }
      if(!spirit.breaks(a) && a!=='hirvi') burst(x,.5,z,10,'#7795bb',3);
    }
    else if (k === 'slam') { ring(x, z, a, '#ffffff', false, true); burst(x, 0.2, z, 10, '#e6eefb', 5); burst(x,.2,z,6,'#6e4d36',5); shake = 0.3; }
    else if(k==='throw') spirit.threw(beasts,x,z);
    else if(k==='splinter') { burst(x,.95,z,4,'#ffffff',2); burst(x,.95,z,3,'#5b2bb0',2); }
    else if (k === 'blast') { ring(x, z, 1.9, '#ff9a3c'); burst(x, 0.8, z, 16, '#ff9a3c', 5); }
    else if(k==='antler') { ring(x,z,2.4,'#d5ecff'); burst(x,1,z,18,'#e8dcc8',5); }
    else if (k === 'crash') { if(a?.x!=null) winter.strike(a,extra,x,z); burst(x, 1.5, z, 30, '#eef6ff', 7); shake = 0.45; }
    else if (k === 'burn') {
      // The rest comes from the thicket itself, stem by stem.
      burst(x,1,z,12,'#ffb13b',3);
    }
    else if (k === 'level') { ring(x, z, 1.5, '#ffe14a', true); burst(x, 1, z, 24, '#ffe14a', 4); }
    else if (k === 'heal') burst(x, 1, z, 8, '#7dff9a', 2);
    else if (k === 'dodge') burst(x, 0.1, z, 6, '#f4f8ff', 2);
  };

  // ---- The frame ----
  const eye = new T.Vector3(), V = new T.Vector3(), M = new T.Matrix4(), QI = new T.Quaternion(), S = new T.Vector3(), aim = { x: 0, z: 0, area: null };
  let vw = 1, vh = 1;
  G3D.resize = () => { vw = el.clientWidth || innerWidth; vh = el.clientHeight || innerHeight; rd.setPixelRatio(pr); rd.setSize(vw, vh, false); cam.aspect = vw / vh; cam.updateProjectionMatrix(); };
  G3D.elkBounds=f=>{
    const b=beasts.get(f.life);
    if(!b?.visible || !b.userData.neck || b.userData.fall) return;
    let l=Infinity,r=-Infinity,t=Infinity,d=-Infinity;
    // Sample the torso and head separately. A box around the whole rack
    // would include empty sky, particularly with the camera looking down.
    const {body,neck}=b.userData;
    for(const [mesh,x,y,z] of [[body,0,2,-1.4],[body,0,2.4,.9],[body,-.75,2,0],[body,.75,2,0],
        [neck,0,.82,1.49],[neck,-.25,1,.9],[neck,.25,1,.9]]) {
      V.set(x,y,z).applyMatrix4(mesh.matrixWorld);
      const point=G3D.project(V.x,V.y,V.z);
      if(!point) return;
      l=Math.min(l,point[0]); r=Math.max(r,point[0]);
      t=Math.min(t,point[1]); d=Math.max(d,point[1]);
    }
    return {x:(l+r)/2,y:(t+d)/2,w:(r-l)/2,h:(d-t)/2};
  };
  G3D.project = (x, y, z) => { V.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); if (V.z > -0.5) return null; V.applyMatrix4(cam.projectionMatrix); return [(V.x + 1) / 2 * vw, (1 - V.y) / 2 * vh]; };
  // The four pictures, from the costliest to the lightest: the library's step, the sharpness at
  // most and real shadows. picture.js picks one before play, and all of it changes here at once.
  const LOOKS=[[0,2,true],[1,1.5,true],[3,1,false],[3,.75,false]];
  G3D.look=n=>{
    const [step,sharp,casts]=LOOKS[n], thin=pr<=.75;
    gfx?.tier(step);
    rd.shadowMap.enabled=sun.castShadow=casts;
    pr=Math.min(devicePixelRatio||1,sharp);
    for(const [key,c] of chunks) {
      // The last wood is planted thinner for the lightest picture.
      if(thin!==(pr<=.75) && c.block && Land.chapter(Land.region(c.block.x0,c.block.z0))===13) { dispose(c.place); chunks.delete(key); continue; }
      if(casts) for(const o of c.place.children) if(o.userData.band) o.visible=true; // winter.clip hid these
    }
    for(const c of [...chunks.values(),...readyAtFire.values()]) c.place.traverse(o=>{ if(o.userData.soft) ground(o); });
    G3D.resize();
  };
  let lastT = 0;
  G3D.info = () => ({ pr, shadows: rd.shadowMap.enabled, calls: rd.info.render.calls, tris: rd.info.render.triangles, tier: gfx && gfx.tier() });
  // Keep the fight framing through short gaps, independently of dialogue zoom.
  // One slow move out as a fight begins, one back when it has been quiet for a while.
  const OUT=.6, QUIET=8, BACK=1.5;
  let clearFor=0, widening=0, fromScale=1;
  function fightScale(close,trigger,reset,known,dt) {
    const near=1/1.4;
    if(!close || reset) {
      clearFor=close && !trigger && known?QUIET+BACK:0;
      widening=0;
      return clearFor?near:1;
    }
    if(!widening && (trigger?aim.scale<1:!known && aim.scale>near)) { fromScale=aim.scale; widening=OUT; }
    if(!known && !trigger && !widening) return near;
    clearFor=trigger || !known?0:Math.min(QUIET+BACK,clearFor+dt);
    if(widening>0) {
      widening=Math.max(0,widening-dt);
      if(widening>0) return Math.max(trigger?needed():0,1-(1-fromScale)*(widening/OUT)**2);
    }
    if(!known && !trigger) return aim.scale;
    const t=clamp((clearFor-QUIET)/BACK,0,1);
    return 1-(1-near)*t*t*(3-2*t);
  }
  // How wide the view must be at once for an attack under way to be inside it.
  function needed() {
    let scale=aim.scale;
    const h=viewGame.heroes[0],top=FightFrame.top(),low=FightFrame.bottom(),x0=vw/2,y0=vh/2;
    for(const [x,y,z,calm] of FightFrame.watched(viewGame,h)) {
      // One that only runs closer may still be a moment outside, from further than a leap.
      const p=(!calm || Math.hypot(x-h.x,z-h.z)<9) && G3D.project(x,y,z);
      if(p) scale=Math.max(scale,aim.scale*1.04*Math.max(Math.abs(p[0]-x0)/(x0-14),(p[1]-y0)/(low-y0-14),(y0-p[1])/(y0-top-14)));
    }
    return Math.min(1,scale);
  }
  G3D.draw = (g, dt, now, h=g.heroes[0], shots=g.shots) => {
    const interrupted=now-lastT>800 && dt<.8;
    if (here !== g.area || now-lastT>800) G3D.resetCombat();
    drawing++;
    elapsed=dt;
    const resetForest=viewGame!==g || viewGeneration!==g.generation;
    if(resetForest) {
      // WorldLink already cleared old effects before delivering the new
      // snapshot. Invalidate poses without discarding its hits and falls.
      viewGame=g; viewGeneration=g.generation;
      drawing++;
      arcs.cut();
    }
    lastT=now;
    const t = now / 1000;
    scenery(g,h);
    if (!hero) G3D.dress(null);
    // Let the view widen on approach, before a long throw or charge starts.
    const close=g.chapter===1 && g.area==='maa';
    let ranged=close && g.shots.some(s=>!s.mine);
    let leadX=0,leadZ=0;
    if(close) for(const f of g.foes) {
      if(f.kind==='susi' && f.awake && f.hp>0 && Math.hypot(f.x-h.x,f.z-h.z)<12) {
        ranged=true;
        // Hold both ends of the first warning above the thumb controls.
        if(Land.gateWolf(f) && ['wind','act','stun'].includes(f.st)) {
          const ahead=f.st==='wind'?5:f.st==='act'?5*f.t:0;
          leadX=clamp((f.x+ahead*f.dx-h.x)*.46,-2.5,2.5);
          leadZ=clamp((f.z+ahead*f.dz-h.z)*.46,-2.5,3);
        }
      }
      const boss=KIND[f.kind].boss;
      if(f.hp<=0 || (!boss && f.kind!=='halla')) continue;
      const distance=Math.hypot(f.x-h.x,f.z-h.z);
      if(distance>=(boss?20:14)) continue;
      ranged=true;
    }
    const known=!interrupted && !document.hidden && $('network').hidden && !g.down && typeof h.path.danger==='boolean';
    aim.scale=fightScale(close,ranged,resetForest || aim.area!==g.area || !aim.scale,known,dt);
    const half = Math.tan(cam.fov * Math.PI / 360), usual = Math.max(20, Math.min(30, 12.5 / (2 * half * cam.aspect))), dist = aim.scale * FightFrame.wide * usual;
    // The wider view sees through the same mist.
    scene.fog.near=34+usual*(FightFrame.wide-1); scene.fog.far=scene.fog.near+28;
    const map = AREAS[g.area].map, wide = dist * half * cam.aspect, wx = (map[0]?.length||0) * CELL, m = CELL;
    // 16% of the projected half-height, accounting for the tilted ground plane.
    const follow=.16*half*dist/(.86-.51*.16*half);
    // A zoom change already eases. Don't damp its framing correction twice.
    if(g.area==='maa' && !(close && !g.q) && aim.follow!=null)
      aim.z+=follow-aim.follow;
    aim.follow=g.area==='maa' && !(close && !g.q)?follow:null;
    const tx = g.area==='maa'?h.x+leadX+(close && !g.q?1:0):wide * 2 > wx - m * 2 ? wx / 2 : clamp(h.x, wide + m * 0.5, wx - wide - m * 0.5), tz = g.area==='maa'?h.z+leadZ+(close && !g.q?1.4:follow):clamp(h.z + follow, 4, map.length * CELL - 4);
    const k = aim.area === g.area && aim.generation===g.generation ? 1 - Math.exp(-7 * dt) : 1; aim.area = g.area; aim.generation=g.generation; aim.x += (tx - aim.x) * k; aim.z += (tz - aim.z) * k;
    shake = Math.max(0, shake - dt); const sh = shake * 0.5;
    const stage=Stage.frame(g,h,dt,people,cam.fov);
    const centerX=aim.x, centerZ=aim.z, distance=dist;
    // Start from the usual view, then lean towards an awake elk nearby.
    eye.set(centerX,distance*.86,centerZ+distance*.51);
    cam.position.copy(eye); cam.lookAt(centerX,0,centerZ); cam.updateMatrixWorld();
    FightFrame.rank(g,h);
    const elk=close && !stage && !g.down && g.foes.find(f=>f.kind==='hirvi' && f.awake && f.hp>0 &&
      f.st!=='home' && Land.permits(g,f) && Math.hypot(f.x-h.x,f.z-h.z)<(f.st==='stun' || f.st==='act'?26:20));
    const seen=elk || !stage && FightFrame.prey(g,h);
    const {x:leanX,z:leanZ}=FightFrame.follow(cam,g,h,seen,!seen && !stage && G3D.elkFall() || interrupted || !$('network').hidden,
      resetForest || k===1,dt);
    const viewX=centerX+leanX,viewZ=centerZ+leanZ;
    eye.set(viewX+(Math.random()-.5)*sh,distance*.86,viewZ+distance*.51+(Math.random()-.5)*sh);
    look.set(viewX,0,viewZ);
    if(stage) { eye.lerp(P.fromArray(stage.eye),stage.part); look.lerp(P.fromArray(stage.look),stage.part); }
    cam.position.copy(eye); cam.lookAt(look); cam.updateMatrixWorld();
    sun.target.position.set(Math.round(aim.x+leanX), 0, Math.round(aim.z+leanZ)); sun.position.set(sun.target.position.x - 12, 24, sun.target.position.z + 9);

    if(!rd.shadowMap.enabled) winter.clip(cam,chunks);
    winter.impact(g,chunks,resetForest);
    drawFriends(stage?.empty || stage?.alone?[]:g.others,t,dt,pr<=.75);
    const placed=stage?.hx===undefined?h:{...h,x:stage.x,z:stage.z};
    hero.position.set(placed.x, wild.deck(placed.x,placed.z), placed.z); fightPose(hero,h.swing>0 && metSwing===h.swingId && h.attack?.kind<2?{...h,a:metAt}:h,face);
    hero.blade=sword; dressGear(hero,h.path,g.sword && mode!=='talk'); // Empty hands in a talk.
    pose(hero,t,placed!==h && stage.k<1?1:h.move,placed,dt);
    waitingBlade.visible=IlpoScene.discovery(g) && IlpoScene.door;
    if(stage) act(hero,stage,-stage.side,true,t);
    raise(IlpoScene.lift,dt);
    bladeTrail(h,t);
    ranks.draw(h,shots);

    for(const {actor,mark} of helpers) actor.visible=mark.visible=false;
    const region=Land.here(g);
    const inForest=region==='13:lehto' || region==='korpi';
    if(Chapters.loaded.has(Land.chapter(region))) Saga.local(g).forEach((e,i)=>{
      if(!e.giver || !helpers[i]) return;
      const {actor,mark}=helpers[i],j=Saga.job(e,h.path,h.lvl);
      const [u,v]=g.area==='maa'?Land.origins[region]:[0,0];
      if(e.giver.area===region && j.n>1 && e.rescue!=='aatos') {
        actor.position.set((e.giver.x+u)*CELL,0,(e.giver.z+v)*CELL);
        actor.visible=!inForest || actor.position.distanceTo(eye)<64;
        if(actor.visible) {
          actor.rotation.y=Math.atan2(h.x-actor.position.x,h.z-actor.position.z);
          pose(actor,t+i,0);
        }
      }
      const target=j.target;
      if(target?.area===region && j.q!==4 && !(j.hunt && j.doing)) {
        mark.visible=true;
        mark.rotation.y=t*2;
        mark.position.set((target.x+u)*CELL,(j.doing?.65:2.5)+.1*Math.sin(t*3),(target.z+v)*CELL);
      }
    });
    if(region==='9:piha' && g.chapter>=9) {
      const story=Chapters.get(9);
      const near=story.paths.map((p,i)=>({s:p.targets[0],i}));
      near.push({s:story.paths[4].targets[2],i:4});
      near.sort((a,b)=>
        Math.hypot(a.s.x+34-h.x/CELL,a.s.z-398-h.z/CELL)-Math.hypot(b.s.x+34-h.x/CELL,b.s.z-398-h.z/CELL));
      helpers.forEach(({actor,mark},j)=>{
        const {s,i}=near[j];
        actor.position.set((s.x+34)*CELL,0,(s.z-398)*CELL);
        actor.visible=actor.position.distanceTo(hero.position)<20;
        if(!actor.visible) return;
        const guard=s.action==='listen';
        actor.rotation.y=guard?0:Math.atan2(h.x-actor.position.x,h.z-actor.position.z);
        pose(actor,t+i,0);
        mark.visible=guard?s.active(g):!!g.q && !story.group.complete(g,i);
        mark.position.copy(actor.position); mark.position.y=2.6+.1*Math.sin(t*3);
        mark.rotation.y=t*2;
      });
    }
    moon(g,h,t,region);
    river(g,h,now,region);
    harvest(g,region,t);
    chimneys(g,t);
    birds(g,t);
    if(stage?.empty || stage?.alone) flock.visible=false;
    // The village and ferry are out of sight in both forests.
    if(inForest) for(const f of Object.values(folk)) f.visible=false;
    else {
      folk.tytti.visible=folk.lautta.visible=folk.salli.visible=false;
      for (const s of [...SPOTS,...Chapters.loaded.get(3)?.spots||[],...Chapters.loaded.get(4)?.spots||[]]) if (folk[s.id]) {
        const f = folk[s.id]; f.visible = (s.area === g.area || g.area==='maa') && spotThere(s, s.id==='lautta' && g.chapter<=4?g.q:villageStep(g));
        if (!f.visible) continue;
        if(pr<=.75 && !f.compact && f.userData.joints) {
          f.compact=true;
          f.outfit='villager:'+s.id;
          batchOutfit(f);
        }
        const [u,v]=g.area==='maa'?Land.origins[s.area]:[0,0];
        f.position.set((s.x+u)*CELL,0,(s.z+v)*CELL); const d = Math.hypot(h.x - f.position.x, h.z - f.position.z);
        f.rotation.y = d < 5 ? Math.atan2(h.x - f.position.x, h.z - f.position.z) : 0; pose(f, t + s.x, 0);
        if(stage?.actor!==f) greet(f,s.id,stage?.alone?3.1:t); // At 3.1 the arm is down: Lyyli says nothing there.
        f.userData.joints && (f.userData.joints.body.position.y = Math.sin(t * 2 + s.x) * 0.015);
      }
    }
    if(rested && rested!==stage?.actor) {
      const j=rested.userData.joints;
      for(const k of ['armL','armR','elbL','elbR','head']) j?.[k].rotation.set(0,0,0);
      rested=null;
    }
    if(stage?.actor?.visible) {
      const f=rested=stage.actor;
      f.position.x+=(stage.ox-f.position.x)*stage.part; f.position.z+=(stage.oz-f.position.z)*stage.part;
      act(f,stage,stage.side,false,t);
    }
    if(stage) for(const {mark} of helpers) mark.visible=false;
    // The closing text shows places first, and people only when it names them.
    if(stage?.empty || stage?.alone) {
      hero.visible=false;
      for(const f of people) if(!(stage.alone && f===folk.lyyli)) f.visible=false;
    } else hero.visible=true;
    for(const b of beasts.values()) b.visible=false;
    lastShots=shots;
    if(hero.visible) for (const f of g.foes) drawBeast(f, t, dt);
    finishBeasts(dt);
    const lights=g.lights||[];
    while(halos.length<lights.length) halos.push(...pool(1,()=>flat(lightEdge,'#9bffff',.95)));
    halos.forEach((o,i)=>{
      const l=lights[i];
      o.visible=!!l;
      if(l) o.position.set(l.x,.055,l.z);
    });
    [marks, discs, fills, lanes, leaps].forEach(p => p.forEach(o => { o.visible = false; }));
    for(const o of [...discs,...fills]) o.material.opacity=.35;
    for(const o of supplies) o.visible=false;
    threshold.visible=false;
    for(const o of gates) o.visible=false;
    const journey=Chapters.loaded.get(g.chapter);
    if(g.chapter!==4 && g.chapter!==13 && journey?.scene?.(g)) {
      const grain=g.chapter===5,points=journey.next(g);
      for(const [i,p] of points.entries()) {
        if(Math.hypot(h.x-p.x,h.z-p.z)>22) continue;
        if(g.chapter>=7) {
          const s=journey.scene(g),o=gates[i];
          o.geometry=g.chapter===7?shutter:s.pattern[s.points.indexOf(p)]==='~'?frost:anvil;
          o.visible=true;
          o.position.set(p.x,.08,p.z);
          o.rotation.y=g.chapter===7 && h.cut?1.15:0;
          if(h.cut && (s.lock==='knock' || g.chapter===8)) {
            threshold.visible=true;
            threshold.position.set(p.x-(g.chapter===8?h.cut*1.1:0),.14,p.z);
            threshold.scale.setScalar(g.chapter===8?.22:4/3);
          }
          continue;
        }
        const ice=journey.scene(g).ice;
        const o=supplies[grain?0:h.water || ice?2+i:1];
        o.visible=true;
        o.position.set(p.x,ice?-.48:.08,p.z);
        o.rotation.y=.18*Math.sin(t*3+i);
        o.scale.y=grain && h.cut?1.7:1;
      }
    }
    ends[0].visible=ends[1].visible=charging.visible=danger.visible=blade.visible=false;
    let di = 0, li = 0, wi = 0;
    for (const f of g.foes) {
      if(f.kind==='hirvi' && (f.st==='wind' || f.st==='act') && f.move==='charge' && f.t>0) {
        const length=elkPath(g,f).length;
        charging.scale.set(4,1,length);
        for(const [i,o] of [charging,...ends].entries()) {
          const d=i===2?length:0;
          o.visible=true;
          o.position.set(f.x+d*f.dx,.18,f.z+d*f.dz);
          o.rotation.y=Math.atan2(f.dx,f.dz);
          o.material.opacity=FightFrame.strength(f,f.st==='act'?.32:.27+.22*(1-f.t/f.t0));
        }
        continue;
      }
      if(f.kind==='susi' && f.hp>0 && (f.st==='wind' || f.st==='act')) {
        if(wi===leaps.length) leaps.push(...pool(1,leapMark));
        const o=leaps[wi++], end=f.end||leapEnd(g,f), wind=f.st==='wind'?clamp(1-f.t/f.t0,0,1):1;
        o.visible=true;
        o.position.set(f.x,.08,f.z);
        o.rotation.y=Math.atan2(f.dx,f.dz);
        // From the body as it is drawn to where the leap ends in the world.
        const length=Math.max(0,(end.x-f.x)*f.dx+(end.z-f.z)*f.dz);
        // It stops at the first body it meets, so the ground behind that one is marked more lightly.
        const bite=Math.min(length,...[h,...g.others||[]].filter(o=>o.hp>0).map(o=>contactAt(o.x-f.x,o.z-f.z,f.dx,f.dz,1.1)));
        o.userData.set(length,FightFrame.strength(f,.18+.3*wind),bite);
        continue;
      }
      if (f.st !== 'wind') continue;
      if(f.kind==='tonttu') {
        for(const [i,o] of [danger,blade].entries()) {
          o.visible=true;
          o.position.set(f.x,.38,f.z);
          o.rotation.y=f.angle+i*Math.PI;
          o.scale.set(1.3,1,10);
        }
        continue;
      }
      if(f.casts) {
        if(f.casts[0]?.side) {
          const {x,side}=f.casts[0];
          if(Land.here(g)!=='8:sali') continue;
          const [,top,width,height]=Chapters.atlas.get(8).land.sali;
          const span=width*CELL/2;
          for(const o of [danger,blade]) {
            o.visible=true;
            o.rotation.y=side*Math.PI/2;
            o.position.set(x,o===blade?.14:.08,(top+height/2)*CELL);
            o.scale.set(height*CELL,1,span);
          }
          blade.position.x+=side*8*f.t/f.t0;
          blade.scale.z=.22;
          continue;
        }
        const radius=KIND[f.kind].radius;
        for(const {x,z} of f.casts) {
          if(di===discs.length) {
            discs.push(...pool(1,()=>flat(disc,'#ff4b3e',.35)));
            fills.push(...pool(1,()=>flat(disc,'#ff4b3e',.35)));
          }
          const outer=discs[di],inner=fills[di++];
          outer.visible=inner.visible=true;
          outer.position.set(x,.08,z);
          outer.scale.setScalar(radius);
          inner.position.set(x,.09,z);
          inner.scale.setScalar(radius*(1-f.t/f.t0));
        }
        continue;
      }
      if(f.kind==='velka' && f.move==='wake') {
        wake.visible=true;
        wake.position.set(f.x,.14,f.z);
        wake.rotation.y=Math.atan2(f.dx,f.dz);
        wake.scale.set(3.2,1,13.3);
        continue;
      }
      if(f.kind==='louhi' && f.landing) {
        const {x,z}=f.landing;
        const mark=marks[0];
        mark.visible=true;
        mark.position.set(x,.12,z);
        mark.rotation.y=.6;
        if(di<discs.length) {
          const shadow=discs[di],inner=fills[di++];
          shadow.visible=inner.visible=true;
          shadow.position.set(x,.08,z);
          shadow.scale.setScalar(SLAM);
          inner.position.set(x,.09,z);
          inner.scale.setScalar(SLAM*(1-f.t/f.t0));
        }
        continue;
      }
      if(f.kind==='nielu') continue;
      if(f.kind==='kehraaja' || f.kind==='louhi' || f.kind==='salpa') {
        const rays=f.kind==='salpa'?[-.32,0,.32].map(a=>({dx:Math.sin(f.a+a),dz:Math.cos(f.a+a)})):f.fan||[f];
        for(const ray of rays) {
          if(li>=lanes.length) lanes.push(...pool(1,()=>flat(lane,'#ff4b3e',.4)));
          const o=lanes[li++];
          o.visible=true;
          o.position.set(f.x,.1,f.z);
          o.rotation.y=Math.atan2(ray.dx,ray.dz);
          o.scale.set(1.4,1,13);
          o.material.opacity=.58;
        }
        continue;
      }
      const w = clamp(1 - f.t / f.t0, 0, 1), r = f.kind==='velka'?14:(KIND[f.kind].ai||f.kind) === 'kanto' ? SLAM : f.move === 'stomp' && KIND[f.kind].boss ? STOMP : 0;
      if (r && di < 4) { discs[di].visible = fills[di].visible = true; discs[di].position.set(f.x, 0.08, f.z); fills[di].position.set(f.x, 0.09, f.z); discs[di].scale.setScalar(r); discs[di].material.opacity=fills[di].material.opacity=FightFrame.strength(f,.35); fills[di++].scale.setScalar(Math.max(0.01, r * w)); }
      else if ((KIND[f.kind].ai||f.kind) !== 'halla' && li < 4) { const o = lanes[li++], big = KIND[f.kind].boss; o.visible = true;
        o.position.set(f.x, 0.08, f.z); o.rotation.y = Math.atan2(f.dx, f.dz); o.scale.set(big ? 2.8 : 1.1, 1, big ? 26 : 3.8); o.material.opacity = FightFrame.strength(f,0.18 + 0.3 * w); }
    }
    let ai=0,ri=0;
    for(const pool of [arrows,runes]) for(const o of pool) o.visible=false;
    shards.forEach(o => { o.visible = false; }); flames.forEach(o => { o.visible = false; });
    let si = 0, fi = 0, light = null;
    // More spikes than pictures: the nearest ones are the danger.
    const threats=shots.filter(s=>!s.mine && !s.type);
    if(threats.length>shards.length) shots=[...threats.sort((a,b)=>Math.hypot(a.x-h.x,a.z-h.z)-Math.hypot(b.x-h.x,b.z-h.z)),...shots.filter(s=>s.mine || s.type)];
    G3D.ends.drew(threats);
    for (const s of shots) { const o = s.type===2?arrows[ai++]:s.type===3?runes[ri++]:s.mine ? flames[fi++] : shards[si++]; if (!o) continue; o.visible = true; o.position.set(s.x, 0.95, s.z); o.rotation.y = Math.atan2(s.dx, s.dz); if(s.type===3) o.scale.setScalar(.23); else if (!s.type && s.mine) { o.scale.setScalar(0.32 + Math.sin(t * 40) * 0.05); light = s; } }
    berries.forEach((o, i) => { const d = g.drops[i]; o.visible = !!d && (d.t > 4 || Math.floor(t * 8) % 2 === 0); if (d) o.position.set(d.x, Math.abs(Math.sin(t * 3)) * 0.15, d.z); });
    const warmth=1-.91*IlpoScene.dusk;
    for(const {runeStone:o} of chunks.values()) if(o) {
      // The learned word flares up in the stone and stays there, breathing slowly.
      const u=o.userData,to=u.lit?1:0;
      u.glow=to && Math.min(1,(u.glow??1)+dt/.9);
      o.material.color.set(DULL).lerp(GLOW,u.glow).multiplyScalar(1+u.glow*(.12*Math.sin(t*2.2)+.9*Math.sin(Math.PI*u.glow)));
    }
    if(fires.length) wild.burn(t);
    for(const o of fires) o.scale.setScalar(warmth);
    // One lamp, for the fire nearest to the hero.
    let best = 18, at = null; for (const o of fires) { const d = Math.hypot(o.position.x - h.x, o.position.z - h.z); if (d < best) { best = d; at = o.position; } }
    lamp.distance=light?13:8; lamp.color.set(light?'#ff9a3c':'#ff8630');
    if (light) { lamp.position.set(light.x, 1.4, light.z); lamp.intensity = 9; } else if (at) { lamp.position.set(at.x, 1.9, at.z); lamp.intensity = 5 + .4*Math.sin(t*11) + .3*Math.sin(t*17.3); } else lamp.intensity = 0;
    // Daylight on snow leaves little for a fire to add; more would bleach its logs and stones.
    if(!light) { const {r,g:green,b}=scene.background; lamp.intensity*=1-.75*Math.min(1,.8*(r+green+b)); }
    lamp.intensity*=warmth;
    for (const o of rings) if (o.visible) { o.userData.t -= dt; if (o.userData.t <= 0) o.visible = false; else { if(o.userData.own) o.position.set(hero.position.x,.09,hero.position.z); const w = 1 - o.userData.t / 0.4; o.scale.setScalar(o.userData.r * (o.userData.whole ? 1 : 0.3 + 0.7 * w)); o.material.opacity = 0.7 * (1 - w); } }
    bits.count=0;
    bit.forEach((b,i)=>{
      if(b.t<=0) return;
      b.t-=dt;
      b.vy-=12*dt;
      b.x+=b.vx*dt;
      b.y=Math.max(.05,b.y+b.vy*dt);
      b.z+=b.vz*dt;
      const r=b.r*clamp(b.t*4,0,1);
      bits.setMatrixAt(bits.count,M.makeScale(r,r,r).setPosition(b.x,b.y,b.z));
      bits.setColorAt(bits.count++,b.color);
    });
    bits.visible=bits.count>0;
    if(bits.visible) bits.instanceMatrix.needsUpdate=bits.instanceColor.needsUpdate=true;
    for (let i = 0; i < flakeAt.count; i++) flakeAt.setXYZ(i, viewX - 12 + 24 * wrap(seeds[i * 3] + t * 0.02 + .012*Math.sin(t*(.7+seeds[i*3])+i) - viewX / 24), 11 * wrap(seeds[i * 3 + 1] - t * 0.11), viewZ - 14 + 28 * wrap(seeds[i * 3 + 2] + t * 0.01 - viewZ / 28));
    flakeAt.needsUpdate = true;
    // The scene root stays at identity. Skip the hidden actor rigs and
    // effect pools, updating each visible subtree before it is drawn.
    scene.matrixWorldAutoUpdate=false;
    for(const child of scene.children) if(child.visible) child.updateMatrixWorld();
    shadowCount=shadows(!rd.shadowMap.enabled,hero,friends,villagers,helpers,beasts);
    winter.frame(g,cam,h,chunks,dt,hero,friends,beasts,[...discs,...lanes,...leaps,charging,...ends],resetForest);
    wildlife.frame(g,h,chunks,dt,mode==='play' && !stage,(x,y,z,pad)=>{
      const p=G3D.project(x,y,z); return !!p && p[0]>-pad && p[0]<W+pad && p[1]>-pad && p[1]<H+pad; });
    rd.render(scene, cam);
  };
  G3D.ready = true; G3D.resize();
}).catch(() => { G3D.failed = true; });
