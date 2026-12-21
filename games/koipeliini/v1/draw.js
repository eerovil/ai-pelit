const canvas = document.querySelector('canvas');
const c = canvas.getContext('2d');
const ink = '#142f37';
function box(x,y,w,h,color) {
  c.fillStyle=color;
  c.fillRect(x,y,w,h);
}
function dot(x,y,r,color) {
  c.fillStyle=color;
  c.beginPath();
  c.arc(x,y,r,0,Math.PI*2);
  c.fill();
}
function path(color,...points) {
  c.fillStyle=color;
  c.beginPath();
  for(let i=0;i<points.length;i+=2) c.lineTo(points[i],points[i+1]);
  c.fill();
}
function stroke(color,width,...points) {
  c.beginPath();
  c.lineCap=c.lineJoin='round';
  c.strokeStyle=color;
  c.lineWidth=width;
  for(let i=0;i<points.length;i+=2) c.lineTo(points[i],points[i+1]);
  c.stroke();
}
function pine(x,y,h,color) {
  box(x-h*.017,y-h*.45,h*.034,h*.45,color);
  for(let j=0;j<4;j++) {
    const top=y-h+j*.15*h, radius=h*(.09+j*.035);
    path(color,x,top,x-radius,top+h*.39,x,top+h*.35,x+radius,top+h*.39);
  }
}
function trail(w,h,ground,u,origin,s) {
  const sky=c.createLinearGradient(0,0,0,ground*.75);
  sky.addColorStop(0,'#83cfce');
  sky.addColorStop(.54,'#ffe9a7');
  sky.addColorStop(1,'#ffb078');
  box(0,0,w,h,sky);
  const sunX=w*.74, sunY=ground*.45;
  for (const r of [1.65,1.3,1]) dot(sunX,sunY,u*.33*r,r===1?'#fff9cf':'#fff6bb55');
  for(let i=0;i<3;i++) {
    const x=w*.18+i*19, y=ground*.41-Math.sin(i*3)*15;
    stroke('#754c3a',1.6,x-5,y-3,x,y,x+5,y-4);
  }
  const lake=ground-u*.69;
  for(let layer=0;layer<2;layer++) {
    const color=layer?'#508482':'#9cad8c';
    const spacing=u*.09, scroll=s.x*u*(.04+layer*.05);
    for(let i=Math.floor(scroll/spacing)-1;i*spacing<w+scroll+spacing;i++){
      const x=i*spacing-scroll;
      const hill=u*(.17+.12*Math.cos(i*.21+layer*2)+.18*(1-layer));
      box(x,lake-hill,spacing+1,hill+2,color);
      pine(x,lake-hill+4,u*(.08+.12*Math.abs(Math.sin(i*36))),color);
    }
  }
  box(0,lake,w,u*.7,'#77c3bc');
  for(let i=0;i<20;i++) {
    box(sunX+Math.cos(i*17)*u*.2-u*.18,lake+u*.026*i,u*(.2+.22*Math.sin(i)),2,'#ffecab');
    box((i*73)%w,lake+i*u*.022,u*.24,1,'#e1efd1');
  }
  for(let i=Math.floor(s.x*.4)-3;i<s.x*.4+w/u+3;i++){
    const x=(i-s.x*.4)*u*1.25;
    c.globalAlpha=Math.min(1,Math.max(0,(Math.abs(x-origin)/u-.64)*3));
    pine(x,ground-.17*u,u*(1.55+.86*Math.sin(i*15+2)),'#28615a');
    pine(x+.23*u,ground-.12*u,u*(1.12+.48*Math.sin(i*19)),'#194648');
    c.globalAlpha=1;
  }
  box(0,ground-u*.16,w,h,'#527843');
  const start=origin-s.x*u;
  for(let i=Math.floor(-start/u*5)-2;i<(w-start)/u*5+2;i++){
    const x=start+i*u/5;
    dot(x,ground-u*.12,u*(.14+.09*Math.sin(i*99)),i%2?'#759448':'#9eb24e');
    dot(x,ground-u*.18,u*.023,'#ffda79');
  }
  box(0,ground-.07*u,w,h,'#e9b474');
  box(0,ground+.12*u,w,h,'#b16b43');
  box(0,ground+.19*u,w,h,'#734739');
  for(let i=Math.floor(-start/u*7);i<(w-start)/u*7;i++){
    const x=start+i*u/7;
    box(x,ground+u*.07*Math.sin(i*33),u*.05,2,'#b67b50');
    dot(x,ground+u*(.29+.08*Math.sin(i)),u*.04,'#573a33');
  }
  for(let i=0;i<=20;i++){
    const x=start+i*u;
    if(x < -40 || x>w+40) continue;
    box(x,ground+.02*u,3,.08*u,'#fff1c1');
    if(i===20) {
      box(x,ground-1.95*u,5,2*u,ink);
      for(let j=0;j<6;j++)for(let k=0;k<3;k++)
        box(x+j*u*.09,ground-(1.95-k*.09)*u,u*.091,u*.091,(j+k)%2?ink:'white');
    }
    c.fillStyle='#ffdfa3';
    c.font='bold 14px system-ui';
    c.textAlign='center';
    c.fillText(i+' m',x,ground+.19*u+16);
  }
}

function athlete(s) {
  const p=pose(s);
  c.save();
  c.scale(1,.13);
  dot(0,0,50,'#71362060');
  c.restore();
  c.translate(0,-100*p.height);
  function limb(side,color) {
    const l=leg(s,side);
    const x=100*l.x,y=100*l.y,kx=100*l.kx,ky=100*l.ky;
    const points=[0,0,kx,ky,x,y];
    stroke(ink,17,...points);
    stroke(color,12,...points);
    dot(kx,ky,5,'#fff3d4');
    stroke(ink,13,x,y,x+12,y);
    stroke(color,7,x,y-1,x+10,y-1);
    stroke('#fff2c2',3,x-4,y+5,x+16,y+5);
  }
  limb(1,'#ff622a');
  limb(-1,'#26c8ff');
  c.rotate(s.lean);
  const arm=s.swing*32;
  stroke(ink,12,0,-51,-arm,-28,13-arm,-18);
  dot(13-arm,-18,6,'#ffb176');
  stroke(ink,32,0,-6,0,-48);
  stroke('#168c81',26,0,-12,0,-48);
  box(-10,-41,24,19,'#fff2cb');
  c.textAlign='center';
  c.fillStyle=ink;
  c.font='900 14px system-ui';
  c.fillText('20',2,-26);
  stroke(ink,15,-9,-48,arm-9,-25,arm+10,-32);
  stroke('#ffc64d',10,-9,-48,arm-9,-25,arm+10,-32);
  dot(arm+10,-32,5,'#ffb176');
  stroke('#f45832',8,-9,-58,9,-58);
  path('#f45832',-8,-61,-39,-53-arm*.22,-32,-51,-37,-45-arm*.22,-7,-54);
  dot(0,-76,17,ink);
  dot(4,-74,13,'#ffbd80');
  dot(16,-73,4,'#ff975c');
  dot(10,-76,2.4,ink);
  dot(-9,-74,5,'#ffac6f');
  dot(10,-67,2.5,ink);
  dot(-3,-85,14,'#f3522e');
  stroke('#ffce4d',7,-16,-81,14,-81);
  dot(-10,-99,6,'#ffce4d');
}
function draw(s) {
  const w=canvas.clientWidth,h=canvas.clientHeight;
  const scale=Math.min(devicePixelRatio,2);
  if(canvas.width!==Math.round(w*scale)||canvas.height!==Math.round(h*scale)){
    canvas.width=Math.round(w*scale);
    canvas.height=Math.round(h*scale);
  }
  c.setTransform(scale,0,0,scale,0,0);
  const wide=w>h && h<=520;
  const u=Math.min(w*.31,h*(wide?.246:.265));
  const ground=h*(wide?.81:.85),origin=w*(wide?.48:.42);
  trail(w,h,ground,u,origin,s);
  c.save();
  c.translate(origin,ground);
  c.scale(u/100,u/100);
  athlete(s);
  c.restore();
}
