'use strict';

globalThis.TaivalTrade = (() => {
  function check(ok) {
    if (!ok) throw Error('trade');
  }

  function evolution(kind,item) {
    if (item===195) return 0;
    if ([64,67,75,93].includes(kind)) return kind+1;
    return ({187:{61:186,79:199},199:{95:208,123:212},201:{117:230},218:{137:233}})[item]?.[kind] || 0;
  }

  function preview(values,national) {
    check(Array.isArray(values) && values.length===6 && values.every(Number.isSafeInteger));
    const [kind,item,level,hp,max,status] = values;
    const target = evolution(kind,item);
    check(kind>=1 && kind<=411 && (kind<252 || kind>276));
    check(national || kind<=151 && target<=151);
    check(item>=0 && item<=338 && !(item>=121 && item<=132) &&
      !(item>=52 && item<=62 || item>=87 && item<=92 || item>=112 && item<=120 ||
        item>=176 && item<=178 || item>=226 && item<=253 || item>=259 && item<=288 ||
        [72,82,99,100,101,102,105].includes(item)));
    check(level>=1 && level<=100 && max>=1 && max<=999 && hp>=0 && hp<=max);
    check(status>=0 && (status<=7 || [8,16,32,64].includes(status) || status<=0xfff && (status&255)===128));
    return target;
  }

  function inspect(record,national) {
    check(typeof record==='string' && record.length===136);
    const bytes = Uint8Array.from(atob(record),c=>c.charCodeAt(0));
    check(bytes.length===100 && bytes[18]===2 && bytes[19]===2 && bytes[85]===255);
    for (const name of [bytes.slice(8,18),bytes.slice(20,27)]) {
      check(name[0]!==255 && name.every(c=>c<247 || c===255));
    }
    const {kind} = TaivalBlocks.member(bytes.slice(),0);
    const view = new DataView(bytes.buffer);
    const word = p=>view.getUint32(p,true), half = p=>view.getUint16(p,true);
    const key = word(0)^word(4), index = word(0)%24;
    for (let p=32;p<80;p+=4) view.setUint32(p,word(p)^key,true);
    const growth = 32+12*(index<6 ? 0 : [1,1,2,3,2,3][index%6]);
    const misc = 32+12*([3,2,3,2,1,1,3,2,3,2,1,1,3,2,3,2,1,1,0,0,0,0,0,0][index]);
    check(!(bytes[misc+7]&64) && !(word(misc+8)&0xf8000000));
    check(half(growth)===kind && word(growth+4)<=1640000);
    const values = [kind,half(growth+2),bytes[84],half(86),half(88),word(80)];
    preview(values,national);
    return values;
  }

  const nonce = () => crypto.randomUUID().replaceAll('-','');
  async function commit(trade,side,slot,record,salt) {
    const bytes = new TextEncoder().encode(JSON.stringify([trade,side,slot,record,salt]));
    return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))));
  }
  return { preview,inspect,nonce,commit };
})();
