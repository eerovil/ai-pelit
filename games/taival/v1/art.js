'use strict';

function phoneArt(engine, table, canvas) {
  const { work, rom, video, internal } = engine;
  const ctx = canvas.getContext('2d');
  const byte = p => work.getUint8(p);
  const half = p => work.getUint16(p,true);
  const ptr = p => rom.getUint32(p,true)-0x8000000;
  const pictures = new Map(), tiles = new Map(), tracks = new Map();
  let layout, width, height, sets, border, bw, bh;

  function unpack(start, length) {
    const data = new DataView(new ArrayBuffer(length));
    if (rom.getUint32(start,true) !== length*256+16) throw Error('image');
    let p = start+4, n = 0;
    while (n < length) {
      const flags = rom.getUint8(p++);
      for (let bit = 128; bit && n < length; bit >>= 1) {
        if (!(bit & flags)) data.setUint8(n++,rom.getUint8(p++));
        else {
          const pair = rom.getUint16(p);
          p += 2;
          let from = n-1-(pair&4095);
          for (let count = 3+(pair>>12); count; count--) data.setUint8(n++, data.getUint8(from++));
        }
      }
    }
    return data;
  }

  function bitmap(w,h,paint) {
    const image = document.createElement('canvas');
    image.width = w;
    image.height = h;
    const context = image.getContext('2d'), pixels = context.createImageData(w,h);
    paint((x,y,color) => {
      const k = (y*w+x)*4;
      for (let i=0; i<3; i++) pixels.data[k+i] = ((color >> (i*5)) & 31)*255/31;
      pixels.data[k+3] = 255;
    });
    context.putImageData(pixels,0,0);
    return image;
  }

  function block(dot, source, start, colors, palette, x, y, flip, solid = false) {
    for (let j=0; j<8; j++) for (let i=0; i<8; i++) {
      const packed = source.getUint8(start+4*j+(i>>1));
      const index = (i&1) ? packed>>4 : packed&15;
      if (solid || index) dot(x+(flip&1 ? 7-i : i), y+(flip&2 ? 7-j : j),
        colors.getUint16(palette+2*index,true));
    }
  }

  function creature(id, back = false) {
    if (!id || id > 411) throw Error('species');
    const key = id + (back ? 512 : 0);
    if (!pictures.has(key)) {
      const sheet = unpack(ptr((back ? table.back : table.front)-0x8000000+8*id),2048);
      const palette = unpack(ptr(table.palette-0x8000000+8*id),32);
      pictures.set(key,bitmap(64,64,dot => {
        for (let i=0; i<64; i++) block(dot,sheet,32*i,palette,0,i%8*8,i&56,0);
      }));
    }
    return pictures.get(key);
  }

  function actor(id) {
    if (id >= 64) throw Error('sprite');
    const p = 0x2063c+68*id, attr = half(p+4);
    const shape = byte(p+1)>>6, size = byte(p+3)>>6;
    const [w,h] = [
      [[8,8],[16,16],[32,32],[64,64]],
      [[16,8],[32,8],[32,16],[64,32]],
      [[8,16],[8,32],[16,32],[32,64]],
    ][shape][size];
    const flip = byte(p+63)&3;
    return bitmap(w,h,dot => {
      let offset = 65536+(attr&1023)*32;
      for (let y=0; y<h; y+=8) for (let x=0; x<w; x+=8) {
        block(dot,video,offset,work,0x373f8+32*(attr>>12),flip&1 ? w-x-8 : x,flip&2 ? h-y-8 : y,flip);
        offset += 32;
      }
    });
  }

  function tile(id) {
    if (!tiles.has(id)) {
      const set = sets[Number(id>=640)], local = id >= 640 ? id-640 : id;
      const base = ptr(set+12)+16*local;
      const layer = (rom.getUint32(ptr(set+20)+4*local,true)>>29)&3;
      const draw = (start,end) => bitmap(16,16,dot => {
        for (let i=start; i<end; i++) {
          const part = rom.getUint16(base+2*i,true);
          block(dot,video,(part&1023)*32,work,0x371f8+32*(part>>12),
            (i&1)*8,(i&2)*4,part>>10,i<4);
        }
      });
      tiles.set(id,layer === 1 ? [draw(0,8)] : [draw(0,4),draw(4,8)]);
    }
    return tiles.get(id);
  }

  function position(id,x,y,now) {
    let point = tracks.get(id);
    if (!point || Math.hypot(point.x-x,point.y-y)>1.5) point = { x,y,fromX:x,fromY:y,time:now };
    else if (point.x !== x || point.y !== y) {
      point = { x,y,fromX:point.x,fromY:point.y,time:now };
    }
    tracks.set(id,point);
    const t = Math.min(1,(now-point.time)/230);
    return { x:point.fromX+(x-point.fromX)*t, y:point.fromY+(y-point.fromY)*t };
  }

  function draw(scene, now, peers) {
    const next = work.getUint32(0x36dfc,true)-0x8000000;
    if (layout !== next) {
      layout = next;
      width = rom.getUint32(layout,true);
      height = rom.getUint32(layout+4,true);
      sets = [ptr(layout+16),ptr(layout+20)];
      border = ptr(layout+8);
      bw = rom.getUint8(layout+24);
      bh = rom.getUint8(layout+25);
      tiles.clear();
      tracks.clear();
    }
    const grid = internal.getUint32(0x5048,true)-0x2000000;
    if (internal.getUint32(0x5040,true) !== width+15 || !bw || !bh) throw Error('map');
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const scale = Math.max(1,Math.min(w,h)/184);
    const player = position(scene.actor,scene.x,scene.y,now);
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(scale,0,0,scale,Math.round(w/2-(player.x*16+8)*scale),
      Math.round(h*0.44-(player.y*16+8)*scale));
    const top = [], actors = [];
    const radiusX = Math.ceil(w/32/scale)+2, radiusY = Math.ceil(h*0.56/16/scale)+2;
    for (let y=scene.y-radiusY; y<=scene.y+radiusY; y++) {
      for (let x=scene.x-radiusX; x<=scene.x+radiusX; x++) {
        let id = 1023;
        if (x>=-7 && y>=-7 && x<width+8 && y<height+7) {
          id = half(grid+2*((y+7)*(width+15)+x+7))&1023;
        }
        if (id === 1023) {
          const index = (x%bw+bw)%bw + bw*((y%bh+bh)%bh);
          id = rom.getUint16(border+index*2,true)&1023;
        }
        const [ground,cover] = tile(id);
        ctx.drawImage(ground,x*16,y*16);
        if (cover) top.push([cover,x*16,y*16]);
      }
    }
    for (let i=0; i<16; i++) {
      const p = 0x36e38+i*36;
      if (!(byte(p)&1) || byte(p+1)&32) {
        tracks.delete(i);
        continue;
      }
      const point = position(i,half(p+16)-7,half(p+18)-7,now);
      actors.push({ ...point, image:actor(byte(p+4)) });
    }
    const hero = actors.find(a => a.x === player.x && a.y === player.y);
    if (hero) for (const peer of peers) actors.push({ ...peer,image:hero.image,peer:true });
    for (const {x,y,image,peer} of actors.sort((a,b)=>a.y-b.y)) {
      const left = Math.round(x*16+8-image.width/2), foot = Math.round(y*16+16);
      if (peer) {
        ctx.fillStyle = '#42edd2';
        ctx.fillRect(left+image.width/2-3,foot-image.height-5,6,3);
        ctx.globalAlpha = 0.84;
      }
      ctx.drawImage(image,left,foot-image.height);
      ctx.globalAlpha = 1;
    }
    for (const part of top) ctx.drawImage(...part);
  }
  return { draw, creature };
}
