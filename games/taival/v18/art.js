'use strict';

function phoneArt(engine, table, canvas) {
  const { work, rom, video, internal } = engine;
  const ctx = canvas.getContext('2d',{willReadFrequently:true});
  const byte = p => work.getUint8(p);
  const half = p => work.getUint16(p,true);
  const ptr = p => rom.getUint32(p,true)-0x8000000;
  const beside = matchMedia('(orientation:landscape) and (max-height:520px)'); // the card is beside the player, not below
  const pictures = new Map(), tiles = new Map(), tracks = new Map();
  const labels = [];
  let cells, layers, background, sample = 0, sprites = [], layout, width, height, sets, border, bw, bh;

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

  // The original's window frame for the page's buttons and windows, and the same with a yellow middle for a held button.
  function dress() {
    const start = table.frame-0x8000000, colors = table.frameColors-0x8000000;
    const middle = rom.getUint16(colors+2*(rom.getUint8(start+4*32)&15),true), sun = 31|26<<5|13<<10;
    for (const [name,fill] of [['--frame',middle],['--held',sun]]) {
      const image = bitmap(24,24,dot => {
        const paint = (x,y,color) => dot(x,y,color === middle ? fill : color);
        for (let i=0; i<9; i++) block(paint,rom,start+32*i,rom,colors,i%3*8,Math.floor(i/3)*8,0);
      });
      document.body.style.setProperty(name,`url(${image.toDataURL()})`);
    }
    // Every dot of the frame covers a whole number of the phone's own.
    document.body.style.setProperty('--dot',Math.max(1,Math.round(1.67*devicePixelRatio))/devicePixelRatio+'px');
  }

  function creature(id) {
    if (!id || id > 412) throw Error('species');
    if (!pictures.has(id)) {
      const sheet = unpack(ptr(table.front-0x8000000+8*id),2048);
      const palette = unpack(ptr(table.palette-0x8000000+8*id),32);
      pictures.set(id,bitmap(64,64,dot => {
        for (let i=0; i<64; i++) block(dot,sheet,32*i,palette,0,i%8*8,i&56,0);
      }));
    }
    return pictures.get(id);
  }

  function actor(id,face,frame = Math.min(face,3)-1, palette = 0x373f8) {
    if (id >= 64) throw Error('sprite');
    const p = 0x2063c+68*id, attr = half(p+4);
    const shape = byte(p+1)>>6, size = byte(p+3)>>6;
    const [w,h] = [
      [[8,8],[16,16],[32,32],[64,64]],
      [[16,8],[32,8],[32,16],[64,32]],
      [[8,16],[8,32],[16,32],[32,64]],
    ][shape][size];
    const flip = face ? Number(face===4) : (byte(p+3)>>4)&3;
    let offset = 65536+(attr&1023)*32;
    if (face) {
      const images = work.getUint32(p+12,true)-0x8000000;
      offset = ptr(images+8*frame);
    }
    return bitmap(w,h,dot => {
      for (let y=0; y<h; y+=8) for (let x=0; x<w; x+=8) {
        block(dot,face ? rom : video,offset,work,palette+32*(attr>>12),flip&1 ? w-x-8 : x,flip&2 ? h-y-8 : y,flip);
        offset += 32;
      }
    });
  }

  const effectCodes = new Set([table.grass,table.tracks,table.impact,table.ripple,0x080826a9,0x080841d9,0x0808424d]);
  // The machine uses screen coordinates. Ground effects move with the map, including grass.
  function effects(scene,actors) {
    const signed = p => work.getInt16(p,true);
    // The map coordinates already name the next square during a step.
    const remaining = p => {
      const moved = internal.getInt32(p,true);
      return moved-16*Math.sign(moved);
    };
    for (let i=0; i<64; i++) {
      const p = 0x2063c+i*68, flags = byte(p+62);
      if ((flags&5) !== 1) continue;
      const code = work.getUint32(p+28,true);
      if (!effectCodes.has(code)) continue;
      try {
        let x = scene.x+(signed(p+32)+signed(p+36)-120)/16;
        let y = scene.y+(signed(p+34)+signed(p+38)-80)/16;
        if (code === table.grass && byte(p+53) === 255) {
          x = half(p+48)-7;
          y = half(p+50)-7;
        } else if (flags&2) {
          x += (signed(0x21bc8)+remaining(0x5060))/16;
          y += (signed(0x21bca)+remaining(0x5064))/16;
        }
        // The glow changes only the display palette.
        const image = actor(i,0,0,0x377f8);
        // A whole clump centred on the walker would hide everything but the hat.
        if (code === table.grass) image.getContext('2d').clearRect(0,0,image.width,image.height-8);
        actors.push({x,y:y+(image.height/2-8)/16,image,order:code === table.tracks ? -Infinity : y});
      } catch { /* A missing picture must not interrupt play. */ }
    }
  }

  function tile(id) {
    let entry = tiles.get(id);
    if (entry?.sample === sample) return entry;
    const set = sets[Number(id>=640)], local = id >= 640 ? id-640 : id;
    const base = ptr(set+12)+16*local;
    // Water and flowers change their dots in video memory without changing the square number.
    const words = entry?.words || new Uint32Array(64);
    let changed = !entry;
    for (let i=0; i<8; i++) {
      const start = (rom.getUint16(base+2*i,true)&1023)*32;
      for (let j=0; j<8; j++) {
        const word = video.getUint32(start+4*j,true);
        if (words[i*8+j] !== word) changed = true;
        words[i*8+j] = word;
      }
    }
    if (changed) {
      const layer = (rom.getUint32(ptr(set+20)+4*local,true)>>29)&3;
      const draw = (start,end) => bitmap(16,16,dot => {
        for (let i=start; i<end; i++) {
          const part = rom.getUint16(base+2*i,true);
          block(dot,video,(part&1023)*32,work,0x371f8+32*(part>>12),
            (i&1)*8,(i&2)*4,part>>10,i<4);
        }
      });
      entry = { words, parts:layer === 1 ? [draw(0,8)] : [draw(0,4),draw(4,8)] };
      tiles.set(id,entry);
    }
    entry.sample = sample;
    return entry;
  }

  function position(id,x,y,now) {
    let point = tracks.get(id);
    const t = point ? Math.min(1,(now-point.time)/230) : 1;
    const shown = point ? { x:point.fromX+(point.x-point.fromX)*t, y:point.fromY+(point.y-point.fromY)*t } : { x,y };
    if (point && point.x === x && point.y === y) return shown;
    const from = Math.hypot(shown.x-x,shown.y-y) > 1.5 ? { x,y } : shown;
    tracks.set(id,{ x,y,fromX:from.x,fromY:from.y,time:now });
    return from;
  }

  function draw(scene, now, peers) {
    const glide = scene.glide ?? now;
    const next = work.getUint32(0x36dfc,true)-0x8000000;
    if (layout !== next) {
      layout = next;
      width = rom.getUint32(layout,true);
      height = rom.getUint32(layout+4,true);
      sets = [ptr(layout+16),ptr(layout+20)];
      border = ptr(layout+8);
      bw = rom.getUint8(layout+24);
      bh = rom.getUint8(layout+25);
      cells = new Array((width+15)*(height+14));
      layers = null;
      sample = 0;
      tiles.clear();
      tracks.clear();
    }
    const grid = internal.getUint32(0x5048,true)-0x2000000;
    if (internal.getUint32(0x5040,true) !== width+15 || !bw || !bh) throw Error('map');
    const ratio = Math.max(1,Math.min(canvas.clientWidth,canvas.clientHeight)/184);
    const w = Math.ceil(canvas.clientWidth/ratio), h = Math.ceil(canvas.clientHeight/ratio);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const scale = Math.max(1,Math.min(w,h)/184);
    const player = scene.point || position(scene.actor,scene.x,scene.y,glide);
    if (scene.point) tracks.set(scene.actor,{ ...player,fromX:player.x,fromY:player.y,time:glide });
    ctx.imageSmoothingEnabled = false;
    const [across,down] = beside.matches ? [0.27,0.5] : [0.5,0.36]; // where on the screen the player stands
    ctx.setTransform(scale,0,0,scale,Math.round(w*across-(player.x*16+8)*scale),
      Math.round(h*down-(player.y*16+8)*scale));
    if (!layers) {
      layers = [0,1].map(() => {
        const surface = document.createElement('canvas');
        surface.width = (width+15)*16;
        surface.height = (height+14)*16;
        return surface.getContext('2d',{willReadFrequently:true});
      });
      const pattern = document.createElement('canvas');
      pattern.width = bw*16;
      pattern.height = bh*16;
      const brush = pattern.getContext('2d');
      for (let i=0; i<bw*bh; i++) {
        const id = rom.getUint16(border+i*2,true)&1023;
        for (const part of tile(id).parts) brush.drawImage(part,i%bw*16,Math.floor(i/bw)*16);
      }
      background = ctx.createPattern(pattern,'repeat');
    }
    function paint(x,y,[ground,cover]) {
      const left = (x+7)*16, top = (y+7)*16;
      layers[0].drawImage(ground,left,top);
      layers[1].clearRect(left,top,16,16);
      if (cover) layers[1].drawImage(cover,left,top);
    }
    if (now >= sample) {
      sample = now+100;
      // Only what is in view and a little around it: a whole large map at once stops a phone for a second.
      const reach = (at,share,size,limit) => {
        const first = Math.floor(at-share*size/scale/16)-3;
        return [Math.max(-7,first),Math.min(limit,first+Math.ceil(size/scale/16)+7)];
      };
      const [left,right] = reach(player.x,across,w,width+8), [top,bottom] = reach(player.y,down,h,height+7);
      for (let y=top; y<bottom; y++) for (let x=left; x<right; x++) {
        const index = (y+7)*(width+15)+x+7;
        const id = half(grid+2*index)&1023;
        if (id === 1023) continue;
        const entry = tile(id);
        if (cells[index] !== entry) {
          paint(x,y,entry.parts);
          cells[index] = entry;
        }
      }
      sprites = [];
      for (let i=0; i<16; i++) {
        const p = 0x36e38+i*36;
        if (!(byte(p)&1) || byte(p+1)&32) {
          tracks.delete(i);
          continue;
        }
        sprites.push({ i, image:actor(byte(p+4)) });
      }
    }
    ctx.fillStyle = background;
    ctx.fillRect(-w,-h,width*16+2*w,height*16+2*h);
    ctx.drawImage(layers[0].canvas,-112,-112);
    const hero = sprites.find(a => a.i === scene.actor);
    const pose = (face,frame) => (hero.poses ??= {})[face+'/'+frame] ??= actor(byte(0x36e38+36*hero.i+4),face,frame);
    const actors = sprites.map(sprite => {
      const { i, image } = sprite, p = 0x36e38+i*36;
      if (sprite !== hero || !scene.point) return { ...position(i,half(p+16)-7,half(p+18)-7,glide),image };
      return { ...player,image:player.face ? pose(player.face,player.frame) : image };
    });
    if (hero) for (const peer of peers) actors.push({ ...peer,image:pose(peer.face),peer:true });
    effects(scene,actors);
    for (const {x,y,image,peer} of actors.sort((a,b)=>(a.order ?? a.y)-(b.order ?? b.y))) {
      const left = Math.round(x*16+8-image.width/2), foot = Math.round(y*16+16);
      if (peer) {
        ctx.fillStyle = '#42edd2';
        ctx.fillRect(left+image.width/2-3,foot-image.height-5,6,3);
        ctx.globalAlpha = 0.84;
      }
      ctx.drawImage(image,left,foot-image.height);
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(layers[1].canvas,-112,-112);
    // A dark cave shows only this many dots around the player until a move lights it.
    const dark = byte(internal.getUint32(0x5008,true)-0x2000000+0x30);
    const light = dark ? [72,56,40][dark-1] ?? 24 : Infinity;
    if (dark) {
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.rect(-w,-h,width*16+2*w,height*16+2*h);
      ctx.arc(player.x*16+8,player.y*16+8,light,0,2*Math.PI);
      ctx.fill('evenodd');
    }
    const named = actors.filter(a => (a.name || a.ready) && Math.hypot(a.x-player.x,a.y-player.y)*16 < light);
    while (labels.length < named.length) labels.push(document.getElementById('names').appendChild(document.createElement('span')));
    const { e, f } = ctx.getTransform(), size = canvas.clientWidth/w;
    for (const [i,label] of labels.entries()) {
      label.hidden = i >= named.length;
      if (label.hidden) continue;
      const { x, y, image, name } = named[i];
      label.peer = named[i];
      label.classList.toggle("available",!!named[i].ready);
      label.height = image.height*scale*size;
      const title = named[i].ready ? "⚔ "+(name || named[i].id) : name;
      if (label.textContent !== title) label.textContent = title;
      label.style.transform = `translate(${(e+(x*16+8)*scale)*size}px,${(f+(y*16+9-image.height)*scale)*size}px) translate(-50%,-100%)`;
    }
  }
  return { draw, creature, dress };
}
