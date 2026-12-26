'use strict';
// The look of chapter one's outdoors (#998): stones, trees, camps, landmarks and the few small
// plants. Everything is chosen from a cell's own place on the map, never from the camera, the hero
// or the order blocks load in, and all of it stands in a blocked cell or can be walked over.
function Woods(T, GEO, join, {box,ball,cone,rod,peb}, hash) {
  const white='#eef5fd', blue='#bfd0e6';
  const trunk=new T.CylinderGeometry(.8,1,1,6,1,true), blade=new T.ConeGeometry(1,1,3,1,true);
  const bead=new T.OctahedronGeometry(1), dome=new T.SphereGeometry(1,10,4,0,2*Math.PI,0,Math.PI/2);
  // Blown snow at the foot of something: low, with an uneven edge.
  const mound=new T.SphereGeometry(1,10,2,0,2*Math.PI,0,Math.PI/2);
  for(let i=0,p=mound.attributes.position;i<p.count;i++) {
    const x=p.getX(i),z=p.getZ(i),a=Math.atan2(z,x),k=.8+.13*Math.sin(3*a+1)+.07*Math.sin(5*a);
    p.setXYZ(i,x*k,p.getY(i),z*k);
  }

  // One tier of a spruce as it looks from above: n boughs of uneven length from the trunk, with
  // notches between. With snow, only the patches lying on the outer half of some of them.
  function boughs(n,seed,snow) {
    const at=(a,r,y)=>[r*Math.cos(a),y,r*Math.sin(a)], out=[];
    const angle=i=>(i+.3*Math.sin(4.1*((i+n)%n)+seed))*2*Math.PI/n;
    for(let i=0;i<n;i++) {
      const a=angle(i), l=.9+.09*Math.sin(2.7*i+seed*1.7), tip=at(a,l,0);
      const notch=[i-1,i+1].map(j=>at((a+angle(j))/2,.76,.22));
      if(!snow) out.push([0,1,0],tip,notch[0],[0,1,0],notch[1],tip);
      else if((i*3+seed)%4) {
        const mix=(p,q,k)=>p.map((v,j)=>v+(q[j]-v)*k), top=mix([0,1,0],tip,.5), wide=notch.map(p=>mix(mix(top,tip,.42),p,.52));
        out.push(top,mix(top,tip,.93),wide[0],top,wide[1],mix(top,tip,.93));
      }
    }
    const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(out.flat(),3));
    g.computeVertexNormals();
    return g;
  }

  // ---- Stones: about 1.1 m from the middle to the farthest corner ----
  // Snow lies in patches on the far side, with bare stone between: one cap in the middle reads as a hole.
  GEO.rock=join([[peb,'#7d8797',0,.36,0,.98,.74,.82,.2,.4,.12],[peb,'#687284',.42,.22,.38,.55,.48,.5,.5,1.1,0],
    [peb,white,-.36,.8,-.34,.4,.2,.3,.1,.7,.2],[peb,'#dbe5f1',.3,.84,-.3,.27,.13,.2,0,.3,-.2],[peb,blue,.5,.62,.36,.2,.09,.17,.3,.5,0]]);
  GEO.crag=join([[peb,'#7b8391',-.12,.5,-.05,.76,.98,.66,.1,.9,-.24],[peb,'#687182',.5,.26,.2,.52,.56,.56,0,.3,.5],
    [peb,white,-.2,1.2,-.3,.34,.2,.26,0,.2,-.36],[peb,blue,.52,.66,.12,.33,.13,.32,.1,.5,.2]]);

  // ---- Trees. One list says which take part in fading and which the elk can crash into ----
  // A tier is [height of its middle, width, tall, colour, turn, snow], snow being
  // [sideways, depth, width, tilt, colour] or nothing for a bare branch.
  function fir(bark,wide,tiers,extra=[]) {
    const parts=[[trunk,bark,0,.8,0,wide,1.6,wide]];
    for(const [y,w,h,color,a,snow] of tiers) {
      parts.push([cone,color,0,y,0,w,h,w,0,a]);
      if(snow) parts.push([cone,snow[4]||white,snow[0],y+.17*h,snow[1],w*snow[2],h*.76,w*snow[2],snow[3],a+.35,-snow[3]]);
    }
    return join(parts.concat(extra));
  }
  Object.assign(GEO,{
    spruce:fir('#5f3d2b',.2,[[1.98,1.1,2,'#0f4543',0],[2.8,.9,1.9,'#1d5d52',.8,[.08,-.12,.9,.07,blue]],
      [3.62,.66,1.8,'#154f49',1.7,[-.09,-.03,.84,-.06]],[4.5,.42,1.7,'#266a5b',2.5,[.03,-.05,.95,.05]]]),
    broad:fir('#54382a',.24,[[1.86,1.17,1.9,'#0d3d42',.5,[-.13,-.1,.86,.09]],[2.72,.98,1.8,'#184f50',1.4,[.12,-.09,.72,-.1,blue]],
      [3.62,.72,1.9,'#114749',2.2]],[[peb,white,.3,3.3,.32,.34,.13,.28,.4,0,-.4],[cone,white,-.03,4.06,-.05,.46,1.14,.46,.07,.4,.04]])
  });
  // The one kind that stops the elk: a thick red pine, its bare trunk and roots in plain sight under
  // three ragged tiers. Low ones stand in front, tall ones behind; the shape is the same.
  const root=(a,l)=>[cone,'#8f4526',.42*Math.cos(a),.14,.42*Math.sin(a),.17,l,.17,Math.sin(a)*1.2,0,-Math.cos(a)*1.2];
  // Ragged boughs with snow on their tips, set towards the back so the trunk shows from the front.
  const crown=(n,seed,x,y,z,w,h,green)=>[[boughs(n,seed),green,x,y,z,w,h,w,.12,seed],[boughs(n,seed,true),white,x,y+.03,z,w,h,w,.12,seed]];
  const limb=(x,y,z,l,a)=>[rod,'#a04f2a',x,y,z,.1,l,.1,0,0,a];
  // The trunk stands towards the camera and the crown behind it, both inside the blocked cell.
  function pine(height,z,wide,parts) {
    return join([[trunk,'#8c4a30',0,height/2,z,wide,height,wide],[trunk,'#b0643f',.02,height*.62,z+.04,wide*.88,height*.5,wide*.88],
      ...[.35,1.57,2.8,4.1,5.3].map((a,i)=>[cone,'#8f4526',.3*Math.cos(a),.1,z+.3*Math.sin(a),.14,.54+.12*(i%2),.14,Math.sin(a)*1.2,0,-Math.cos(a)*1.2]),
      [mound,white,-.1,0,z-.42,.9,.16,.55],...parts]);
  }
  Object.assign(GEO,{
    stout:pine(2.6,.2,.3,[...crown(8,3,0,1.6,-.12,.95,.75,'#1b5a50'),...crown(7,2,0,2.15,-.1,.74,.75,'#236658'),...crown(7,1,0,2.7,-.08,.5,.85,'#2f7a64')]),
    low:pine(1.5,.34,.27,[...crown(8,3,0,1.02,.06,.8,.5,'#1b5a50'),...crown(7,2,0,1.36,.06,.61,.5,'#236658'),...crown(7,1,0,1.7,.06,.42,.55,'#2f7a64')])
  });
  const LANDMARKS={
    // A sledge on its side, one runner snapped.
    sledge:[[box,'#8a4a2f',0,.62,-.1,1.7,.1,.95,.95,.1,0],...[-.6,0,.6].map(d=>[box,'#b06a3e',d,.6,-.06,.16,.16,1.05,.95,.1,0]),
      [box,'#d9a05c',-.05,1.12,.2,2.2,.12,.12,0,.1,.06],[box,'#d9a05c',-.55,.16,.5,1.1,.12,.12,0,.3,.12],
      [box,'#d9a05c',.95,.3,.78,.7,.11,.12,0,-.7,.4],[ball,'#7c2f33',.7,.3,-.62,.45,.36,.4],
      [mound,'#d3deec',0,0,0,1.35,.3,1.05,0,.3],[peb,white,-.35,1.02,-.46,.72,.14,.34,.5]],
    // A long trunk with its roots towards the path; the far end lies among the trees.
    fallen:[[rod,'#6b4634',.62,.5,.05,.36,3.1,.36,0,.12,1.5],[peb,'#4a3029',-.98,.66,.2,.26,.86,.8],
      ...[-1,-.3,.4,1.2].map((a,i)=>[cone,'#5d3b2c',-1.1,.7+.62*Math.sin(a+.6),.2+.7*Math.cos(a+.6),.1,.7,.1,Math.PI/2-a-.6,0,i%2?.4:.2]),
      [cone,'#5d3b2c',1.1,1,.1,.09,.9,.09,.3,0,-.3],[peb,white,.5,.86,0,1.15,.13,.27,0,.12],[mound,'#d3deec',-.1,0,.1,1.25,.26,.95]],
    // A lightning-split pine, two halves leaning apart.
    split:[[rod,'#5a4038',0,.7,0,.42,1.5,.42],[rod,'#5a4038',.38,2.1,0,.21,2,.24,0,0,-.3],[rod,'#5a4038',-.42,1.9,.04,.2,1.5,.24,0,0,.42],
      [box,'#e0ad72',.2,1.92,.16,.13,1.7,.1,0,0,-.28],[box,'#e0ad72',-.22,1.75,.18,.12,1.2,.1,0,0,.4],[box,'#241d22',0,1.05,.4,.13,.9,.08],
      [cone,'#5a4038',.9,2.7,0,.09,1,.09,0,0,-1.2],[cone,'#e0ad72',.7,3.3,0,.16,.7,.16,0,0,-.3],
      [peb,white,.98,2.8,-.04,.34,.1,.16,0,0,-.2],[peb,white,-.72,2.62,0,.24,.13,.24],[mound,'#d3deec',0,0,.05,1.15,.28,1]],
    // An old stump, broad enough to sit six.
    stump:[[rod,'#6b4634',0,.48,0,.82,.96,.78],[rod,'#d3a069',0,.98,0,.76,.06,.72],[rod,'#a87349',.06,1.02,.03,.42,.03,.4],
      ...[.3,1.7,3.2,4.7].map(a=>[cone,'#5d3b2c',.86*Math.cos(a),.24,.82*Math.sin(a),.3,.9,.3,Math.sin(a)*1.1,0,-Math.cos(a)*1.1]),
      [peb,white,-.28,1.04,-.24,.54,.15,.42],[mound,'#d3deec',-.1,0,-.05,1.3,.2,1.15]],
    // The same pine blown over, its roots and frozen earth torn up and its crown lying behind.
    roots:[[peb,'#463129',0,.95,0,1.02,1.05,.36,-.2],[peb,'#5b4236',.12,.8,.18,.7,.74,.3,-.2],
      ...[0,.75,1.5,2.2,3.1].map(a=>[cone,'#8f4526',1.02*Math.cos(a),.98+.98*Math.sin(a),.05,.13,.8,.13,0,0,a-1.57]),
      [rod,'#8c4a30',.1,.75,-.55,.36,1.05,.36,1.45],...crown(7,2,-.4,.8,-.68,.55,.5,'#1b5a50'),...crown(8,3,.45,.85,-.7,.55,.6,'#2f7a64'),
      [peb,white,-.1,1.86,-.12,.6,.16,.26,0,0,.1],[mound,'#d3deec',0,0,0,1.25,.28,1]],
    // And one that leans, half pushed over.
    leaning:[[rod,'#8c4a30',.2,.8,.3,.4,1.75,.38,0,0,-.35],[rod,'#b0643f',.32,1.1,.35,.33,1,.33,0,0,-.35],
      ...[.35,1.57,2.8,4.1,5.3].map((a,i)=>root(a,.8+.14*(i%2))),limb(0,1.2,.23,.8,.75),limb(.85,1.25,.23,.7,-1.15),
      ...crown(7,1,-.32,1.3,.12,.55,.42,'#1b5a50'),...crown(7,2,.98,1.22,.1,.52,.4,'#236658'),...crown(8,3,.46,1.55,.02,.66,.55,'#2f7a64'),
      [mound,'#d3deec',0,0,.05,1.15,.22,1]],
    // Three poles and spruce boughs, open towards the fire on its right.
    shelter:[...[-.8,0,.8].map(d=>[rod,'#7a4f38',-.1,.85,d,.06,2.2,.06,0,0,-.86]),[rod,'#6b4634',.72,.75,-.92,.07,1.5,.07],
      [rod,'#6b4634',.72,.75,.92,.07,1.5,.07],[rod,'#7a4f38',.72,1.5,0,.07,2.1,.07,Math.PI/2],
      [box,'#1c5a51',-.2,.93,0,2,.12,2,0,0,.71],[box,'#2c6e67',-.05,1,.45,1.5,.13,.5,0,.1,.71],
      [peb,white,-.35,.98,-.25,.95,.16,.74,0,0,.71],[peb,white,-.9,.08,0,.42,.3,1.1],[peb,'#b0874f',.45,.04,0,.6,.1,.75]]
  };
  for(const name in LANDMARKS) GEO[name]=join(LANDMARKS[name]);
  const canopies=new Set(['spruce','broad','stout','low',...Object.keys(LANDMARKS)]);
  // Whatever stands in the elk's forest shakes when it is hit.
  const targets=new Set(['stout','low','roots','leaning','shelter'].map(k=>GEO[k]));
  // Two for each stretch of the walk, beside its path.
  const sites=new Map([['7,-6','sledge'],['10,-15','fallen'],['6,-18','split'],['5,-32','stump'],
    ['5,-42','roots'],['12,-40','leaning'],['5,-36','shelter']]);

  // ---- Village ----
  // Three cells of bank are one soft drift: wind-packed on the far side, scooped on the near one.
  GEO.drift=join([[dome,'#d3deec',0,0,0,3.65,.62,1.15],[dome,'#e6eef8',-1.6,0,-.1,1.95,.95,1.05],[dome,white,1.1,0,-.16,2.3,.84,.98],
    [dome,white,-.4,.1,-.3,1.5,.98,.72],[dome,'#c5d3e6',2.5,0,.35,1.1,.4,.72]]);
  GEO.skirt=join([[dome,'#d8e2ef',0,0,-.12,1.3,.27,.42],[dome,white,.35,0,-.2,.8,.36,.32]]);
  // Leans against a wall or a fence, a little different on every side.
  const drift=(x,z,w,d,h)=>[dome,white,x,0,z,w,h,d];
  function house(h) {
    const forge=h.id==='paja', top=forge?'#dfe8f3':h.roof, board='#3b2b2c';
    const parts=[[box,h.wall,0,1.25,0,5.9,2.5,5.6],...[.5,1,1.5,2,2.45].map(y=>[box,'#3a2a22',0,y,0,5.94,.05,5.64]),
      [box,'#4a3a30',0,.12,0,6.2,.24,5.9],...[-1.5,1.7].flatMap(x=>[[box,'#f3ede0',x,1.4,2.82,1.2,1.1,.08],[box,'#f3ede0',x,1.4,2.93,.07,.9,.05],[box,'#f3ede0',x,1.45,2.93,1,.07,.05],[peb,white,x,1.98,2.9,.66,.09,.14],[box,'#d9cfbd',x,.83,2.9,1.34,.09,.2],[peb,white,x,.9,2.92,.58,.08,.12]]),
      [box,'#3e2c22',.1,1,2.83,1.05,2,.1],[box,h.wall,0,2.9,0,.3,1.4,5.5],[box,'#7a6a62',1.5,3.75,-1,.8,1.5,.8],
      // An open pot: a rim round a black flue, with snow on its lee side only.
      ...[[-.38,0,.18,.94],[.38,0,.18,.94],[0,-.38,.6,.18],[0,.38,.6,.18]].map(([a,b,w,d])=>[box,'#94827a',1.5+a,4.55,-1+b,w,.2,d]),[box,'#15111a',1.5,4.51,-1,.6,.02,.6],
      [peb,white,1.12,4.66,-1,.13,.06,.42]];
    for(const s of [-1,1]) {
      // u runs down the slope from the middle of the slab and n out of it.
      const slab=(color,u,n,z,w,t,l)=>parts.push([box,color,s*(1.6+u*Math.cos(.5)+n*Math.sin(.5)),
        3.15-u*Math.sin(.5)+n*Math.cos(.5),z,w,t,l,0,0,-.5*s]);
      slab(forge?h.roof:'#54434a',0,0,0,3.8,.2,6.2);
      for(const z of [-3.12,3.12]) slab(board,0,.05,z,3.86,.3,.16);
      slab(board,1.86,.03,0,.16,.28,6.4);
      // Strips of different length leave an uneven edge short of the eaves.
      const melt=forge?[0,1.5,.9,0,1.9,1.2]:[];
      // One thick quilt with a round lip that hangs a little over the eaves.
      if(!forge) {
        slab(top,.04,.2,0,3.8,.24,6.36);
        for(const z of [-3.18,3.18]) parts.push([rod,top,s*(1.6+.04*Math.cos(.5)+.2*Math.sin(.5)),3.15-.04*Math.sin(.5)+.2*Math.cos(.5),z,.24,3.8,.24,0,0,Math.PI/2-.5*s]);
        parts.push([rod,top,s*(1.6+1.9*Math.cos(.5)+.17*Math.sin(.5)),3.15-1.9*Math.sin(.5)+.17*Math.cos(.5),0,.3,6.5,.3,Math.PI/2]);
      }
      melt.forEach((len,i)=>{
        const w=forge && s<0?melt[(i+2)%6]:len;
        if(w) slab(top,w/2-1.78,.17,-2.52+i*1.005,w,.18,1.01);
      });
    }
    parts.push([box,board,0,4.12,0,.34,.2,6.5],...(forge?[[box,white,.03,4.24,-1.2,.3,.1,2.6],[box,white,-.02,4.24,1.7,.28,.1,1.7]]:[[rod,top,0,4.2,0,.56,6.66,.34,Math.PI/2]]));
    // Snow against the walls, inside the blocked strip and clear of the door.
    parts.push(drift(-3.0,-.9,.62,2.2,.8),drift(-2.95,1.5,.5,1.5,.5),drift(-2.35,2.85,1.35,.5,.42),drift(-1.35,2.85,.75,.42,.26),drift(2.0,2.85,1.35,.48,.36),drift(1.1,2.85,.5,.34,.2),drift(3.0,.9,.6,2,.62),drift(3,-1.3,.48,1.5,.42));
    if(forge) {
      parts.push([rod,'#6b4634',2.45,.3,3.32,.28,.6,.28],[box,'#39424f',2.42,.74,3.32,.62,.14,.26],[box,'#39424f',2.45,.65,3.32,.3,.12,.2],
        [cone,'#4d5866',2.02,.76,3.32,.09,.34,.09,0,0,1.57],[box,'#a87349',2.62,.88,3.3,.07,.08,.5,0,.5],[box,'#59626f',2.72,.88,3.12,.2,.13,.13,0,.5]);
      for(const [x,y] of [[3.16,.17],[3.46,.17],[3.31,.43],[3.16,.69],[3.46,.6]])
        parts.push([rod,y>.5?'#8a5b3f':'#7a4f38',x,y,-1.35,.16,1.9,.16,Math.PI/2],[rod,'#dcae78',x,y,-.39,.13,.04,.13,Math.PI/2]);
      parts.push([peb,white,3.3,.82,-1.45,.38,.15,.85]);
    }
    return parts;
  }

  // ---- Small plants. Each stands in a little snow, so none looks dropped on it ----
  const foot=(w=.3,x=0,z=0)=>[peb,white,x,0,z,w,.07,w*.8,0,.6], tuft=new T.ConeGeometry(1,1,5,1,true);
  const blades=(n,colors,each)=>Array.from({length:n},(_,i)=>{ const [x,h,z,a,b]=each(i); return [blade,colors[i%colors.length],x,h/2,z,.035,h,.035,a,0,b]; });
  const straw=['#a99a72','#8d8466','#bcae85'];
  const bushes=[[ // Those of the trees ...
    // Lingonberry: leaves and a few berries.
    join([...[[0,.42,0],[.16,.3,.5],[-.15,.34,-.4],[.05,.26,1]].map(([x,h,a])=>[blade,'#6b4430',x,h/2,.05*a,.03,h,.03,.3*a,0,-1.6*x]),
      [peb,'#3f5a49',.02,.3,0,.24,.13,.2,0,.4,.2],[peb,'#53705a',.24,.2,.12,.17,.09,.14,.2,0,-.3],foot(.34,-.06,-.04),
      ...[[.08,.44,.08],[.27,.31,.17],[-.2,.33,.02],[-.06,.36,.17]].map(([x,y,z])=>[bead,'#c8372f',x,y,z,.065])]),
    // Bare red-brown twigs, spread like a broom.
    join([...blades(9,['#8a4f3a','#6f4234','#a2654a'],i=>[.15*Math.sin(i*2.4),.44+.05*(i%4),.11*Math.cos(i*2.4),.3*Math.cos(i*2.4),-.42*Math.sin(i*2.4)]),foot()]),
    // A knee-high spruce under snow.
    join([[blade,'#5f3d2b',0,.08,0,.04,.18,.04],...[[.2,.25,.3],[.38,.19,.27],[.55,.12,.26]].flatMap(([y,w,h],i)=>
      [[tuft,['#1d5d52','#154f49','#266a5b'][i],0,y,0,w,h,w,0,i],[tuft,i%2?blue:white,.03,y+.055,-.03,w*.8,h*.72,w*.8,.06,i+.5]]),foot(.27)]),
    // Bilberry: low and dark, its leaves gone.
    join([...blades(8,['#4f6b45','#3f5a49','#6b7d4c'],i=>[.24*Math.sin(i*2.1),.24+.05*(i%3),.18*Math.cos(i*2.1),.4*Math.cos(i*2.1),-.4*Math.sin(i*2.1)]),
      [peb,'#47614a',.05,.2,0,.27,.11,.2,0,.8,.1],foot(.25,-.2,.06)]),
    // Dry fern, its fronds arched over.
    join([0,1.2,2.5,3.7,5].flatMap(a=>[[blade,'#a3764b',.13*Math.sin(a),.17,.13*Math.cos(a),.05,.38,.035,.6*Math.cos(a),0,-.6*Math.sin(a)],
      [blade,'#bb8d5c',.35*Math.sin(a),.31,.35*Math.cos(a),.07,.34,.035,1.35*Math.cos(a),0,-1.35*Math.sin(a)]]).concat([foot(.24)])),
    // Willow: long yellow and red shoots, the snow heaped at their foot.
    join([...blades(12,['#b98a3e','#9c5a35','#c79a4c','#84472f'],i=>[.13*Math.sin(i*2.4),.62+.07*(i%4),.11*Math.cos(i*2.4),.34*Math.cos(i*2.4),-.46*Math.sin(i*2.4)]),foot(.38)]),
    // The snow has settled over something low; a few straws come through.
    join([[dome,'#d8e2ef',0,0,.03,.78,.2,.5],[dome,white,-.1,0,-.05,.62,.26,.4],[dome,white,.42,0,-.02,.36,.16,.3],
      ...blades(4,straw,i=>[.3*Math.sin(i*2.4),.36+.05*(i%3),.12,.2*Math.cos(i*2.4),-.3*Math.sin(i*2.4)])])
  ],[ // ... and those of the stones: upright grass, grass the wind has laid over, and tall thin straws.
    join(blades(9,straw,i=>[.17*Math.sin(i*2.4)*(1+i%2),.42+.08*(i%4),.13*Math.cos(i*2.4),.35*Math.cos(i*2.4),-.42*Math.sin(i*2.4)])),
    join(blades(9,straw,i=>[.16*Math.sin(i*2.4),.4+.07*(i%4),.16*Math.cos(i*2.4),.25*Math.cos(i*2.4),-.75-.05*(i%5)])),
    join(blades(6,['#bcae85','#c9b98c','#8d8466'],i=>[.14*Math.sin(i*2.6),.6+.04*(i%3),.1*Math.cos(i*2.6),.16*Math.cos(i*2.6),-.2*Math.sin(i*2.6)]))
  ]];
  // A log to sit on, snow brushed off one end. The shade at its foot sets it on the ground.
  GEO.log=join([[rod,'#7a4f38',0,.14,0,.14,1.5,.14,0,0,Math.PI/2],...[-1,1].map(d=>[rod,'#d3a069',d*.755,.14,0,.115,.02,.115,0,0,Math.PI/2]),
    [peb,white,.28,.245,-.03,.42,.045,.1],[box,'#8b93ab',.03,.012,.1,1.46,.02,.24]]);
  // Duckboards over a frozen brook: low enough to walk on, and every attack warning is painted
  // above them.
  GEO.boards=join([
    ...[-2.7,-.95,.8,2.6].map((z,i)=>[box,'#4a3029',.04*(i%3),.015,z,1.62,.05,.22,0,.07*(i%2)]),
    ...[[-1.8,-.31,1.9,.03],[-1.75,.3,1.85,-.02],[.0,-.36,1.6,-.03],[.1,.27,1.75,.03],[1.75,-.27,1.75,.02],[1.85,.36,1.6,-.04]]
      .flatMap(([z,x,l,a],i)=>[[box,i%2?'#a08c7c':'#b09b88',x,.03,z,.46,.08,l,0,a],[box,'#75624f',x+.05,.03,z+.1,.03,.084,l*.7,0,a]]),
    [peb,white,-.62,0,-2.75,.5,.04,.4],[peb,white,.62,0,.85,.24,.04,.7,0,.2],[peb,white,-.5,0,2.75,.6,.04,.35]]);

  // The brook comes out from under the trees on one side of the clearing and goes in under those on
  // the other. Distances are from the middle of the boards.
  const DECK={x:mid(8)-.3,z:mid(-17),turn:-.62}, WEST=-18.4, EAST=12.9;
  const bed=x=>.75*Math.sin(x*.27)+.22*Math.sin(x*.83+1), breadth=x=>.3+.62*Math.min(1,(x-WEST)/4,(EAST-x)/4)+.13*Math.sin(x*1.7);
  {
    const at=[],tint=[],c=new T.Color(),n=48;
    const row=i=>{
      const x=WEST+(EAST-WEST)*i/n,z=bed(x);
      // Both ends close to a point, so neither is a straight cut in the open snow.
      const end=Math.sqrt(Math.max(0,Math.min(1,(x-WEST)/2.6,(EAST-x)/2.6))),w=breadth(x)*end,lip=(.2+.09*Math.sin(x*2.3))*end;
      return [[-w-lip,.014,white],[-w,.02,'#d3deec'],[-w,.012,'#7f9cc4'],[-w*.55,.012,'#9dbbdb'],[w*.6,.012,'#b4cfe6'],[w,.012,'#90aed1'],[w,.02,white],[w+lip,.014,white]]
        .map(([d,y,color])=>[x,y,z+d,color]);
    };
    const face=(...p)=>p.forEach(([x,y,z,color])=>{ at.push(x,y,z); c.set(color); tint.push(c.r,c.g,c.b); });
    for(let i=0;i<n;i++) {
      const a=row(i),b=row(i+1);
      for(let k=0;k<7;k++) face(a[k],a[k+1],b[k],b[k],a[k+1],b[k+1]);
    }
    // Pale cracks in the ice.
    for(let i=0;i<9;i++) {
      const x=WEST+3+i*3.1,z=bed(x)+.3*Math.sin(i*4),l=.35+.2*Math.sin(i*3),s=.4*Math.sin(i*5);
      face([x-l,.016,z-s,'#dcebf6'],[x,.016,z+.045,'#dcebf6'],[x+l,.016,z+s,'#dcebf6']);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(at,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(at.map((_,i)=>i%3===1?1:0),3));
    g.setAttribute('color',new T.Float32BufferAttribute(tint,3));
    GEO.brook=g;
  }
  const wet=(x,z)=>{ x-=DECK.x; return x>WEST && x<EAST && Math.abs(z-DECK.z-bed(x))<breadth(x)+.3; };
  // How high the boards carry whoever is on them; the edge is a short slope.
  function deck(x,z) {
    x-=DECK.x; z-=DECK.z;
    const c=Math.cos(DECK.turn),s=Math.sin(DECK.turn);
    const out=Math.max(Math.abs(x*c-z*s)-.6,Math.abs(x*s+z*c)-2.75,0)/.4;
    return out<1?.07*(1-out*out*(3-2*out)):0;
  }

  // ---- Campfires ----
  // Four logs laid across each other, burnt black where they meet, inside a ring of uneven stones.
  const ring=Array.from({length:9},(_,i)=>{
    const a=i*.698+.25*Math.sin(i*5),s=.17+.06*Math.sin(i*3.7),r=.8+.05*Math.sin(i*7);
    return [[peb,['#5d6472','#6e7480','#525866'][i%3],r*Math.cos(a),.08,r*Math.sin(a),s*1.15,s*.85,s,i,i*2.1,0],
      ...(i%3?[]:[[peb,white,(r+.05)*Math.cos(a),.08+s*.72,(r+.05)*Math.sin(a),s*.75,s*.28,s*.6,0,i,0]])];
  }).flat();
  GEO.F=join([[peb,'#3a3035',.03,.02,.02,.6,.05,.5,0,.5,0],...ring,...[[.5,.13,0],[-.55,.2,.02],[1.5,.27,-.03],[2.5,.34,.03]].flatMap(([a,y,tilt])=>{
    const at=(d,color,w,l)=>[rod,color,d*Math.cos(a),y+d*tilt,-d*Math.sin(a),w,l,w,0,a,Math.PI/2];
    return [at(0,'#5a3524',.095,1.12),at(0,'#1f1719',.1,.52),at(.565,'#d3a069',.075,.012),at(-.565,'#d3a069',.075,.012)];
  })]);
  // The flame of every fire is one shape whose corners move: tongues that lean, stretch and break
  // off, over glowing embers, with a few sparks. [sideways, depth, width, height, start]
  const tongues=[[0,-.05,.35,1.3,0],[-.23,.08,.24,.9,2.1],[.23,.1,.23,.98,4.4],[.03,.25,.19,.62,1.2],[-.06,-.25,.23,1.04,5.3]];
  const rows=[[0,.62,'#ffe9a0'],[.16,1,'#ffd35c'],[.42,.8,'#ffa02e'],[.7,.4,'#f8661d'],[1,0,'#d8381a']],SIDES=6;
  const tongue=new T.CylinderGeometry(1,1,1,SIDES,rows.length-1,true).toNonIndexed();
  {
    const p=tongue.attributes.position,c=new T.Color(),colors=[];
    for(let i=0;i<p.count;i++) {
      const [y,r,color]=rows[Math.round((p.getY(i)+.5)*(rows.length-1))];
      p.setXYZ(i,p.getX(i)*r,y,p.getZ(i)*r); c.set(color); colors.push(c.r,c.g,c.b);
    }
    tongue.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  }
  const blaze=join([...tongues.map(()=>[tongue,'',0,0,0]),...Array.from({length:4},()=>[bead,'#ffb84a',0,0,0,.028]),
    ...[[.2,.1],[-.24,-.04],[.02,.27],[-.07,-.2],[.3,-.16]].map(([x,z],i)=>[peb,i%2?'#ff7a22':'#ffac3d',x,.09,z,.11,.06,.09,0,i,0])]);
  const still=blaze.attributes.position.array.slice(),per=tongue.attributes.position.count;
  blaze.boundingSphere=new T.Sphere(new T.Vector3(0,.7,0),1.6);
  function burn(t) {
    const p=blaze.attributes.position;
    tongues.forEach(([x,z,w,h,o],n)=>{
      const tall=h*(1+.16*Math.sin(t*7.3+o)+.1*Math.sin(t*12.7+o*3)),wide=w*(1+.08*Math.sin(t*9+o*2));
      for(let i=n*per;i<(n+1)*per;i++) {
        const y=still[i*3+1],lean=y*y*.24;
        p.setXYZ(i,x*(1-.5*y)+still[i*3]*wide+lean*Math.sin(t*5.1+o-2.4*y),.1+y*tall,
          z*(1-.5*y)+still[i*3+2]*wide+lean*Math.cos(t*4.3+o-2*y));
      }
    });
    const first=tongues.length*per,size=bead.attributes.position.count;
    for(let n=0;n<4;n++) {
      const k=(t*.55+n*.27)%1,a=n*2.2+Math.floor(t*.55+n*.27);
      for(let i=first+n*size;i<first+(n+1)*size;i++) p.setXYZ(i,still[i*3]*(1-k)+(.1+.3*k)*Math.sin(a+k*2),
        still[i*3+1]*(1-k)+.7+1.1*k,still[i*3+2]*(1-k)+(.1+.2*k)*Math.cos(a+k*2));
    }
    p.needsUpdate=true;
  }

  // ---- The rune stone: a rough slab set on end, a hollow cut for the rune ----
  const slab=new T.CylinderGeometry(.62,1,1,7,3).toNonIndexed();
  for(let i=0,p=slab.attributes.position;i<p.count;i++) {
    const y=p.getY(i),a=Math.atan2(p.getZ(i),p.getX(i)),front=p.getZ(i)>.3;
    const k=1+(front?0:.12*Math.sin(3*a+y*7));
    p.setXYZ(i,p.getX(i)*k+.1*y,y+(y>.4?.12*p.getX(i):0),front?.62:p.getZ(i)*k);
  }
  slab.computeVertexNormals();
  GEO.R=join([[slab,'#707a8b',0,1.18,0,.78,2.36,.5,0,.03,.04],[peb,'#5f697a',-.62,.22,.12,.42,.34,.36,.3,.7,0],
    [peb,'#7b8596',.66,.16,.2,.34,.26,.32,0,1.3,.2],[peb,white,.1,2.4,-.08,.46,.17,.32,0,.3,.12],
    [peb,white,-.5,.08,.42,.52,.13,.3],[mound,'#d3deec',0,0,.05,1.2,.2,.75]]);

  const add=(spots,kind,...at)=>(spots[kind]??=[]).push(at);
  // The path between the rune stone and the ice is too wide for a phone held upright to show either
  // side of it, so its landmark is the ground itself.
  function floor(spots,cx,cz) {
    if(cx===8 && cz===-17) {
      add(spots,'boards',DECK.x,DECK.z,1,DECK.turn);
      add(spots,'brook',DECK.x,DECK.z,1,0);
    }
    // A clearing has a tuft of grass here and there, but none where the elk fights.
    const zone=Land.region(cx,cz);
    if(cz>-58 && zone!=='kyla' && early(cx,cz) && Land.tile(cx,cz)==='.' && hash(cx+7,cz*3)<.13 && calm(zone,cx,cz))
      cluster(spots,'grass',mid(cx),mid(cz),1,0,cx,cz,fits);
  }
  const early=(x,z)=>x<36 && z>-73 && ['kyla','metsa','korpi'].includes(Land.region(x,z));
  // Ground that stays blocked for everybody, whatever has loaded.
  const solid=(x,z)=>early(x,z) && '#bonfH'.includes(Land.tile(x,z));
  function stone(spots,cx,cz) {
    const r=hash(cx,cz),r2=hash(cz+9,cx),r3=hash(cx+31,cz*3);
    const west=solid(cx-1,cz),east=solid(cx+1,cz),north=solid(cx,cz-1),south=solid(cx,cz+1);
    const alone=!west && !east && !north && !south;
    // Lean towards other stones, never out over open ground.
    const pull=(a,b,t)=>(t-.5)*(a && b?.9:a || b?.7:.3)+(b && !a?.3:a && !b?-.3:0);
    const x=mid(cx)+pull(west,east,r2),z=mid(cz)+pull(north,south,r3);
    const s=alone?1.08+.1*r:.72+.4*r;
    // Only a stone with more stone behind it may stand high.
    const tall=north && solid(cx,cz-2)?.85+.65*r3:.8+.24*r3;
    add(spots,r2>.52?'crag':'rock',x,z,s,r3*6.28,s*tall);
    if(!alone && r>.55 && r3>.25) {
      const side=west && !east?-1:east && !west?1:r2>.5?-1:1;
      add(spots,r2>.52?'rock':'crag',x+side*.78,z+(south?.5:-.2)*(r3-.1),.42+.2*r2,r*6.28);
    }
  }
  const shadeAt=(cx,cz)=>.84+.3*hash(cx+5,cz+17);
  function tree(spots,cx,cz,open,r,r2,elk) {
    const x=mid(cx),z=mid(cz),site=sites.get(cx+','+cz);
    // Low growth before the rune stone: it is read from there, and the camera looks over it.
    const [low]=[1,2].filter(d=>[-1,0,1].some(e=>Land.tile(cx+e,cz-d)==='R'));
    if(low) {
      if(low===2 || r>.7) add(spots,'broad',x+.7*(r2-.5),z+.5*(r-.3),.62+.2*r2,r2*6,.42+.08*r,shadeAt(cx,cz));
      else add(spots,r>.35?'rock':'crag',x+.9*(r2-.5),z+.7*(r-.35),.6+.5*r2,r2*6,.45+.4*r);
      return;
    }
    if(site) { add(spots,site,x,z,1,site==='shelter'?.9:0,1); return; }
    // Keep the silhouette over the blocked cell where there is room to walk directly behind it.
    const front=open(cx,cz-1) || open(cx-1,cz-1) || open(cx+1,cz-1);
    const edge=front || open(cx-1,cz) || open(cx+1,cz) || open(cx,cz+1);
    const shade=shadeAt(cx,cz);
    if(elk) {
      // Seen from the south, so every trunk faces the camera: low ones to look over, tall ones behind.
      if(front) add(spots,'low',x,z,.8+.35*r2,(hash(cx*3,cz+7)-.5)*.9,.86+.28*r,shade);
      else add(spots,'stout',x,z,edge?.78+.28*r2:.9+.3*r2,(r2-.5)*.9,open(cx,cz-2) || open(cx,cz-3)?.8+.14*r:edge?.79+.45*r:1.04+.6*r,shade);
    } else if(r>=.06 || !edge || Land.planted(cx,cz)) {
      // The slim ones are the same spruce drawn narrow and tall.
      const pick=hash(cx*7,cz+3),slim=pick<.33;
      // Rows would show in a dense wood, so each leans towards other trees, never towards open
      // ground, nor up to ground behind that it would then hide.
      const lean=(a,b,t)=>a && b?0:a?.55*t:b?-.55*t:1.1*(t-.5);
      let u=lean(open(cx-1,cz),open(cx+1,cz),hash(cx+13,cz*5));
      const v=lean(open(cx,cz-1) || open(cx,cz-2),open(cx,cz+1),hash(cx*3,cz+23));
      if(open(cx+Math.sign(u),cz+Math.sign(v))) u=0;
      add(spots,pick<.66?'spruce':'broad',x+u,z+v,slim?.7+.12*r2:.85+.25*r2,r2*6,(1.02+.42*r)*(slim?1.04:1),shade);
    } else add(spots,'windfall'+['',1,2,3][Math.floor(r2*4)],x,z,1,6.28*hash(cx*5,cz+3));
  }
  function camp(spots,cx,cz) {
    const x=mid(cx),z=mid(cz),r=hash(cx,cz);
    // The rested hero wakes on the south side, or on the north one where that is blocked.
    const back=solid(cx,cz+1)?1:-1;
    add(spots,'log',x+.1,z+back*1.1,1,.3*(r-.5));
    if(![-1,0,1].some(d=>sites.has((cx+d)+','+(cz+1))) && r>.4) {
      const side=Land.tile(cx+1,cz)===','?-1:1;
      add(spots,'log',x+side*1.13,z-.12,.86,Math.PI/2-side*.3);
    }
  }
  // Not on a path, and the entire approach to an encounter or rune stays empty.
  function calm(zone,a,b) {
    if(Land.ribbon(a,b) || Land.sites.some(s=>Math.hypot(s.x-a,s.z-b)<2.5)) return false;
    for(let i=a-2;i<=a+2;i++) for(let j=b-2;j<=b+2;j++)
      if(Land.region(i,j)===zone && 'RwsBkF'.includes(Land.tile(i,j))) return false;
    return true;
  }
  const fits=(x,z,r)=>ElkTrail.bare(x,z,r) && !wet(x,z);
  // A few uneven plants at (x,z), spread along a (dx,dz) edge.
  function cluster(spots,kind,x,z,dx,dz,cx,cz,fits) {
    const n=1+Math.floor(3*hash(cx+3,cz*7));
    for(let i=0;i<n;i++) {
      const a=1.5*(hash(cx*5+i,cz)-.5),b=.5*(hash(cx,cz*5+i)-.35);
      const u=x+dz*a+dx*b,v=z+dx*a+dz*b,s=.7+.65*hash(cx+i,cz-i);
      if(fits(u,v,.35*s)) add(spots,kind,u,v,s,6*hash(i,cx+cz),cx+2*cz+i);
    }
  }
  const sides=[[0,1],[1,0],[-1,0],[0,-1]];
  // Forest plants belong to the tree or stone of a cell, wherever the cell's mesh was moved.
  function undergrowth(spots,cx,cz,kind) {
    const zone=Land.region(cx,cz);
    if(!early(cx,cz) || zone==='kyla' || hash(cx+11,cz+4)>.6) return;
    for(const [dx,dz] of sides) {
      const a=cx+dx,b=cz+dz;
      if(Land.region(a,b)!==zone || Land.tile(a,b)!=='.' || !calm(zone,a,b)) continue;
      cluster(spots,kind,mid(cx)+dx*1.6,mid(cz)+dz*1.6,dx,dz,cx,cz,fits);
      return;
    }
  }
  // Village plants grow by walls, fences and trees; a doorway stays clear.
  function garden(spots,cx,cz,letter) {
    if(hash(cx+11,cz+4)>.4 || AREAS.kyla.houses.some(h=>cx===h.x+1 && cz===h.z+3)) return;
    const side=sides.find(([dx,dz])=>'Hf#b'.includes(letter(cx-dx,cz-dz)));
    if(!side) return;
    const [dx,dz]=side,kind=letter(cx-dx,cz-dz)==='H'?'sprig':'grass';
    cluster(spots,kind,mid(cx)-dx*.8,mid(cz)-dz*.8,dx,dz,cx,cz,()=>true);
  }
  // All small plants of a block are one drawn shape. Which plant stands
  // where goes by the cell, so that neighbours differ, and each has its own height, width, lean and shade.
  function plants(spots) {
    const parts=[],shades=[],boxes=[],list=[];
    for(const [n,kind] of ['sprig','grass'].entries()) {
      const box=new T.Box3();
      for(const [x,z,s,a,i] of spots[kind]||[]) {
        const all=bushes[n],geo=all[(i%all.length+all.length)%all.length],q=hash(x*3.1,z),q2=hash(z*2.3,x);
        const wide=s*(.84+.34*q),tall=Math.min(.74/top(geo),s*(1.2-.42*q));
        parts.push([geo,'',x,0,z,wide,tall,wide,.24*(q2-.5),a,.24*(q-.5)]); shades.push(.84+.32*q2);
        list.push({geo,x,z,wide,tall,a});
        const r=.4*wide; box.expandByPoint(new T.Vector3(x-r,0,z-r)).expandByPoint(new T.Vector3(x+r,.6,z+r));
      }
      if(!box.isEmpty()) boxes.push(box);
    }
    delete spots.sprig; delete spots.grass;
    if(!parts.length) return null;
    const count=parts.map(([g])=>g.attributes.position.count);
    const geo=join(parts),c=geo.attributes.color;
    let at=0;
    count.forEach((n,k)=>{ for(const end=at+n;at<end;at++) c.setXYZ(at,c.getX(at)*shades[k],c.getY(at)*shades[k],c.getZ(at)*shades[k]); });
    return {geo,boxes,list};
  }
  // The footprints of a block, and of its hare, with the animal itself. One drawn shape as before.
  // The underside of a print is in the snow, so leaving it out changes nothing in the picture.
  function tracks(spots,wildlife) {
    if(!spots.prints) return null;
    if(!sole) {
      const at=GEO.prints.attributes,keep=[];
      for(let i=0;i<at.position.count;i+=3) if(at.normal.getY(i)>0) keep.push(i,i+1,i+2);
      sole=new T.BufferGeometry();
      for(const k of ['position','normal','color']) sole.setAttribute(k,new T.Float32BufferAttribute(keep.flatMap(i=>[at[k].getX(i),at[k].getY(i),at[k].getZ(i)]),3));
    }
    const box=new T.Box3();
    for(const [x,z] of spots.prints.path||[]) box.expandByPoint(new T.Vector3(x-1,0,z-1)).expandByPoint(new T.Vector3(x+1,.06,z+1));
    const parts=spots.prints.map(([x,z,s,a])=>{
      box.expandByPoint(new T.Vector3(x-s,0,z-s)).expandByPoint(new T.Vector3(x+s,.06,z+s)); return [sole,'',x,0,z,s,s,s,0,a]; });
    delete spots.prints;
    const animal=wildlife.plan(spots,box,k=>top(GEO[k]));
    if(!animal) return parts.length?{geo:join(parts),boxes:[box]}:null;
    parts.push(...animal.prints.map(p=>[wildlife.flat,'#9fb1d2',...p]),...wildlife.parts(animal));
    const geo=join(parts);
    animal.from=geo.attributes.position.count-wildlife.parts(animal).reduce((n,[g])=>n+g.attributes.position.count,0);
    return {geo,boxes:[box],animal};
  }
  let sole;
  const top=geo=>{ if(!geo.boundingBox) geo.computeBoundingBox(); return geo.boundingBox.max.y; };

  return {blaze,burn,plants,tracks,canopies,targets,sites,house,stone,tree,camp,undergrowth,garden,floor,add,
    wet,deck,small:['log','boards','brook','skirt','drift'],
    // How deep a strip is drawn at once, in metres. A block is 30: light things take all of it.
    depth:kind=>['log','boards','brook','prints','rock','crag',...Object.keys(LANDMARKS)].includes(kind)?30:kind==='spruce' || kind==='broad'?15:14};
}
