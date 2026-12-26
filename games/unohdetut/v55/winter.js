'use strict';
// Local scenery and costume pieces. All distances are in the same metres as the map.
function WinterWood(T, scene, GEO, join, solid, box, cone, rod, peb, hash, ease, burst, DECOR, layer) {
  const white='#eaf4ff', blue='#b6cee6';
  function spruce(dark,light,loaded) {
    const parts=[[rod,'#603f32',0,.52,0,.19,1.15,.19]];
    for(let i=0;i<4;i++) {
      const w=1.12-.205*i, y=1.28+i*.74;
      parts.push([cone,i%2?light:dark,0,y,0,w,1.68,w,0,i*.73]);
      if(i===3 || loaded && i!==2 || !loaded && i===2)
        parts.push([cone,i===3?white:blue,.046,y+.23,-.04,w*.83,1.29,w*.82,0,i*.73,.08]);
      if(i<3) {
        const a=i*2.4, x=w*.66*Math.cos(a), z=w*.66*Math.sin(a);
        parts.push([peb,white,x,y-.41,z,w*.45,.16,w*.38,.12,a,-.12]);
      }
    }
    return join(parts);
  }
  GEO.fir=spruce('#103f42','#1c5a51',true);
  GEO.pine=spruce('#184b50','#2c6e67',false);
  // Keep the elk's impact meshes independent from the taller forest.
  function crown(dark,light) {
    const parts=[[rod,'#5b3928',0,.59,0,.15,1.18,.15]];
    for(let i=0;i<4;i++) {
      const w=1.09-.22*i,y=1.75+i*.85,a=i*.81;
      parts.push([cone,i%2?light:dark,0,y,0,w,2.1,w,0,a]);
      if(i!==2)
        parts.push([cone,i===3?white:blue,.038,y+.31,-.025,w*.88,1.65,w*.86,0,a,.06]);
    }
    return join(parts);
  }
  GEO.spruce=crown('#0c4141','#226858');
  GEO.windfall=join([
    [rod,'#583b33',0,.28,.32,.32,2.24,.32,0,0,1.57],
    [rod,'#ce9965',1.13,.28,.32,.25,.036,.25,0,0,1.57],
    [peb,white,-.16,.54,.32,1.04,.18,.31],
    [rod,'#553b31',-.52,.46,-.46,.42,.98,.42],
    [rod,'#d19762',-.52,.96,-.46,.38,.06,.38],
    [peb,white,-.62,1,-.52,.38,.13,.36],
    [peb,blue,.44,.03,-.39,.8,.39,.69]
  ]);
  GEO.bank=join([[peb,'#d9e7fa',0,0,0,1.4,.31,.74],[peb,white,-.46,.09,0,.92,.25,.64]]);
  function trees(spots,cx,cz,open,r,r2,elk) {
    const x=mid(cx), z=mid(cz);
    // Keep the silhouette over the blocked cell where there is room to walk
    // directly behind it. The elk's isolated targets are always spruces.
    const front=open(cx,cz-1) || open(cx-1,cz-1) || open(cx+1,cz-1);
    const edge=front || open(cx-1,cz) || open(cx+1,cz) || open(cx,cz+1);
    if(!elk && (r>=.06 || !edge || Land.planted(cx,cz))) {
      (spots.spruce??=[]).push([x,z,.83+.27*r2,r2*6,1.02+.42*r]);
      return;
    }
    if(!elk) {
      (spots.windfall??=[]).push([x,z,1,Math.floor(r2*4)*Math.PI/2]);
      return;
    }
    const width=edge?.72+.33*r2:1+.45*r2;
    const height=front?.45+.16*r:edge?.79+.47*r:1.04+.62*r;
    (spots[r>.53?'fir':'pine']??=[]).push([x,z,width,r2*6,height]);
  }

  // Suppress only the ordinary colour pass. Shadow casters stay intact.
  const foliage=solid.clone();
  foliage.onBeforeCompile=shader=>{
    // Clip replaced instances before rasterisation so opaque trees keep
    // early depth rejection on mobile GPUs. The shadow shader is unchanged.
    shader.vertexShader=shader.vertexShader.replace(
      '#include <color_vertex>', 'vColor = vec4(color, 1.0);').replace(
      '#include <project_vertex>', `#include <project_vertex>
      if (instanceColor.r < 1.0) gl_Position = vec4(2.,2.,2.,1.);`);
  };
  function canopy(mesh,part) {
    mesh.userData.crowns=part;
    mesh.material=foliage;
    mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(part.length*3).fill(1),3);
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
    new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,opacity:.31,depthWrite:false}),64),1);
  scene.add(shade);
  shade.frustumCulled=false;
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
        matrix.makeRotationY(-.92+.19*r).scale(scale.set(3.2+r*2,1,6+r*4));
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
    } else {
      const rows=Math.ceil(o.scale.z/.4);
      for(let j=0;j<=rows;j++) for(let i=-2;i<=2;i++)
        sample(cam,i*.24,0,j/(rows||1),o.matrixWorld);
    }
  }
  function blocks(cam,o,i,warningCount) {
    o.getMatrixAt(i,probe.matrixWorld);
    probe.matrixWorld.premultiply(o.matrixWorld);
    probe.geometry=o.geometry;
    if(!probe.geometry.boundingBox) probe.geometry.computeBoundingBox();
    bounds.copy(probe.geometry.boundingBox).applyMatrix4(probe.matrixWorld);
    if(!bounds.intersectsBox(fan)) return 0;
    let count=0;
    for(let j=0;j<used;j++) {
      const s=samples[j];
      ray.set(cam.position,s.dir);
      ray.far=s.far;
      if(!ray.ray.intersectBox(bounds,point) || point.distanceTo(cam.position)>=s.far) continue;
      hits.length=0;
      probe.raycast(ray,hits);
      if(!hits.length) continue;
      if(j<warningCount) return 4; // Open immediately for visible attack paint.
      if(++count===3) break;
    }
    return count;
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
    used=faded=0;
    fan.makeEmpty().expandByPoint(cam.position);
    active.length=0;
    for(const pair of pairs) for(const mesh of pair) mesh.visible=false;
    for(const o of paint) warning(cam,o);
    const warningCount=used;
    actor(cam,hero,.42,2.1);
    for(const friend of friends) actor(cam,friend,.42,2.1);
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
    if(mode==='talk' && talkTo==='kivi') for(const {runeStone} of chunks.values())
      runeStone?.traverseVisible(o=>{
        for(const y of [-.45,0,.45]) for(const x of [-.45,0,.45])
          sample(cam,x,y,.5,o.matrixWorld);
      });
    for(const {place} of chunks.values()) for(const o of place.children) {
      const part=o.userData.crowns;
      if(!part) continue;
      const data=o.instanceColor.array;
      const recovery=o.userData.recovery??=new Map();
      if(reset) recovery.clear();
      for(let i=0;i<part.length;i++) {
        const [x,z]=part[i];
        const marked=target && x===target.x && z===target.z;
        let opacity=1;
        if(!marked && o.visible && Math.abs(x-h.x)<32 && Math.abs(z-h.z)<24) {
          const n=blocks(cam,o,i,warningCount);
          if(n) {
            faded++;
            // Start from the last displayed value, even halfway through recovery.
            const from=reset?1:data[i*3], goal=[1,.32,.18,.1,.1][n];
            opacity=n===4?goal:from+(goal-from)*(1-Math.exp(-14*dt));
            // Bridge the gap between a disappearing lane and its charging wolf.
            recovery.set(i,{opacity,time:0,hold:n===4 ? .1 : 0});
          }
        }
        if(marked) recovery.delete(i);
        const prev=recovery.get(i);
        if(prev && opacity===1) {
          prev.time+=dt;
          if(prev.time>=.2-1e-8) recovery.delete(i);
          else {
            const t=Math.max(0,prev.time-prev.hold)/(.2-prev.hold);
            opacity=prev.opacity+(1-prev.opacity)*ease(t);
          }
        }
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
      if(mesh.geometry!==GEO.fir && mesh.geometry!==GEO.pine) continue;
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
  // Anchor groups to the actual standing scenery. Only read chapter one's
  // permanent map, so streamed chapters and chunk arrival order cannot move them.
  function edges(spots) {
    for(const kind of ['spruce','fir','pine','o']) for(const [x,z] of spots[kind]||[]) {
      const cx=Math.floor(x/CELL),cz=Math.floor(z/CELL);
      const zone=Land.region(cx,cz);
      if(zone!=='metsa' && zone!=='korpi') continue;
      const r=hash(cx,cz);
      for(const [dx,dz] of [[0,1],[1,0],[-1,0],[0,-1]]) {
        const a=cx+dx,b=cz+dz;
        if(Land.region(a,b)!==zone || Land.tile(a,b)!=='.' || Land.ribbon(a,b)) continue;
        // Leave the entire approach to an encounter or rune empty.
        let clear=!Land.sites.some(s=>Math.hypot(s.x-a,s.z-b)<2.5);
        for(let i=a-2;clear && i<=a+2;i++) for(let j=b-2;j<=b+2;j++) {
          if(Land.region(i,j)!==zone) continue;
          if('RwsBkF'.includes(Land.tile(i,j))) clear=false;
        }
        if(!clear) continue;
        const u=mid(cx)+dx*1.72,v=mid(cz)+dz*1.72;
        if(!ElkTrail.bare(u,v,.85)) continue;
        const name=kind==='o'?'sedge':'rose';
        for(const d of [-.48,0,.48])
          (spots[name]??=[]).push([u-dz*d+dx*(d===0?.34:0),v+dx*d+dz*(d===0?.34:0),.6+.18*r,r*6+d]);
        break;
      }
    }
  }
  function decorate(spots,id,block,x0,z0,nx,nz) {
    if(block) edges(spots);
    for (let cz = z0; cz < z0+nz; cz++) for (let cx = x0; cx < x0+nx; cx++) {
      const l = letterAt(id, cx, cz); if (!'.wskB,'.includes(l)) continue;
      if(block && (Land.region(cx,cz)==='3:maki' || Land.chapter(Land.region(cx,cz))>=4)) continue;
      const zone=block?Land.region(cx,cz):id;
      if(zone==='metsa' || zone==='korpi') {
        const r=hash(cx,cz);
        if(l===',' && r>.39) {
          const along=letterAt(id,cx,cz-1)===',' || letterAt(id,cx,cz+1)===',';
          (spots.prints??=[]).push([mid(cx),mid(cz),.85,(along?0:Math.PI/2)+.32*(r-.5)]);
        }
        continue;
      }
      if(block && !block.missing && cx>=-3 && cx<=16 && cz>=-16 && cz<=13) {
        const r=hash(cx,cz);
        if(l===',' && r>.28) {
          const along=letterAt(id,cx,cz-1)===',' || letterAt(id,cx,cz+1)===',';
          (spots.prints??=[]).push([mid(cx),mid(cz),1,(along?0:Math.PI/2)+.32*(r-.5)]);
          continue;
        }
        if(l==='.' && r>.61) {
          const k=cz<-9 || cz>0?'rose':'straw';
          for(let j=0;j<2;j++) (spots[k]??=[]).push([mid(cx)+.76*(j-.5),mid(cz)+.48*Math.sin(j+cx),.71+hash(j,cz)*.6,r*j]);
          continue;
        }
      }
      for (let i = 0; i < (l === ',' ? 1 : 3); i++) {
        const r = hash(cx * 3 + i, cz * 5), r2 = hash(cz * 7 + i, cx * 2), k = l === ',' ? 'pebble' : DECOR[AREAS[id].theme||id][Math.floor(hash(cx + i * 11, cz + 3) * DECOR[AREAS[id].theme||id].length)];
        if (r2 < 0.25 || block && Land.chapter(Land.region(cx,cz))===3 && i>0) continue;
        (spots[k] = spots[k] || []).push([(cx + 0.1 + r * 0.8) * CELL, (cz + 0.1 + r2 * 0.8) * CELL, 0.7 + r * 0.6, r * 6]);
      }
    }
  }
  function packedSnow(x,z,wx,wz,n,a,tiles,stride,x0,z0) {
    // Sample a softly bent trail in world space, including across chunk edges.
    const u=x/CELL-.5+.13*Math.sin(.63*z)+.045*wx, v=z/CELL-.5+.12*Math.sin(.83*x)+.06*wz;
    const i=Math.floor(u),j=Math.floor(v),fx=u-i,fz=v-j;
    const trail=(a,b)=>tiles[(b-z0+1)*stride+a-x0+1]===','?1:0;
    const cover=(trail(i,j)*(1-fx)+trail(i+1,j)*fx)*(1-fz)+
      (trail(i,j+1)*(1-fx)+trail(i+1,j+1)*fx)*fz;
    return 4*clamp((.76*cover+.24*a/4)*(1+.14*(n-.5)),0,1);
  }
  return {packedSnow,clip,decorate,trees,canopy,frame,impact,strike,glance,dress,flutter,limp,
    info:f=>({faded,scarf:f.scarf?.rotation.x,shake})};
}
