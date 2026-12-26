'use strict';
// Local scenery and costume pieces. All distances are in the same metres as the map.
function WinterWood(T, scene, GEO, join, solid, box, cone, rod, peb, hash, ease, burst, DECOR, layer, woods) {
  const white='#eaf4ff', blue='#b6cee6';
  // What the wind has broken: a log by its stump, a whole thin trunk, a snapped one with its top
  // beside it, and an old stump with a mossy log leaning on it.
  const log=(x,y,z,r,l,a,tilt=0)=>[[rod,'#583b33',x,y,z,r,l,r,0,a,1.57+tilt],
    [rod,'#ce9965',x+(l/2+.01)*Math.cos(a),y+(l/2)*tilt,z-(l/2+.01)*Math.sin(a),r*.8,.03,r*.8,0,a,1.57+tilt],
    [peb,white,x-.1*l*Math.cos(a),y+r*.8,z+.1*l*Math.sin(a),l*.38,r*.5,r*.85,0,a,tilt]];
  const stub=(x,z,r,h)=>[[rod,'#553b31',x,h/2,z,r,h,r],[rod,'#d19762',x,h,z,r*.88,.05,r*.88],
    [peb,white,x-.1,h+.04,z-.07,r*.85,.13,r*.8],...[.4,2.4,4.5].map(a=>[cone,'#553b31',x+r*Math.cos(a),.1,z+r*Math.sin(a),.14,.6,.14,Math.sin(a)*1.2,0,-Math.cos(a)*1.2])];
  Object.assign(GEO,{
    windfall:join([...log(0,.28,.32,.32,2.24,0),...stub(-.52,-.46,.4,.92)]),
    windfall1:join([...log(0,.24,0,.19,2.5,.1,.05),...[[-.7,.9],[-.1,-.8],[.45,1]].map(([x,a])=>[rod,'#6b4634',x,.58,.05,.035,.76,.035,a,0,.3]),
      [peb,white,.75,.05,.2,.5,.13,.35]]),
    windfall2:join([[rod,'#583b33',-.5,.75,-.2,.27,1.5,.27],...[[-.1,.5],[.1,.34],[0,.62]].map(([x,h],i)=>[cone,i%2?'#ce9965':'#d9ab74',-.5+x,1.5+h/2,-.2+.08*(i-1),.12,h,.1]),
      [peb,white,-.62,1.5,-.3,.2,.1,.2],...log(.25,.2,.5,.22,1.8,-.35),[peb,white,-.5,.05,-.2,.6,.14,.5]]),
    windfall3:join([...stub(.35,0,.52,.78),...log(-.35,.42,.3,.2,1.7,.25,.32),[peb,'#5f7d4b',.72,.34,.32,.2,.18,.14]])
  });
  // Suppress only the ordinary colour pass. Shadow casters stay intact.
  const foliage=solid.clone();
  // A tree the elk has hit has dropped its snow: only needles are left where it lay.
  const bared=amount=>`vec3(.028,.195,.127),${amount}*step(.8,color.r)`;
  foliage.onBeforeCompile=shader=>{
    // Clip replaced instances before rasterisation so opaque trees keep
    // early depth rejection on mobile GPUs. The shadow shader is unchanged.
    shader.vertexShader=shader.vertexShader.replace(
      '#include <color_vertex>', `vColor = vec4(mix(color,${bared('(1.-instanceColor.b)')}) * instanceColor.g, 1.0);`).replace(
      '#include <project_vertex>', `#include <project_vertex>
      if (instanceColor.r < 1.0) gl_Position = vec4(2.,2.,2.,1.);`);
  };
  function canopy(mesh,part) {
    mesh.userData.crowns=part;
    mesh.material=foliage;
    // Red is how opaque a tree is, green its own shade, blue whether it still has its snow.
    mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(part.flatMap(p=>[1,p[5]??1,1])),3);
  }
  const matrix=new T.Matrix4(), scale=new T.Vector3();
  // Dappled light stays on the snow even on phones without shadow maps.
  // Bake one soft silhouette, then stamp it on the forest floor in world space.
  const canvas=document.createElement('canvas');
  canvas.width=128; canvas.height=256;
  const ink=canvas.getContext('2d');
  ink.fillStyle='#283957';
  ink.filter='blur(3px)';
  ink.beginPath();
  ink.moveTo(64,7);
  for(const side of [1,-1]) {
    for(let i=0;i<12;i++) {
      const row=side===1?i:11-i;
      const w=10+row*4.2, y=18+row*17;
      const points=[[.28,-13],[1,17],[.37,9]];
      for(const [x,z] of side===1?points:points.reverse())
        ink.lineTo(64+side*x*w,y+z);
    }
    if(side===1) { ink.lineTo(69,246); ink.lineTo(59,246); }
  }
  ink.closePath(); ink.fill();
  const shade=layer(new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,opacity:.15,depthWrite:false}),64),1);
  scene.add(shade);
  shade.frustumCulled=false;
  // The hero's own last steps, on this phone only: one drawn shape, and each print
  // fades to white, which multiplies away to nothing.
  const STEPS=24, STEP_LIFE=12, STEP_OUT=.8;
  const boots=layer(new T.InstancedMesh(new T.CircleGeometry(1,8).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({blending:T.MultiplyBlending,premultipliedAlpha:true,transparent:true,
      depthWrite:false,toneMapped:false,fog:false}),STEPS),1);
  boots.frustumCulled=boots.visible=false;
  scene.add(boots);
  const steps=[], tint=new T.Color(), pressed=new T.Color('#8492b8'), untouched=new T.Color('#ffffff');
  let foot, walked=0, side=1, trod;
  function footprints(g,h,dt,reset,gait) {
    const place=g.area+g.generation, dx=foot?h.x-foot.x:0, dz=foot?h.z-foot.z:0, d=Math.hypot(dx,dz);
    // A fall, another world or a jump to somewhere else leaves no steps behind, at once.
    if(reset || !foot || foot.place!==place || d>2 || h.hp<=0 || g.down || !$('network').hidden) {
      steps.length=walked=0;
    } else if(Satchel.danger(h) || h.path.danger) {
      // Nothing is added to a fight's picture. What lies there melts away in a moment, and
      // does not come back after the fight.
      for(const p of steps) p.out??=0;
      walked=0;
    // The stage of a talk walks the drawn hero while the real one stands still: no way to point a print then.
    } else if((walked+=d)>.3 && d>.001 && gait && Math.floor(gait.phase/Math.PI)!==trod) {
      // The foot that is on the ground right now, straight under the hips.
      side=Math.floor(gait.phase/Math.PI)%2?1:-1;
      const x=h.x+dz/d*side*.15, z=h.z-dx/d*side*.15, cx=Math.floor(x/CELL), cz=Math.floor(z/CELL), l=Land.tile(cx,cz);
      // An enemy's home square is snow like any other, and so is the square of an open thicket.
      const snow=('.,X'.includes(l) || LETTER[l]) && ['kyla','metsa','korpi'].includes(Land.region(cx,cz)) &&
        !ElkTrail.crust(x,z) && !woods.wet(x,z);
      if(snow && !(h.dodge>0)) steps.push({x,z,a:Math.atan2(dx,dz),age:0});
      if(steps.length>STEPS) steps.shift();
    }
    foot={x:h.x,z:h.z,place}; trod=gait && Math.floor(gait.phase/Math.PI);
    for(const p of steps) { p.age+=dt; if(p.out!==undefined) p.out+=dt/STEP_OUT; }
    while(steps[0]?.age>=STEP_LIFE || steps[0]?.out>=1) steps.shift();
    boots.visible=steps.length>0;
    if(!boots.visible) return;
    boots.count=steps.length;
    steps.forEach(({x,z,a,age,out=0},i)=>{
      matrix.makeRotationY(a).scale(scale.set(.1,1,.19)).setPosition(x,.022,z);
      boots.setMatrixAt(i,matrix);
      boots.setColorAt(i,tint.copy(pressed).lerp(untouched,1-(1-ease(age/STEP_LIFE))*(1-out)));
    });
    boots.instanceMatrix.needsUpdate=boots.instanceColor.needsUpdate=true;
  }
  let patch;
  function snowLight(g,h) {
    shade.visible=Land.here(g)==='metsa';
    if(!shade.visible) return;
    const key=Math.floor(h.x/7)+':'+Math.floor(h.z/7);
    if(patch===key) return;
    patch=key;
    shade.count=0;
    for(let i=Math.floor(h.x/7)-3;i<=Math.floor(h.x/7)+3;i++)
      for(let j=Math.floor(h.z/7)-3;j<=Math.floor(h.z/7)+3;j++) {
        const r=hash(i+8,j-5);
        if(r<.28) continue;
        const x=i*7+hash(j,i)*4,z=j*7+3*r;
        if(Land.region(Math.floor(x/CELL),Math.floor(z/CELL))!=='metsa') continue;
        // Never across a trodden path: a shadow darker than the path would hide it.
        const turn=-.92+.19*r, u=Math.sin(turn), v=Math.cos(turn);
        if([-1,-.5,0,.5,1].some(k=>[-1,0,1].some(s=>Land.tile(Math.floor((x+u*k*(3+r*2)+v*s*(1.4+r))/CELL),
          Math.floor((z+v*k*(3+r*2)-u*s*(1.4+r))/CELL))===','))) continue;
        matrix.makeRotationY(turn).scale(scale.set(3.2+r*2,1,6+r*4));
        matrix.setPosition(x,.012,z);
        shade.setMatrixAt(shade.count++,matrix);
      }
    shade.instanceMatrix.needsUpdate=true;
  }
  // Three normally culls a whole band by its bounding sphere. In portrait
  // a 30 m wide strip often passes that test even when every prop is outside.
  // Include shadow casters until real shadows turn off. The bands are static
  // in world coordinates.
  const view=new T.Frustum(), vp=new T.Matrix4();
  function clip(cam,chunks) {
    view.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse),
      cam.coordinateSystem,cam.reversedDepth);
    for(const {place} of chunks.values()) for(const o of place.children) {
      if(!o.userData.band) continue;
      if(o.userData.piece) { o.visible=o.userData.piece.boxes.some(b=>view.intersectsBox(b)); continue; }
      if(!o.boundingBox) o.computeBoundingBox();
      o.visible=view.intersectsBox(o.boundingBox);
    }
  }
  // Probe from the eye to the displayed subjects. Only a hit on a real
  // triangle between those two points can open the forest.
  const probe=new T.Mesh(GEO.spruce,solid), ray=new T.Raycaster(), hits=[];
  const point=new T.Vector3(), screen=new T.Vector3(), samples=[];
  const pairs=[], active=[];
  // The entire eye-to-subject fan bounds the possible blockers. Reject
  // trees outside it before testing any of the many charge-lane rays.
  const fan=new T.Box3();
  let faded=0, used=0;
  function sample(cam,x,y,z,transform) {
    point.set(x,y,z);
    if(transform) point.applyMatrix4(transform);
    screen.copy(point).project(cam);
    if(Math.abs(screen.x)>1 || Math.abs(screen.y)>1) return;
    fan.expandByPoint(point);
    const s=samples[used++]??={dir:new T.Vector3()};
    s.dir.copy(point).sub(cam.position);
    s.far=s.dir.length();
    s.dir.normalize();
  }
  function actor(cam,o,r,height) {
    if(!o.visible) return;
    const {x,y,z}=o.position;
    for(const level of [.04,.22,.5,.75,.9])
      for(const side of [0,-.7,.7])
        sample(cam,x+side*r,y+level*height,z);
  }
  function warning(cam,o) {
    if(!o.visible) return;
    const circle=o.geometry.type==='CircleGeometry';
    if(circle) {
      const {radius,thetaStart,thetaLength}=o.geometry.parameters;
      const steps=Math.ceil(radius*o.scale.x/.45);
      for(let j=1;j<=steps;j++) {
        const n=Math.ceil(thetaLength*j),r=radius*j/steps;
        for(let i=0;i<n;i++) {
          const a=thetaStart+thetaLength*(i+.5)/n;
          sample(cam,r*Math.cos(a),0,-r*Math.sin(a),o.matrixWorld);
        }
      }
    } else if(o.userData.sweep!==undefined) {
      const length=o.userData.sweep+1.6, rows=Math.ceil(length/.4);
      for(let j=0;j<=rows;j++) for(let i=-2;i<=2;i++) sample(cam,i*.42,0,j/rows*length-.8,o.matrixWorld);
    } else {
      const rows=Math.ceil(o.scale.z/.4);
      for(let j=0;j<=rows;j++) for(let i=-2;i<=2;i++)
        sample(cam,i*.24,0,j/(rows||1),o.matrixWorld);
    }
  }
  // 3 in front of an attack or an attacker, 2 in front of a friend or the rune stone being
  // read, 1 in front of the hero alone, 0 out of the way.
  function blocks(cam,o,i,first,second) {
    o.getMatrixAt(i,probe.matrixWorld);
    probe.matrixWorld.premultiply(o.matrixWorld);
    probe.geometry=o.geometry;
    if(!probe.geometry.boundingBox) probe.geometry.computeBoundingBox();
    bounds.copy(probe.geometry.boundingBox).applyMatrix4(probe.matrixWorld);
    if(!bounds.intersectsBox(fan)) return 0;
    for(let j=0;j<used;j++) {
      const s=samples[j];
      ray.set(cam.position,s.dir);
      ray.far=s.far;
      if(!ray.ray.intersectBox(bounds,point) || point.distanceTo(cam.position)>=s.far) continue;
      hits.length=0;
      probe.raycast(ray,hits);
      if(hits.length) return j<first?3:j<second?2:1;
    }
    return 0;
  }
  const bounds=new T.Box3();
  // Each pair writes just the front depth, then colours that surface once.
  // Render after the translucent warnings, in stable far-to-near order.
  const hole={value:new T.Vector4()};
  function replacement(i) {
    const depth=solid.clone(), colour=solid.clone();
    // Like foliage, bypass the optional graphics grade at tiers 0–2.
    depth.onBeforeCompile=()=>{};
    // Only a soft hole round the hero opens in a tree that hides nobody else. 'whole' is 1
    // when the tree hides a friend, an enemy or an attack: then all of it steps aside.
    const whole={value:1},bare={value:0};
    Object.assign(colour.userData,{whole,bare});
    colour.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{hole,whole,bare});
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec4 vSeen; uniform float bare;')
        .replace('#include <color_vertex>',`#include <color_vertex>\nvColor.rgb=mix(vColor.rgb,${bared('bare')});`)
        .replace('#include <project_vertex>','#include <project_vertex>\nvSeen=gl_Position;');
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec4 vSeen; uniform vec4 hole; uniform float whole;')
        .replace('#include <color_fragment>',`#include <color_fragment>
        float off=length((vSeen.xy/vSeen.w-hole.xy)*vec2(hole.w,1.));
        diffuseColor.a=mix(1.,opacity,max(whole,1.-smoothstep(.5*hole.z,hole.z,off)));`);
    };
    depth.colorWrite=false;
    colour.depthFunc=T.EqualDepth;
    colour.depthWrite=false;
    return [depth,colour].map((mat,j)=>{
      mat.transparent=true;
      const mesh=new T.Mesh(GEO.spruce,mat);
      mesh.matrixAutoUpdate=mesh.frustumCulled=false;
      mesh.receiveShadow=true;
      mesh.renderOrder=1000+2*i+j;
      scene.add(mesh);
      return mesh;
    });
  }
  function frame(g,cam,h,chunks,dt,hero,friends,beasts,paint,reset) {
    snowLight(g,h);
    footprints(g,h,dt,reset,hero.motion);
    used=faded=0;
    fan.makeEmpty().expandByPoint(cam.position);
    active.length=0;
    for(const pair of pairs) for(const mesh of pair) mesh.visible=false;
    for(const o of paint) warning(cam,o);
    let target;
    for(const f of g.foes) {
      if(f.hp<=0) continue;
      const b=beasts.get(f.life??[f.kind,f.x0,f.z0].join());
      const k=KIND[f.kind];
      if(b?.visible && Math.hypot(b.position.x-h.x,b.position.z-h.z)<(k.boss?20:14))
        actor(cam,b,k.r,k.boss?3.2:1.55);
      if(f.kind!=='hirvi') continue;
      if(f.st==='stun') target=f.lane?.tree;
      else if(f.move==='charge' && (f.st==='wind'||f.st==='act') && f.t>0)
        target=elkGuide(g,f) || elkPath(g,f).tree;
    }
    // A shot on its way, and where it flies next.
    for(const s of g.shots) if(!s.mine) for(const on of [0,.6,1.2]) sample(cam,s.x+s.dx*on,.8,s.z+s.dz*on);
    const first=used;
    for(const friend of friends) actor(cam,friend,.42,2.1);
    // Until the view is back from the stone, the trees before it stay open.
    if((mode==='talk'?talkTo:Stage.cast?.id)==='kivi') for(const {runeStone} of chunks.values())
      runeStone?.traverseVisible(o=>{
        for(const y of [-.45,0,.45]) for(const x of [-.45,0,.45])
          sample(cam,x,y,.5,o.matrixWorld);
      });
    const second=used;
    actor(cam,hero,.42,2.1);
    screen.copy(hero.position).setY(1).project(cam);
    hole.value.set(screen.x,screen.y,2.7/(Math.hypot(cam.position.x-hero.position.x,cam.position.y-1,cam.position.z-hero.position.z)*Math.tan(cam.fov*Math.PI/360)),cam.aspect);
    for(const {place} of chunks.values()) for(const o of place.children) {
      const part=o.userData.crowns;
      if(!part) continue;
      const data=o.instanceColor.array;
      // Trees that are open: how long each still stays open after nothing is behind it.
      const held=o.userData.held??=new Map(), whole=o.userData.whole??=new Float32Array(part.length);
      if(reset) held.clear();
      for(let i=0;i<part.length;i++) {
        const [x,z]=part[i];
        const marked=target && x===target.x && z===target.z;
        let opacity=reset?1:data[i*3], goal=1;
        const n=!marked && o.visible && Math.abs(x-h.x)<32 && Math.abs(z-h.z)<24?blocks(cam,o,i,first,second):0;
        if(n) {
          faded++;
          goal=n===3?.1:.25;
          held.set(i,{goal,left:.12,all:n>1?1:0});
        } else if(!marked && held.has(i)) {
          // Stays open a moment longer, so that a step does not make it blink.
          const old=held.get(i);
          goal=old.goal;
          if((old.left-=dt)<=0) held.delete(i);
        }
        const all=held.get(i)?.all??whole[i];
        whole[i]=reset || opacity>=1?all:whole[i]+clamp(all-whole[i],-dt/.25,dt/.12);
        // Eased both ways from what the picture shows now. A new place starts with its trees open.
        if(reset) opacity=goal;
        else opacity=opacity>goal?Math.max(goal,opacity-.9*dt/.12):Math.min(goal,opacity+.9*dt/.25);
        opacity=Math.fround(opacity);
        if(opacity<1 && o.visible) active.push({o,i,x,z,opacity,all:whole[i]});
        if(data[i*3]!==opacity) {
          data[i*3]=opacity;
          o.instanceColor.needsUpdate=true;
        }
      }
    }
    active.sort((a,b)=>a.z-b.z || a.x-b.x);
    active.forEach(({o,i,opacity,all},j)=>{
      for(const mesh of pairs[j]??=replacement(j)) {
        mesh.geometry=o.geometry;
        mesh.visible=true;
        mesh.material.opacity=opacity;
        const {whole:part,bare}=mesh.material.userData;
        if(part) { part.value=all; bare.value=1-o.instanceColor.array[i*3+2]; }
        mesh.material.color.setScalar(o.instanceColor.array[i*3+1]);
        o.getMatrixAt(i,mesh.matrix);
        mesh.matrix.premultiply(o.matrixWorld);
        mesh.updateMatrixWorld(true);
      }
    });
  }

  // What a charge leaves on its tree: torn bark on the side it came from, chips and the fallen snow.
  // Kept by fight and tree on this phone, so a block that loads again gets the same marks.
  // Hidden while there are none, and with a material of its own: sharing one with single shapes makes
  // three.js set the program up again in every picture, 2-3 pictures a second on the Huawei.
  const torn=new T.InstancedMesh(join([[box,'#ffd79a',0,.78,.43,.3,.72,.09,-.05],[box,'#7c3a1c',.03,.8,.48,.09,.5,.04,-.05,0,.1],
    ...[[-.2,1.05,-.5],[.21,.98,.5],[-.14,.48,-2.6],[.17,.5,2.6]].map(([x,y,a])=>[cone,'#f3b96b',x,y,.5,.07,.38,.05,.5,0,a]),
    ...[[-.75,.7],[-.4,1.15],[.35,1.05],[.8,.6],[.05,1.4]].map(([x,z],k)=>[box,k%2?'#a8502b':'#ffd79a',x,.07,z,.3,.05,.1,.2,k*1.3,.1]),
    [peb,white,-.62,.03,.35,.5,.17,.36],[peb,white,.6,.03,.3,.46,.15,.4]]),solid.clone(),12);
  torn.visible=false; torn.count=0; torn.frustumCulled=false; torn.receiveShadow=true; scene.add(torn);
  let shake=null, pending, shifted, scars=[];
  function strike(tree,life,x,z) {
    pending={tree,life};
    // Another fight begins with whole trees.
    if(scars[0]?.life!==life) heal();
    const a=Math.atan2(x-tree.x,z-tree.z);
    if(!scars.some(s=>s.tree.x===tree.x && s.tree.z===tree.z && Math.abs(s.a-a)<.05)) scars.push({tree,life,a});
    if(scars.length>12) scars.shift();
    scars.forEach((s,i)=>torn.setMatrixAt(i,matrix.makeRotationY(s.a).setPosition(s.tree.x,0,s.tree.z)));
    torn.count=scars.length; torn.visible=true; torn.instanceMatrix.needsUpdate=true;
  }
  // Snow is back on every tree that lost it.
  function heal() {
    for(const {mesh,i} of scars) snow(mesh,i,1);
    scars=[]; torn.count=0; torn.visible=false;
  }
  function snow(mesh,i,on) {
    if(!mesh?.instanceColor) return;
    mesh.instanceColor.setZ(i,on); mesh.instanceColor.needsUpdate=true;
  }
  function find(g,chunks,{x,z}) {
    const place=chunks.get(g.area==='maa'?Land.block(Math.floor(x/CELL),Math.floor(z/CELL)):g.area)?.place;
    for(const mesh of place?.children||[]) if(woods.targets.has(mesh.geometry)) for(let i=0;i<mesh.count;i++) {
      mesh.getMatrixAt(i,matrix);
      if(matrix.elements[12]===x && matrix.elements[14]===z) return {mesh,i,place};
    }
  }
  function impact(g,chunks,reset) {
    if(shifted) {
      const {mesh,i,original}=shifted;
      mesh.setMatrixAt(i,original);
      mesh.instanceMatrix.needsUpdate=true;
    }
    const hit=pending || shifted;
    shifted=pending=shake=null;
    if(reset) { heal(); return; }
    let bare=false;
    for(const s of scars) {
      const at=chunks.get(g.area==='maa'?Land.block(Math.floor(s.tree.x/CELL),Math.floor(s.tree.z/CELL)):g.area)?.place;
      if(s.place===at) { if(s.tree.x===hit?.tree.x && s.tree.z===hit.tree.z) bare=true; continue; }
      const found=find(g,chunks,s.tree);
      s.place=at;
      Object.assign(s,{mesh:found?.mesh,i:found?.i});
      snow(s.mesh,s.i,0);
    }
    if(!hit) return;
    const {tree,life}=hit,{x,z}=tree;
    const elk=g.foes.find(f=>f.kind==='hirvi' && f.life===life && f.st==='stun' &&
      f.lane?.tree?.x===x && f.lane.tree.z===z && f.t>1.92);
    const found=elk && find(g,chunks,tree);
    if(!found) return;
    const t=2.4-elk.t;
    // Snow comes down once; a bare tree gives only bark.
    if(!hit.original) bare?burst(x,1,z,14,'#c9743c',2.4):burst(x,2.4,z,30,white,2.1);
    shifted={tree,life,...found,original:matrix.clone()};
    matrix.elements[12]+=.16*Math.cos(43*t)*(1-t/.48);
    found.mesh.setMatrixAt(found.i,matrix);
    found.mesh.instanceMatrix.needsUpdate=true;
    shake=[x,z];
  }

  function glance(f,body,crash) {
    // At a glancing blow the shoulder, not the centre of the animal,
    // clips the tile. Turn into that contact before recoiling.
    if(!shake || !crash) { body.rotation.y=0; return; }
    const a=Math.atan2(shake[0]-f.x,shake[1]-f.z)-f.a;
    body.rotation.y=clamp(Math.atan2(Math.sin(a),Math.cos(a)),-.8,.8)*ease((2.4-f.t)/.1)*crash;
  }

  const wool='#ce281a';
  const scarf=join([[box,wool,0,0,-.08,.12,.046,.17],
    [box,wool,0,0,-.235,.12,.046,.16],
    [box,'#ffc554',0,0,-.33,.12,.046,.045],
    [box,wool,0,0,-.395,.12,.046,.09]]);
  const collar=join([[peb,'#2873cc',0,1.31,0,.37,.18,.23],
    [rod,'#1656ac',0,.86,0,.33,.2,.215],[rod,'#733922',0,.99,0,.29,.076,.195],
    [box,'#ffd582',0,1,.2,.092,.084,.03]]);
  const trousers=new T.MeshStandardMaterial({color:'#233456'});
  const sleeve=new T.SphereGeometry(1,8,6);
  function dress(f) {
    const j=f.userData.joints;
    if(!j || f.userData.outfit!=='haalari') return;
    j.head.position.y=1.65;
    j.head.scale.setScalar(.23);
    for(const side of ['L','R']) {
      const arm=j['arm'+side],elbow=j['elb'+side];
      arm.position.x*=1.14;
      arm.children[0].geometry=elbow.children[0].geometry=sleeve;
      arm.children[0].scale.set(.127,.218,.14);
      elbow.children[0].scale.set(.105,.18,.115);
      j['leg'+side].children[0].material=trousers;
      const sole=j['knee'+side].children[1];
      sole.scale.set(.215,.25,.295);
      sole.position.y=-.295;
    }
    j.body.add(new T.Mesh(collar,solid));
    f.scarf=new T.Mesh(scarf.clone(),solid);
    f.scarf.position.set(.13,1.41,-.205);
    j.body.add(f.scarf);
  }
  function flutter(f,t,run) {
    if(!f.scarf) return;
    f.scarf.position.z=f.coat.visible?-.36:-.205;
    f.scarf.rotation.set(-1.19+run*(.74+.12*Math.sin(15*t)),-.34+.23*run*Math.sin(9*t),.1,'YXZ');
    // Delay the wave towards the tassel. Adjacent ends share the bend.
    const src=scarf.attributes.position,dst=f.scarf.geometry.attributes.position;
    for(let i=0;i<src.count;i++) {
      const d=-src.getZ(i);
      dst.setY(i,src.getY(i)+d*(.09+.18*run)*Math.sin(t*12-d*9));
    }
    dst.needsUpdate=true;
  }
  function limp(u,t) {
    if(u.fall.kind!=='susi') return;
    const sag=ease(t/.24);
    u.body.rotation.x+=(-.31-u.body.rotation.x)*sag;
    u.body.position.y=-.14*sag;
    u.legs.forEach((leg,i)=>{
      const drop=ease((t-.023*i)/.21);
      leg.rotation.x+=((i<2?-.83:.55)-leg.rotation.x)*drop;
      leg.rotation.z+=((i%2?.28:-.46)-leg.rotation.z)*drop;
    });
  }
  // Old footprints. People walked from a door to another, to the shore, to a camp fire or up to
  // the frozen hedge, along the trodden paths. Each walk is one line over the whole land, so
  // that its steps go on evenly from square to square and from block to block.
  const WALKS=[
    [[4,11],[5,6]], [[4,11],[13,15]], [[14,11],[13,6]], [[13,6],[8,0],[7,-3]],
    [[7,-3],[8,-29],[8,-32]], [[8,-4],[-4,-6],[-12,-14],[-9,-22],[3,-24],[6,-31]],
    [[8,-5],[20,-7],[24,-15],[16,-23],[8,-26]], [[13,11],[24,10],[32,2],[29,-7],[24,-15]],
    [[7,-37],[-5,-42],[-14,-49],[-10,-56],[7,-56]]
  ];
  const GROUP=2.32; // What one drawn shape of four prints covers.
  const open=(x,z,on='.,wskB=')=>x<36 && on.includes(Land.tile(x,z)) && !Land.region(x,z).includes(':');
  // The cheapest way between two squares. Fresh snow costs more than a path.
  function way([x0,z0],[x1,z1]) {
    const from=new Map(), cost=new Map([[x0+','+z0,0]]), queue=[[0,x0,z0]];
    while(queue.length) {
      let best=0;
      for(let i=1;i<queue.length;i++) if(queue[i][0]<queue[best][0]) best=i;
      const [d,x,z]=queue.splice(best,1)[0], key=x+','+z;
      if(d>cost.get(key)) continue;
      if(x===x1 && z===z1) break;
      for(let a=-1;a<=1;a++) for(let b=-1;b<=1;b++) {
        const u=x+a,v=z+b,next=u+','+v;
        if(!a && !b || !open(u,v) || !open(u,z) || !open(x,v)) continue;
        const c=d+Math.hypot(a,b)*(Land.tile(u,v)===','?1:3);
        if(c>=(cost.get(next)??Infinity)) continue;
        cost.set(next,c); from.set(next,[x,z]); queue.push([c,u,v]);
      }
    }
    const line=[[x1,z1]];
    while(from.has(line[0].join())) line.unshift(from.get(line[0].join()));
    return line;
  }
  let walks;
  // Every group of old prints on the first land: [x,z,turn], in the order they were walked.
  function trodden() {
    if(walks) return walks;
    walks=[];
    const lines=[];
    for(const stops of WALKS) {
      const cells=stops.slice(1).flatMap((to,i)=>way(stops[i],to).slice(i?1:0));
      const raw=cells.map(([x,z])=>[mid(x),mid(z)]);
      let line=raw;
      // Round the corners of the squares, but never into a tree or the water.
      for(let pass=0;pass<3;pass++) line=line.map((p,i)=>{
        if(!i || i===line.length-1) return p;
        const q=[0,1].map(k=>(line[i-1][k]+2*p[k]+line[i+1][k])/4);
        return open(Math.floor(q[0]/CELL),Math.floor(q[1]/CELL))?q:p;
      });
      const walk=[];
      let next=GROUP/2, d=0;
      for(let i=1;i<line.length;i++) {
        const [x,z]=line[i-1], dx=line[i][0]-x, dz=line[i][1]-z, len=Math.hypot(dx,dz);
        for(;next<d+len;next+=GROUP) {
          const t=(next-d)/len;
          walk.push([x+dx*t,z+dz*t]);
        }
        d+=len;
      }
      // Where somebody has walked already, the later one steps in the same prints.
      const fresh=walk.map(([x,z])=>!lines.some(([a,b])=>Math.hypot(x-a,z-b)<1.8));
      walk.forEach(([x,z],i)=>{
        const [a,b]=walk[Math.max(0,i-1)],[u,v]=walk[Math.min(walk.length-1,i+1)];
        // The hard ice on the way takes no prints.
        const firm=[-1,0,1].every(k=>open(Math.floor((x+k*(u-a)*.22)/CELL),Math.floor((z+k*(v-b)*.22)/CELL),'.,wsk'));
        if(fresh[i] && firm) walks.push([x,z,Math.atan2(u-a,v-b)]);
      });
      lines.push(...walk);
    }
    // Between two pieces of ice a pair of prints would lead nowhere.
    return walks=walks.filter(p=>walks.filter(q=>Math.hypot(p[0]-q[0],p[1]-q[1])<5).length>2);
  }
  function tread(spots,id,block) {
    const [u,v]=block?[0,0]:Land.origins[id]||[0,0];
    for(const [x,z,turn] of trodden()) {
      if(woods.wet(x,z)) continue;
      const cx=Math.floor(x/CELL),cz=Math.floor(z/CELL);
      if(block?Land.block(cx,cz)===block.key:Land.region(cx,cz)===id)
        woods.add(spots,'prints',x-u*CELL,z-v*CELL,1,turn);
    }
  }
  function decorate(spots,id,block,x0,z0,nx,nz) {
    tread(spots,id,block);
    for (let cz = z0; cz < z0+nz; cz++) for (let cx = x0; cx < x0+nx; cx++) {
      const l = letterAt(id, cx, cz); if (!'.wskB,'.includes(l)) continue;
      if(block && (Land.region(cx,cz)==='3:maki' || Land.chapter(Land.region(cx,cz))>=4)) continue;
      const zone=block?Land.region(cx,cz):id;
      // A block with a path has its animal too, whoever walked there.
      if(l===',' && ['kyla','metsa','korpi'].includes(zone)) ((spots.prints??=[]).path??=[]).push([mid(cx),mid(cz)]);
      if(zone==='metsa' || zone==='korpi') continue;
      if(zone==='kyla') {
        if(l==='.') woods.garden(spots,cx,cz,(x,z)=>letterAt(id,x,z));
        continue;
      }
      for (let i = 0; i < (l === ',' ? 1 : 3); i++) {
        const r = hash(cx * 3 + i, cz * 5), r2 = hash(cz * 7 + i, cx * 2), k = l === ',' ? 'pebble' : DECOR[AREAS[id].theme||id][Math.floor(hash(cx + i * 11, cz + 3) * DECOR[AREAS[id].theme||id].length)];
        if (r2 < 0.25 || block && Land.chapter(Land.region(cx,cz))===3 && i>0) continue;
        (spots[k] = spots[k] || []).push([(cx + 0.1 + r * 0.8) * CELL, (cz + 0.1 + r2 * 0.8) * CELL, 0.7 + r * 0.6, r * 6]);
      }
    }
  }
  // Smooth lumps of a few steps, the same on every side of a block's edge.
  const lump=(x,z)=>{
    const i=Math.floor(x),j=Math.floor(z),a=ease(x-i),b=ease(z-j),h=(u,v)=>hash(u*3+7,v*5-11);
    return (h(i,j)*(1-a)+h(i+1,j)*a)*(1-b)+(h(i,j+1)*(1-a)+h(i+1,j+1)*a)*b;
  };
  function packedSnow(x,z,wx,wz,n) {
    // Sample a bent trail in world space, including across chunk edges.
    const u=x/CELL-.5+.32*Math.sin(.41*z+.8*Math.sin(.23*x))+.045*wx, v=z/CELL-.5+.3*Math.sin(.47*x+.9*Math.sin(.19*z))+.06*wz;
    // Three squares each way round the square's steps off, and the ramp keeps the edge.
    const i=Math.round(u),j=Math.round(v),near=f=>[.5*(.5-f)**2,.75-f*f,.5*(.5+f)**2];
    const wide=near(u-i),deep=near(v-j);
    let cover=0;
    for(let b=0;b<3;b++) for(let a=0;a<3;a++)
      if(Land.tile(i+a-1,j+b-1)===',') cover+=wide[a]*deep[b];
    // Drifts reach in over the edge here and there, and a wide road is trodden unevenly.
    const drift=lump(x*.42,z*.42)*.65+lump(x*.95+9,z*.95)*.35;
    cover+=3*(drift-.5)*cover*(1-cover);
    return 4*clamp(ease(1.85*cover-.4)*(1+.24*drift)*(1+.14*(n-.5)),0,1);
  }
  return {packedSnow,clip,decorate,canopy,frame,impact,strike,glance,dress,flutter,limp,
    trodden,info:f=>({faded,steps:boots.visible?steps.map(p=>({...p})):[],scarf:f.scarf?.rotation.x,shake,
      scars:scars.map(s=>({x:s.tree.x,z:s.tree.z,a:s.a,bare:s.mesh?.instanceColor?.getZ(s.i)===0}))})};
}
