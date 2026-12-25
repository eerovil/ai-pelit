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

  // Use one coverage value per instance, independent of geometry, depth
  // sorting and the number of overlapping layers of needles. All layers
  // leave the same pixels open, even when two trees cover one hero.
  const foliage=solid.clone();
  foliage.onBeforeCompile=shader=>{
    shader.vertexShader='varying float cover;\n'+shader.vertexShader.replace(
      '#include <color_vertex>', 'vColor = vec4(color, 1.0); cover = instanceColor.r;');
    shader.fragmentShader='varying float cover;\n'+shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (cover < 1.0) {
        vec2 p = floor(gl_FragCoord.xy);
        float threshold = fract(52.982 * fract(dot(p,vec2(.06711,.005837))));
        if (threshold >= cover) discard;
      }`);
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
  const v=new T.Vector3();
  // Compare projected trunk-to-tip segments with the actors and the
  // full footprint of an attack, including the first frame of wind-up.
  const boxes=[];
  let faded=0;
  function clearView(g,chunks,cam,h,dt) {
    faded=0;
    boxes.length=0;
    let target=null, minZ=Infinity,minX=Infinity,maxX=-Infinity;
    function protect(x,z,r,height) {
      v.set(x,0,z).project(cam);
      const left=v.x,bottom=v.y;
      v.set(x,height,z).project(cam);
      const top=v.y,right=v.x;
      v.set(x+r,height,z).project(cam);
      const pad=Math.abs(v.x-right);
      const vertical=pad*cam.aspect;
      const l=Math.min(left,right)-pad, rightEdge=Math.max(left,right)+pad;
      if(l>1 || rightEdge< -1 || bottom-vertical>1 || top+vertical< -1) return;
      minZ=Math.min(minZ,z-r);
      minX=Math.min(minX,l);
      maxX=Math.max(maxX,rightEdge);
      boxes.push(l,rightEdge,bottom-vertical,top+vertical,z-r);
    }
    protect(h.x,h.z,.62,2.25);
    for(const o of g.others||[]) protect(o.x,o.z,.62,2.25);
    for(const f of g.foes) {
      if(f.hp<=0 || Math.abs(f.z-h.z)>25) continue;
      if(Math.hypot(f.x-h.x,f.z-h.z)<(KIND[f.kind].boss?20:14))
        protect(f.x,f.z,KIND[f.kind].r+.25,2.25);
      if(f.kind==='hirvi' && f.st==='stun') target=f.lane?.tree;
      if(f.kind==='hirvi' && (f.st==='wind' || f.st==='act' && f.move==='charge' && f.t>0)) {
        if(f.move==='stomp') protect(f.x,f.z,STOMP+.5,.1);
        else {
          // The ring and the crash must point to a solid obstacle, even
          // when the warning itself or the hero overlaps the tree.
          const lane=elkPath(g,f);
          target=lane.tree;
          const length=f.st==='wind'?lane.length:Math.min(lane.length,14*f.t);
          for(let d=0;d<=Math.ceil(length);d++) protect(f.x+d*f.dx,f.z+d*f.dz,2,.1);
        }
      }
      if(f.st!=='wind') continue;
      if(f.kind==='kanto') protect(f.x,f.z,SLAM+.5,.1);
      if(f.kind==='susi') for(let i=0;i<=4;i++) protect(f.x+i*f.dx,f.z+i*f.dz,1,.1);
    }
    for(const {place} of chunks.values()) for(const o of place.children) {
      const part=o.userData.crowns;
      if(!part || !o.visible) continue;
      const data=o.instanceColor.array;
      const tipHeight=o.geometry===GEO.spruce?5.44:4.38;
      for(let i=0;i<part.length;i++) {
        const [x,z,width,,height]=part[i];
        // A tree behind every protected footprint cannot obstruct the view.
        if(z+width<minZ && data[i*3]===1) continue;
        if((target && x===target.x && z===target.z) || Math.abs(x-h.x)>32 || Math.abs(z-h.z)>24) {
          if(data[i*3]!==1) { data[i*3]=1; o.instanceColor.needsUpdate=true; }
          continue;
        }
        v.set(x,0,z).project(cam);
        const base=v.y,bx=v.x;
        v.set(x,tipHeight*height,z).project(cam);
        const top=v.y,tx=v.x;
        v.set(x+1.12*width,tipHeight*height,z).project(cam);
        const pad=Math.abs(v.x-tx);
        let amount=1;
        const tip=top+pad*cam.aspect*.22;
        const left=Math.min(tx,bx), right=Math.max(tx,bx), foot=base-pad*cam.aspect;
        // Test the whole lane once before checking its individual segments.
        const count=right+pad<minX || left-pad>maxX ? 0 : boxes.length;
        for(let j=0;j<count && amount>0;j+=5) {
          const t=boxes[j+2];
          if(z+width<boxes[j+4] || boxes[j+3]<foot || t>tip) continue;
          const gap=Math.max(boxes[j]-right,left-boxes[j+1]);
          if(gap>=pad) continue;
          // Fade in the margin before the silhouette reaches the actor.
          const across=gap/pad, above=(t-top)/(pad*cam.aspect);
          amount=Math.min(amount,ease((Math.max(across,above+.78)-.72)/.28));
        }
        if(amount<1) faded++;
        // Do not delay a new warning. Ease back when its footprint vanishes.
        const coverage=Math.fround(Math.min(.12+.88*amount,data[i*3]+dt*4));
        if(data[i*3]!==coverage) { data[i*3]=coverage; o.instanceColor.needsUpdate=true; }
      }
    }
  }
  function frame(g,cam,h,chunks,dt) {
    clearView(g,chunks,cam,h,dt);
    snowLight(g,h);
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
  function decorate(spots,id,block,x0,z0,nx,nz) {
    // Small things on open ground, only to look at: grass through the snow, stones, twigs, lumps of snow.
    for (let cz = z0; cz < z0+nz; cz++) for (let cx = x0; cx < x0+nx; cx++) {
      const l = letterAt(id, cx, cz); if (!'.wskB,'.includes(l)) continue;
      if(block && (Land.region(cx,cz)==='3:maki' || Land.chapter(Land.region(cx,cz))>=4)) continue;
      const zone=block?Land.region(cx,cz):id;
      if(zone==='metsa' || zone==='korpi') {
        const r=hash(cx,cz), a=hash(cz,cx+3);
        if(l===',' && r>.39) {
          const along=letterAt(id,cx,cz-1)===',' || letterAt(id,cx,cz+1)===',';
          (spots.prints??=[]).push([mid(cx),mid(cz),.85,(along?0:Math.PI/2)+.32*(r-.5)]);
        } else if(l==='.' && r>.34) {
          const k=r>.82?'bank':r>.72?'twig':r>.54?'rose':'straw';
          (spots[k]??=[]).push([mid(cx)+(a-.5)*1.5,mid(cz)+Math.sin(cx+cz)*.6,.65+a*.47,r*6]);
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
