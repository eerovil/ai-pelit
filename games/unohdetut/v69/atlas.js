'use strict';
// The atlas uses only metadata, never a chapter factory or a terrain block.
function mapCount(n) { return n?' · '+n+(n===1?' pelaaja':' pelaajaa'):''; }
function drawAtlas(main,button,g,fire,focus,zoom) {
  const h=g.heroes[0], b=h.path, here=Land.here(g), current=Land.chapter(here);
  const known=new Set(['kyla',here,...b.seen||[]]), fires=[];
  const point=(x,z)=>[x/CELL-.5,z/CELL-.5];
  const me=g.area==='maa'?point(h.x,h.z):[55,-33];
  const goal=g.area==='maa'?goalSpot(g):Chapters.loaded.get(g.chapter).target(g);
  const [gx,gz]=goal?(g.area==='maa'?point(goal.x,goal.z):goal.area==='2:sydan'?[57,-35]:[48,-52]):[];
  const target=goal && (g.area==='maa'?Land.chapter(Land.region(Math.round(gx),Math.round(gz))):current);
  const node=(parent,cls,text='')=>{
    const el=document.createElement('span');
    el.className=cls; el.textContent=text; parent.append(el);
    return el;
  };
  for(const [n,c] of Chapters.atlas) {
    const mask=parseInt(b.fires.slice(2*n-2,2*n),16);
    c.fires?.forEach((id,i)=>{
      if(!(mask & (1<<i))) return;
      const [area,x,z]=id.split('/');
      known.add(area);
      const [u,v]=Land.origins[area]||[50,-37];
      fires.push({id,n,x:u+(+x),z:v+(+z),area});
    });
  }
  const visible=(n,c)=>Object.keys(c.land).some(k=>known.has(Chapters.id(n,k)));
  main.className='atlas';
  const bar=node(main,'mapBar');
  button(bar,'zoom','− Alueet',!!focus,()=>zoom(0));
  function locate(n,pin) {
    zoom(n);
    // The button handler rebuilds the sheet after this callback returns.
    queueMicrotask(()=>main.querySelector(pin)?.scrollIntoView({block:'center',inline:'center'}));
  }
  button(bar,'home','● Minä',true,()=>locate(current,'.you'));
  if(goal) button(bar,'goal','◆ Tarina',true,()=>locate(target,'.goal'));
  const pane=node(main,'mapPane');
  const anchors={kyla:[9,1.3],metsa:[-1,-14],korpi:[7,-52],
    '2:saari':[51,-19],'2:selka':[51,-49],'2:sydan':[55,-33]};
  const traces=ctx=>{
    for(const [letter,r,...path] of Land.paths) {
      ctx.beginPath();
      for(let i=0;i<path.length;i+=2) {
        const [u,v]=path.slice(i,i+2);
        if(i && known.has(Land.region(u,v)) && known.has(Land.region(path[i-2],path[i-1]))) {
          ctx.moveTo(path[i-2],path[i-1]);ctx.lineTo(u,v);
        }
      }
      ctx.strokeStyle=letter==='='?'#a0d4da':letter===','?'#ffe5a7':'#bd9057';
      ctx.lineWidth=letter==='='?r*1.5:letter===','?.42:.8; ctx.stroke();
    }
  };
  if(!focus) {
    const miniature=document.createElement('canvas');
    miniature.width=408; miniature.height=392;
    pane.append(miniature);
    const ctx=miniature.getContext('2d');
    ctx.scale(4,4);ctx.translate(28,75);
    drawTerrainMap(ctx,known,traces);
    const dot=([u,v],ink,r)=>{
      ctx.beginPath();ctx.arc(u,v,r,0,Math.PI*2);ctx.fillStyle=ink;ctx.fill();
    };
    for(const f of fires) if(f.n<=2) dot([f.x,f.z],'#ff8234',1.6);
    if(target<=2) dot([gx,gz],'#ffdc44',2.4);
    if(current<=2) dot(me,'#65fff5',2);

    pane.classList.add('regions');
    for(const [n,c] of Chapters.atlas) {
      const name=c.name||'Luku '+n;
      const el=button(pane,'region'+n,(n===current?'● ':'')+(n===target?'◆ ':'')+
        (visible(n,c)?name:'Alue '+n)+'  ＋',true,()=>zoom(n));
      el.className='region';
    }
    return 'Valitse alue.';
  }
  const sheet=node(pane,'sheet');
  const first=focus<=2;
  const plots=Object.values(Chapters.atlas.get(focus).land);
  const ox=Math.min(...plots.map(p=>p[0])),oz=Math.min(...plots.map(p=>p[1]));
  const w=Math.max(...plots.map(([u,,a=20])=>u+a))-ox;
  const d=Math.max(...plots.map(([,v,,r=20])=>v+r))-oz;
  const left=first?-28:ox-10, top=first?-75:oz-10;
  const x=v=>(v-left)*9, y=v=>(v-top)*9;
  const place=(el,u,v)=>Object.assign(el.style,{left:x(u)+'px',top:y(v)+'px'});
  const canvas=document.createElement('canvas');
  canvas.width=first?918:(w+20)*9; canvas.height=first?882:(d+20)*9;
  sheet.append(canvas);
  const ctx=canvas.getContext('2d');
  ctx.lineCap=ctx.lineJoin='round';
  const pin=(cls,str,u,v)=>{
    const el=node(sheet,'pin '+cls,str);
    place(el,u,v);
    return el;
  };
  const inView=n=>first?n<=2:n===focus;
  if(first) {
    ctx.save();ctx.translate(x(0),y(0));ctx.scale(9,9);
    drawTerrainMap(ctx,known,traces);
    ctx.restore();
  }
  for(const [n,c] of Chapters.atlas) if(inView(n)) {
    const names=c.names||Object.fromEntries(Object.keys(c.land).map(k=>[k,k]));
    for(const [key,name] of Object.entries(names)) {
      const id=Chapters.id(n,key),seen=known.has(id);
      const [px,pz,pw,ph]=c.land[key]||[];
      const [u,v]=anchors[id]||[px+pw/2,pz+ph/2];
      if(!first) {
        ctx.fillStyle=seen?'#38765d':'#455966';
        ctx.fillRect(x(px),y(pz),pw*9,ph*9);
        if(seen && AREAS[id]) AREAS[id].map.forEach((row,j)=>{
          [...row].forEach((letter,i)=>{
            ctx.fillStyle=letter==='~'?'#10213b':letter==='o'?'#35314e':
              letter==='='?'#9ad4e3':letter===','?'#c29798':'#536e94';
            ctx.fillRect(x(px+i),y(pz+j),9,9);
          });
        });
      }
      const label=pin('placeName'+(seen?'':' mist'),seen?name:'Tutkimatta',u,id==='kyla'?v:v-2);
      node(label,'count',mapCount(g.population?.[id])).dataset.count=id;
    }
    if(n>(g.chapter||1) || !visible(n,c) || !Chapters.loaded.has(n)) continue;
    if(n===9 && (g.chapter>9 || g.q)) Chapters.get(n).paths.forEach((p,i)=>{
      const t=Chapters.get(n).next(g,i),s=t||p.targets[0];
      const [u,v]=Land.origins[s.area];
      const hint=p.name+' · '+(t?p.stake+' · '+p.iron+' rautaa':'Valmis');
      const el=button(sheet,'thread'+i,t?'!':'✓',true,()=>{
        main.parentElement.querySelector('footer').textContent=hint;
      });
      el.className='pin errands';
      el.setAttribute('aria-label',hint);
      place(el,u+s.x-.5,v+s.z-.5);
    });
    for(const e of Saga.tasks(n)) {
      const j=Saga.job(e,b,h.lvl);
      if(j.q===4) continue;
      const t=j.target||e.giver;
      if(!t || !Saga.reachable(g,t)) continue;
      const [u,v]=Land.origins[t.area]||[50,-37];
      const el=button(sheet,'errands'+j.i,j.q===3?'✓':j.doing?'➤':j.round?'↻':'!',true,()=>{
        main.parentElement.querySelector('footer').textContent=e.name+' · '+j.text;
      });
      el.className='pin errands';
      el.setAttribute('aria-label',e.name+' · '+j.text);
      place(el,u+t.x-.5,v+t.z-.5);
    }
  }
  if(first) for(const s of Land.sites) if(b.finds?.includes(s.id))
    pin('find',s.kind==='stranger' && !b.finds.includes('song')?'! Aava':'✦',s.x,s.z);
  for(const f of fires) if(inView(f.n)) {
    const el=button(sheet,'travel:'+f.id,'🔥',!!fire && f.id!==fire);
    el.className='pin flame';
    const local=f.area.split(':').pop();
    el.setAttribute('aria-label','Nuotio · '+(Chapters.atlas.get(f.n).names?.[local]||local));
    place(el,f.x,f.z);
  }
  if(goal && inView(target)) pin('goal','◆',gx,gz);
  if(inView(current)) {
    const dot=pin('you','●',...me);
    // Keep the offset chosen below for nearby labels while the hero moves.
    let x0=h.x,z0=h.z;
    dot.follow=hero=>{
      if(g.area!=='maa' || hero.x===x0 && hero.z===z0) return;
      x0=hero.x; z0=hero.z;
      const [u,v]=point(x0,z0);
      dot.style.translate=(u-me[0])*9+'px '+(v-me[1])*9+'px';
    };
  }
  // Preserve travel targets. Move colliding labels to the nearest free space
  // and draw a leader back to the actual position for displaced markers.
  const occupied=[];
  for(const cls of ['flame','you','goal','find','placeName','errands']) for(const el of sheet.querySelectorAll('.'+cls)) {
    const rect=el.getBoundingClientRect(), parent=sheet.getBoundingClientRect();
    const cx=rect.left-parent.left+rect.width/2, cy=rect.top-parent.top+rect.height/2;
    const rx=rect.width/2+3, ry=rect.height/2+3;
    for(let i=0;i<200;i++) {
      const angle=i*Math.PI/4, distance=Math.ceil(i/8)*10;
      const u=clamp(cx+Math.cos(angle)*distance,rx,canvas.width-rx);
      const v=clamp(cy+Math.sin(angle)*distance,ry,canvas.height-ry);
      if(occupied.some(o=>Math.abs(u-o.u)<rx+o.rx && Math.abs(v-o.v)<ry+o.ry)) continue;
      occupied.push({u,v,rx,ry});
      if(distance) {
        ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(u,v);
        ctx.strokeStyle='#ffeabe';ctx.lineWidth=1.5;ctx.stroke();
      }
      el.style.left=u+'px';el.style.top=v+'px';
      break;
    }
  }
  const center=focus===current?me:focus===target?[gx,gz]:focus===2?[50,-28]:[ox+w/2,oz+d/2];
  pane.scrollLeft=x(center[0])-pane.clientWidth/2;
  pane.scrollTop=y(center[1])-pane.clientHeight/2;
  return (fire?'🔥 Valitse nuotio':'🔥 Matka nuotiolta')+'   ·   ! Sivutehtävät';
}
