'use strict';

function battleTeam(engine) {
  const { work } = engine;
  const team = new Uint8Array(work.buffer,work.byteOffset+0x24284,600).slice();
  TaivalBlocks.party(team,0,work.getUint8(0x24029));
  return team;
}

async function linkBattle(home,side,language) {
  const bytes = view => new Uint8Array(view.buffer,view.byteOffset,view.byteLength);
  const rom = bytes(home.rom).slice(), state = home.freeze();
  // Supply player number and count in the disposable cartridge only.
  rom.set([side,32,112,71],0xa404);
  rom.set([2,32,112,71],0xa088);
  const engine = await startEngine(rom,home.battery());
  engine.restore(state);
  const { work,internal } = engine, w = bytes(work), u = bytes(internal);
  const team = battleTeam(engine);
  const read = TaivalBlocks.stream(), inbox = [], outbox = [];
  let sent = 0, queued = 0, final = false, ending = false, outcome;

  function name(slot,kind) {
    const p = (language==='fi' ? 0x244388 : 0x245ee0)+11*kind;
    slot.set(rom.subarray(p,p+10));
  }

  function identify(block,owner) {
    for (let p=0;p<block.length;p+=100) {
      const slot = block.subarray(p,p+100);
      if (slot[19]) name(slot.subarray(8),TaivalBlocks.member(slot,owner).kind);
    }
  }

  identify(team,side);
  w.set(team,0x24284);
  w.fill(0,0x2273c,0x22774);
  for (let i=0;i<2;i++) {
    const p = 0x2273c+28*i;
    w[p] = 4;
    w[p+4] = i+1;
    w[p+8] = 187+i;
    w[p+9] = 255;
    w[p+20] = 17;
    w[p+21] = 34;
    w[p+24] = i;
    w[p+26] = 2;
  }
  internal.setUint32(0x3f80,0,true);
  u[0x3f3c] = u[0x3ebc] = u[0x3ebd] = u[0xe10] = 0;
  u[0x3f64] = 1;
  u[0x3f20] = 8;
  u[0x502c] = side;
  w[0x23e8a] = 0;
  work.setUint32(0x22b4c,10,true);
  work.setUint16(0x386ae,0x800,true);
  internal.setUint32(0x30f4,0x800fd9d,true);

  function receive(owner,first,blocks) {
    if (!Array.isArray(blocks) || !blocks.length || blocks.length>16 || inbox.length+blocks.length>64) throw Error('queue');
    for (const [i,encoded] of blocks.entries()) {
      const n = first+i, { b } = read(owner,n,encoded);
      if (n>1 && n<=4) identify(b,owner);
      if (n>4 && b[0]===1 && b[8]===29) name(b.subarray(60),b[12]+256*b[13]);
      if (n>4 && !b[0] && b[8]===16 && b[10]===5 && !b[11]) ending = true;
      inbox.push({ owner,b,n });
    }
  }

  function tick(key,draw) {
    if (outcome) return;
    while (inbox.length) {
      const { owner,b,n } = inbox[0];
      if (u[0x3ebc+owner]) break;
      w.set(b,0x22118+owner*256);
      u[0x3ebc+owner] = 1;
      inbox.shift();
      if (n>4 && !b[0] && b[8]===55) final = true;
    }
    engine.tick(ending ? 'a' : key,draw);
    if (u[0xe10]) {
      const size = internal.getUint16(0xe0a,true);
      if (size>256 || internal.getUint32(0xe0c,true)!==0x02022618 || outbox.length>=64) throw Error('send');
      const block = w.slice(0x22618,0x22618+size);
      outbox.push(TaivalBlocks.clean(side,++queued,block));
      u[0xe10] = 0;
      internal.setUint32(0x3f80,0,true);
    }
    const result = w[0x23e8a];
    if (final && result>=1 && result<=3) outcome = side && result!==3 ? 3-result : result;
  }

  function flush(send) {
    if (outbox.length) {
      const batch = outbox.splice(0,3);
      send('data',sent+1,batch);
      sent += batch.length;
    } else if (outcome) send('result',outcome);
  }
  return { engine, reader:gameReader(engine,language,side), tick,receive,flush,
    get ending() { return ending; }, get done() { return !!outcome; } };
}
