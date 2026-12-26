'use strict';
// Local scenery and costume pieces. All distances are in the same metres as the map.
function WinterWood(T, scene, GEO, join, solid, box, cone, rod, peb, hash, ease, burst, DECOR, layer, woods) {
  const white='#eaf4ff', blue='#b6cee6';
  GEO.windfall=join([
    [rod,'#583b33',0,.28,.32,.32,2.24,.32,0,0,1.57],
    [rod,'#ce9965',1.13,.28,.32,.25,.036,.25,0,0,1.57],
    [peb,white,-.16,.54,.32,1.04,.18,.31],
    [rod,'#553b31',-.52,.46,-.46,.42,.98,.42],
    [rod,'#d19762',-.52,.96,-.46,.38,.06,.38],
    [peb,white,-.62,1,-.52,.38,.13,.36],
    [peb,blue,.44,.03,-.39,.8,.39,.69]
  ]);
  // Suppress only the ordinary colour pass. Shadow casters stay intact.
  const foliage=solid.clone();
  foliage.onBeforeCompile=shader=>{
    // Clip replaced instances before rasterisation so opaque trees keep
    // early depth rejection on mobile GPUs. The shadow shader is unchanged.
    shader.vertexShader=shader.vertexShader.replace(
      '#include <color_vertex>', 'vColor = vec4(color * instanceColor.g, 1.0);').replace(
      '#include <project_vertex>', `#include <project_vertex>
      if (instanceColor.r < 1.0) gl_Position = vec4(2.,2.,2.,1.);`);
  };
  function canopy(mesh,part) {
    mesh.userData.crowns=part;
    mesh.material=foliage;
    // Red is how opaque a tree is, green its own shade.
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
  const STEPS=24, STEP_LIFE=12;
  const boots=layer(new T.InstancedMesh(new T.CircleGeometry(1,8).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({blending:T.MultiplyBlending,premultipliedAlpha:true,transparent:true,
      depthWrite:false,toneMapped:false,fog:false}),STEPS),1);
  boots.frustumCulled=boots.visible=false;
  scene.add(boots);
  const steps=[], tint=new T.Color(), pressed=new T.Color('#8492b8'), untouched=new T.Color('#ffffff');
  let foot, walked=0, side=1;
  function footprints(g,h,dt,reset) {
    const place=Land.here(g)+g.generation, dx=foot?h.x-foot.x:0, dz=foot?h.z-foot.z:0, d=Math.hypot(dx,dz);
    // A fall, a new area or a jump to somewhere else leaves no steps behind. Danger ends them
    // too: nothing is added to a fight's picture, and an old trail does not jump back after it.
    if(reset || !foot || foot.place!==place || d>2 || h.hp<=0 || g.down || !$('network').hidden ||
       Satchel.danger(h) || h.path.danger) {
      steps.length=walked=0;
    } else if((walked+=d)>=.72) {
      walked%=.72;
      side=-side;
      const x=h.x+dz/d*side*.15, z=h.z-dx/d*side*.15, cx=Math.floor(x/CELL), cz=Math.floor(z/CELL), l=Land.tile(cx,cz);
      // An enemy's home square is snow like any other.
      const snow=('.,'.includes(l) || LETTER[l]) && ['kyla','metsa','korpi'].includes(Land.region(cx,cz)) &&
        !ElkTrail.crust(x,z);
      if(snow && !(h.dodge>0)) steps.push({x,z,a:Math.atan2(dx,dz),age:0});
      if(steps.length>STEPS) steps.shift();
    }
    foot={x:h.x,z:h.z,place};
    for(const p of steps) p.age+=dt;
    while(steps[0]?.age>=STEP_LIFE) steps.shift();
    boots.visible=steps.length>0;
    if(!boots.visible) return;
    boots.count=steps.length;
    steps.forEach(({x,z,a,age},i)=>{
      matrix.makeRotationY(a).scale(scale.set(.1,1,.19)).setPosition(x,.022,z);
      boots.setMatrixAt(i,matrix);
      boots.setColorAt(i,tint.copy(pressed).lerp(untouched,ease(age/STEP_LIFE)));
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
  // 2 in front of an attack or an attacker, 1 in front of a hero, 0 out of the way.
  function blocks(cam,o,i,first) {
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
      if(hits.length) return j<first?2:1;
    }
    return 0;
  }
  const bounds=new T.Box3();
  // Each pair writes just the front depth, then colours that surface once.
  // Render after the translucent warnings, in stable far-to-near order.
  function replacement(i) {
    const depth=solid.clone(), colour=solid.clone();
    // Like foliage, bypass the optional graphics grade at tiers 0–2.
    depth.onBeforeCompile=colour.onBeforeCompile=()=>{};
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
    footprints(g,h,dt,reset);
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
        target=elkPath(g,f).tree;
    }
    // A shot on its way, and where it flies next.
    for(const s of g.shots) if(!s.mine) for(const on of [0,.6,1.2]) sample(cam,s.x+s.dx*on,.8,s.z+s.dz*on);
    const first=used;
    actor(cam,hero,.42,2.1);
    for(const friend of friends) actor(cam,friend,.42,2.1);
    if(mode==='talk' && talkTo==='kivi') for(const {runeStone} of chunks.values())
      runeStone?.traverseVisible(o=>{
        for(const y of [-.45,0,.45]) for(const x of [-.45,0,.45])
          sample(cam,x,y,.5,o.matrixWorld);
      });
    for(const {place} of chunks.values()) for(const o of place.children) {
      const part=o.userData.crowns;
      if(!part) continue;
      const data=o.instanceColor.array;
      // Trees that are open: how long each still stays open after nothing is behind it.
      const held=o.userData.held??=new Map();
      if(reset) held.clear();
      for(let i=0;i<part.length;i++) {
        const [x,z]=part[i];
        const marked=target && x===target.x && z===target.z;
        let opacity=reset?1:data[i*3], goal=1;
        const n=!marked && o.visible && Math.abs(x-h.x)<32 && Math.abs(z-h.z)<24?blocks(cam,o,i,first):0;
        if(n) {
          faded++;
          goal=n===2?.1:.25;
          held.set(i,{goal,left:.12});
        } else if(!marked && held.has(i)) {
          // Stays open a moment longer, so that a step does not make it blink.
          const old=held.get(i);
          goal=old.goal;
          if((old.left-=dt)<=0) held.delete(i);
        }
        // Eased both ways from what the picture shows now. A new place starts with its trees open.
        if(reset) opacity=goal;
        else opacity=opacity>goal?Math.max(goal,opacity-.9*dt/.12):Math.min(goal,opacity+.9*dt/.25);
        opacity=Math.fround(opacity);
        if(opacity<1 && o.visible) active.push({o,i,x,z,opacity});
        if(data[i*3]!==opacity) {
          data[i*3]=opacity;
          o.instanceColor.needsUpdate=true;
        }
      }
    }
    active.sort((a,b)=>a.z-b.z || a.x-b.x);
    active.forEach(({o,i,opacity},j)=>{
      for(const mesh of pairs[j]??=replacement(j)) {
        mesh.geometry=o.geometry;
        mesh.visible=true;
        mesh.material.opacity=opacity;
        mesh.material.color.setScalar(o.instanceColor.array[i*3+1]);
        o.getMatrixAt(i,mesh.matrix);
        mesh.matrix.premultiply(o.matrixWorld);
        mesh.updateMatrixWorld(true);
      }
    });
  }

  let shake=null, pending, shifted;
  function strike(tree,life) { pending={tree,life}; }
  function impact(g,chunks) {
    if(shifted) {
      const {mesh,i,original}=shifted;
      mesh.setMatrixAt(i,original);
      mesh.instanceMatrix.needsUpdate=true;
    }
    const hit=pending || shifted;
    shifted=pending=shake=null;
    if(!hit) return;
    const {tree,life}=hit,{x,z}=tree;
    const elk=g.foes.find(f=>f.kind==='hirvi' && f.life===life && f.st==='stun' &&
      f.lane?.tree?.x===x && f.lane.tree.z===z && f.t>1.92);
    if(!elk) return;
    const place=chunks.get(g.area==='maa'?Land.block(Math.floor(x/CELL),Math.floor(z/CELL)):g.area)?.place;
    if(!place) return;
    for(const mesh of place.children) {
      if(!woods.targets.has(mesh.geometry)) continue;
      for(let i=0;i<mesh.count;i++) {
        mesh.getMatrixAt(i,matrix);
        if(matrix.elements[12]!==x || matrix.elements[14]!==z) continue;
        const t=2.4-elk.t;
        if(!hit.original) burst(x,2.4,z,22,white,2.1);
        shifted={tree,life,mesh,i,original:matrix.clone()};
        matrix.elements[12]+=.16*Math.cos(43*t)*(1-t/.48);
        mesh.setMatrixAt(i,matrix);
        mesh.instanceMatrix.needsUpdate=true;
        shake=[x,z];
        return;
      }
    }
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
  // Footprints in the packed snow. Each few steps go their own way, so that a road two squares
  // wide does not show two even rows.
  function tread(spots,id,cx,cz,size) {
    const a=hash(cx+17,cz*3),b=hash(cx*5,cz+29),c=hash(cx+cz,cz*7);
    if(c<.3) return;
    const along=letterAt(id,cx,cz-1)===',' || letterAt(id,cx,cz+1)===',';
    woods.add(spots,'prints',mid(cx)+1.3*(a-.5),mid(cz)+1.3*(b-.5),size*(.78+.34*c),(along?0:Math.PI/2)+1.1*(a-.5)+(b>.5?Math.PI:0));
  }
  function decorate(spots,id,block,x0,z0,nx,nz) {
    for (let cz = z0; cz < z0+nz; cz++) for (let cx = x0; cx < x0+nx; cx++) {
      const l = letterAt(id, cx, cz); if (!'.wskB,'.includes(l)) continue;
      if(block && (Land.region(cx,cz)==='3:maki' || Land.chapter(Land.region(cx,cz))>=4)) continue;
      const zone=block?Land.region(cx,cz):id;
      if(zone==='metsa' || zone==='korpi') {
        const r=hash(cx,cz);
        if(l===',' && r>.39) tread(spots,id,cx,cz,.85);
        continue;
      }
      if(zone==='kyla') {
        const r=hash(cx,cz);
        if(l===',' && r>.28) tread(spots,id,cx,cz,1);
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
  function packedSnow(x,z,wx,wz,n,tiles,stride,x0,z0) {
    // Sample a softly bent trail in world space, including across chunk edges.
    const u=x/CELL-.5+.13*Math.sin(.63*z)+.045*wx, v=z/CELL-.5+.12*Math.sin(.83*x)+.06*wz;
    // Three squares each way round the square's steps off, and the ramp keeps the edge.
    const i=Math.round(u),j=Math.round(v),near=f=>[.5*(.5-f)**2,.75-f*f,.5*(.5+f)**2];
    const wide=near(u-i),deep=near(v-j);
    let cover=0;
    for(let b=0;b<3;b++) for(let a=0;a<3;a++)
      if(tiles[(j+b-1-z0+2)*stride+i+a-1-x0+2]===',') cover+=wide[a]*deep[b];
    return 4*clamp(ease(2.1*cover-.55)*(1+.14*(n-.5)),0,1);
  }
  return {packedSnow,clip,decorate,canopy,frame,impact,strike,glance,dress,flutter,limp,
    info:f=>({faded,steps:boots.visible?steps.map(p=>({...p})):[],scarf:f.scarf?.rotation.x,shake})};
}
