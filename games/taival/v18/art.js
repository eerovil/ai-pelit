'use strict';

function phoneArt(engine, table, canvas) {
  const { work, rom, video, internal } = engine;
  const ctx = canvas.getContext('2d',{willReadFrequently:true});
  const byte = p => work.getUint8(p);
  const half = p => work.getUint16(p,true);
  const ptr = p => rom.getUint32(p,true)-0x8000000;
  const beside = matchMedia('(orientation:landscape) and (max-height:520px)'); // the card is beside the player, not below
  const pictures = new Map(), tiles = new Map(), tracks = new Map(), sheets = new Map();
  const labels = [];
  let cells, layers, cols, rows, sample = 0, sampled, sprites = [], here, areas = [];
  const origin = { x:0, y:0 }; // the present area's corner on the drawn ground, which stays when the area changes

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

  const area = (layout, joins) => ({ layout, joins, x:0, y:0,
    width:rom.getUint32(layout,true), height:rom.getUint32(layout+4,true),
    border:ptr(layout+8), squares:ptr(layout+12), main:ptr(layout+16), second:ptr(layout+20),
    bw:rom.getUint8(layout+24), bh:rom.getUint8(layout+25) });

  // The areas a screen can reach from the present one. One that cannot be read is left out.
  function surround() {
    areas = [here];
    for (const from of areas) {
      for (let i=0; i<16; i++) try {
        if (i >= rom.getUint32(from.joins,true)) break;
        const p = ptr(from.joins+4)+12*i, way = rom.getUint8(p), aside = rom.getInt32(p+4,true);
        const header = ptr(ptr(table.maps-0x8000000+4*rom.getUint8(p+8))+4*rom.getUint8(p+9));
        const next = area(ptr(header),rom.getUint32(header+12,true)-0x8000000), { width, height, second } = next;
        next.x = from.x+[NaN,aside,aside,-width,from.width][way];
        next.y = from.y+[NaN,from.height,-height,aside,aside][way];
        const near = Math.max(next.x-here.width,-next.x-width,next.y-here.height,-next.y-height) < 32;
        if (!near || !width || !height || !next.bw || !next.bh || next.main !== here.main || areas.some(a => a.layout === next.layout)) continue;
        // Reading the last ones now finds a broken address here and not in the middle of a picture.
        rom.getUint16(next.squares+2*width*height-2);
        rom.getUint16(next.border+2*next.bw*next.bh-2);
        for (const end of [ptr(second+8)+32*13,ptr(second+12)+16*384,ptr(second+20)+4*384]) rom.getUint8(end-1);
        if (second !== here.second && !sheets.has(second)) {
          const start = ptr(second+4), sheet = new Uint8Array(12288);
          sheet.set(new Uint8Array(unpack(start,Math.min(sheet.length,rom.getUint32(start,true)>>>8)).buffer));
          sheets.set(second,new DataView(sheet.buffer));
        }
        areas.push(next);
      } catch { /* drawn as border */ }
    }
    areas.sort((a,b) => a.layout-b.layout); // the same order from every area, so that a border between two stays the same
  }

  const wrap = (n,size) => (n%size+size)%size;

  // The present area comes from the running game and the others from the file. Past them all is the nearest one's border.
  function square(x, y) {
    const gap = a => Math.max(0,a.x-x,x-a.x-a.width+1,a.y-y,y-a.y-a.height+1);
    let from = gap(here) ? areas.reduce((a,b) => gap(b) < gap(a) ? b : a) : here, id = 1023;
    if (from !== here && !gap(from)) id = rom.getUint16(from.squares+2*((y-from.y)*from.width+x-from.x),true)&1023;
    else if (x >= -7 && y >= -7 && x < here.width+8 && y < here.height+7) {
      id = half(internal.getUint32(0x5048,true)-0x2000000+2*((y+7)*(here.width+15)+x+7))&1023;
      if (id !== 1023) from = here; // the game's own strip of a neighbour that was left out
    }
    if (id === 1023) id = rom.getUint16(from.border+2*(wrap(y-from.y,from.bh)*from.bw+wrap(x-from.x,from.bw)),true)&1023;
    return tile(id,from.second);
  }

  function tile(id, second) {
    const key = id < 640 ? id : second*1024+id;
    let entry = tiles.get(key);
    if (entry?.sample === sample) return entry;
    const set = id < 640 ? here.main : second, local = id%640;
    // Another area's second picture set is not in the running game's memory.
    const sheet = id >= 640 && second !== here.second && sheets.get(second);
    const dots = n => sheet && n >= 640 ? [sheet,(n-640)*32] : [video,n*32];
    const base = ptr(set+12)+16*local;
    // Water and flowers change their dots in video memory without changing the square number.
    const words = entry?.words || new Uint32Array(64);
    let changed = !entry;
    for (let i=0; i<8; i++) {
      const [source,start] = dots(rom.getUint16(base+2*i,true)&1023);
      for (let j=0; j<8; j++) {
        const word = source.getUint32(start+4*j,true);
        if (words[i*8+j] !== word) changed = true;
        words[i*8+j] = word;
      }
    }
    if (changed) {
      const layer = (rom.getUint32(ptr(set+20)+4*local,true)>>29)&3;
      const draw = (start,end) => bitmap(16,16,dot => {
        for (let i=start; i<end; i++) {
          const part = rom.getUint16(base+2*i,true), palette = part>>12;
          const colors = sheet && palette > 6 ? [rom,ptr(second+8)+32*palette] : [work,0x371f8+32*palette];
          block(dot,...dots(part&1023),...colors,(i&1)*8,(i&2)*4,part>>10,i<4);
        }
      });
      entry = { words, parts:layer === 1 ? [draw(0,8)] : [draw(0,4),draw(4,8)] };
      tiles.set(key,entry);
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
    const entered = here?.layout !== next;
    if (entered) {
      const joined = areas.find(a => a.layout === next);
      here = area(next,work.getUint32(0x36e08,true)-0x8000000);
      surround();
      tracks.clear();
      if (joined) {
        origin.x += joined.x;
        origin.y += joined.y;
        for (const [key,entry] of tiles) if (entry.sample !== sample) tiles.delete(key);
        sample = now+100; // the game may still be loading the new area's pictures
      } else {
        tiles.clear();
        sampled = null;
      }
    }
    if (internal.getUint32(0x5040,true) !== here.width+15 || !here.bw || !here.bh) throw Error('map');
    const ratio = Math.max(1,Math.min(canvas.clientWidth,canvas.clientHeight)/184);
    const [w,h] = [canvas.clientWidth,canvas.clientHeight].map(n => Math.ceil(n/ratio-1e-9)); // a rounding error would show seams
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
    const wide = Math.ceil(w/scale/16)+7, high = Math.ceil(h/scale/16)+7;
    if (cols !== wide || rows !== high) {
      cols = wide;
      rows = high;
      cells = [];
      sampled = null;
      layers = [0,1].map(() => {
        const surface = document.createElement('canvas');
        surface.width = cols*16;
        surface.height = rows*16;
        return surface.getContext('2d',{willReadFrequently:true});
      });
    }
    const spot = { x:player.x+origin.x, y:player.y+origin.y };
    const left = Math.floor(spot.x-across*w/scale/16)-3, top = Math.floor(spot.y-down*h/scale/16)-3;
    const refresh = now >= sample || !sampled || Math.max(Math.abs(spot.x-sampled.x),Math.abs(spot.y-sampled.y)) > 2;
    if (refresh) {
      sample = now+100;
      sampled = spot;
      // Only what is in view and three squares around it. The ground wraps around: a square keeps its place while in view.
      for (let y=top; y<top+rows; y++) for (let x=left; x<left+cols; x++) {
        const entry = square(x-origin.x,y-origin.y), column = wrap(x,cols), row = wrap(y,rows);
        if (cells[row*cols+column] === entry) continue;
        cells[row*cols+column] = entry;
        for (const [i,layer] of layers.entries()) {
          layer.clearRect(column*16,row*16,16,16);
          if (entry.parts[i]) layer.drawImage(entry.parts[i],column*16,row*16);
        }
      }
    }
    if (refresh || entered) {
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
    const lay = ({ canvas }) => {
      for (const y of [0,rows]) for (const x of [0,cols]) {
        ctx.drawImage(canvas,(left-wrap(left,cols)+x-origin.x)*16,(top-wrap(top,rows)+y-origin.y)*16);
      }
    };
    lay(layers[0]);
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
    lay(layers[1]);
    // A dark cave shows only this many dots around the player until a move lights it.
    const dark = byte(internal.getUint32(0x5008,true)-0x2000000+0x30);
    const light = dark ? [72,56,40][dark-1] ?? 24 : Infinity;
    if (dark) {
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.rect(player.x*16-w,player.y*16-h,2*w,2*h);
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
