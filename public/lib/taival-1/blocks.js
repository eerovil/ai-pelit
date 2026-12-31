'use strict';

// The two phones and the town use the same subset of the single battle protocol.
globalThis.TaivalBlocks = (() => {
  function check(ok) {
    if (!ok) throw Error('battle block');
  }
  const half = (b,p) => b[p]+256*b[p+1];
  const species = n => n > 0 && n <= 411 && (n < 252 || n > 276);
  function moves(b,p,pp) {
    check(half(b,p));
    for (let i=0;i<4;i++) check(half(b,p+2*i)<=354 && b[pp+i]<=64);
  }
  function stats(b,hp,max,level) {
    check(b[level] && b[level]<=100 && half(b,max) && half(b,max)<=999 && half(b,hp)<=half(b,max));
  }

  // The personality selects a permutation of the four 12-byte sections.
  function member(b,side) {
    const view = new DataView(b.buffer,b.byteOffset,100);
    const id = view.getUint32(0,true), key = id^view.getUint32(4,true);
    const order = ['0123','0132','0213','0312','0231','0321','1023','1032','2013','3012','2031','3021',
      '1203','1302','2103','3102','2301','3201','1230','1320','2130','3120','2310','3210'][id%24];
    const section = i => 32+12*order[i];
    const growth = section(0), attacks = section(1), misc = section(3);
    const checksum = () => {
      let sum = 0;
      for (let p=32;p<80;p+=2) sum += half(b,p);
      return sum&65535;
    };
    for (let p=32;p<80;p+=4) view.setUint32(p,view.getUint32(p,true)^key,true);
    const kind = half(b,growth), egg = !!(b[misc+7]&64);
    check(checksum()===half(b,28) && species(kind) && !(b[19]&1) && half(b,growth+2)<=374);
    stats(b,86,88,84);
    moves(b,attacks,attacks+8);
    for (let p=90;p<100;p+=2) check(half(b,p)>0 && half(b,p)<=999);
    view.setUint32(4,side+1,true);
    b.fill(255,8,27);
    b[18] = 2;
    b[19] = egg ? 6 : 2;
    b[20] = 187+side;
    b[27] = b[30] = b[31] = 0;
    b[growth+10] = b[growth+11] = 0;
    b.fill(0,misc,misc+4);
    b[misc+3] = 32; // plain ball
    b.fill(0,misc+8,misc+12);
    b[85] = 255;
    view.setUint16(28,checksum(),true);
    for (let p=32;p<80;p+=4) view.setUint32(p,view.getUint32(p,true)^id^(side+1),true);
    return { kind, usable:!egg && !!half(b,86) };
  }

  function party(bytes,side,count) {
    check(count>=1 && count<=6);
    bytes.fill(0,100*count);
    let usable = false;
    for (let i=0;i<count;i++) {
      if (member(bytes.subarray(i*100,i*100+100),side).usable) usable = true;
    }
    check(usable);
  }

  // Each phone translates these seven fixed condition codes locally.
  const conditions = [
    [69,8,255,255,255,255,255], [24,33,40,255,255,255,255], [31,27,255,255,255,255,255],
    [36,9,69,255,255,255,255], [10,5,40,255,255,255,255], [10,46,39,46,255,255,255],
    [114,123,114,123,255,255,255],
  ];
  function substitution(b) {
    let length = 0;
    if (conditions.some(name => name.every((v,i) => b[i]===v))) length = 7;
    else if (b[0]===253) {
      length = 1;
      while (length<12) {
        const [type,x,y] = b.subarray(length), n = half(b,length+1);
        let size = 0;
        if (type===0 && n>=12 && n<=385 || type===2 && n<=354 || type===6 && species(n) ||
            type===10 && n<=374 || [4,7].includes(type) && x<2 && y<6) size = 3;
        if (type===1 && [1,2,4].includes(x) && y<=10) size = 3+x;
        if (type===3 && x<18 || type===5 && x<8 || type===8 && x<5 || type===9 && x<=77) size = 2;
        if (!size || length+size>15) break;
        length += size;
      }
      if (length===1) length = 0;
    }
    b.fill(0,length);
    b[length] = 255;
  }

  function order(b) {
    const slots = Array.from(b,x => [x>>4,x&15]).flat();
    check(slots.every(x => x<6) && new Set(slots).size===6);
  }

  function command(b,side) {
    const [op,x,y,z] = b;
    const sizes = {6:4,15:48,16:72,17:72,20:28,22:12,26:12,29:96,46:4,48:56,53:4,54:4,55:4};
    let size = sizes[op] || 8;
    if (op===2 && x===3) size = 20;
    check(b.length===size);
    switch (op) {
      case 0:
        check(x===0 && y<64 && !(y&(y-1)));
        return 3;
      case 2:
        check(y<64 && (!y || x===40));
        if (x>=9 && x<=12 && z<=64) return 4;
        if (x===40) return 7;
        if (x===42 && half(b,3)<=999 || x===2 && half(b,3)<=374) return 5;
        if (x===3) {
          moves(b,3,11);
          return 16;
        }
        throw Error('field');
      case 4: case 7: case 8: case 9: case 10: case 41: case 42: case 45: case 47: case 49: case 50:
        return 1;
      case 5: check(x<6 && y<=1); return 3;
      case 6: case 51: check(x<=1); return 2;
      case 53: case 54: check(x<=3); return 2;
      case 15:
        check(half(b,1)>0 && half(b,1)<=354 && z<=5 && b[32]<=5);
        b.fill(0,14,16);
        b.fill(0,20,32);
        return 34;
      case 16: case 17: {
        const text = half(b,2);
        check((text<=5 || text>=12 && text<=385) && half(b,4)<=354 && half(b,6)<=354 &&
          half(b,8)<=374 && b[10]<=77 && b[11]<4 && b[12]<6 && b[13]<4 && b[14]<4 &&
          b[15]<18 && b.subarray(16,20).every(a => a<=77));
        for (let p=20;p<68;p+=16) substitution(b.subarray(p,p+16));
        return 68;
      }
      case 18: return 1;
      case 20:
        check(!x && y<=1 && species(half(b,20)) && b[22]<18 && b[23]<18);
        moves(b,4,12);
        check(b.subarray(16,20).every(pp => pp<=64));
        return 24;
      case 22:
        check([0,1,2,4,20].includes(x) && y<=6 && z<=77);
        order(b.subarray(4,7));
        return 7;
      case 24: return 4;
      case 26: return 9;
      case 27: check(x<=1); return 6;
      case 29:
        check(half(b,2)===88 && species(half(b,4)));
        stats(b,44,48,46);
        moves(b,16,40);
        check(half(b,50)<=374);
        for (let p=6;p<16;p+=2) check(half(b,p)>0 && half(b,p)<=999);
        b.fill(0,28,40);
        b.fill(255,52,63);
        b.fill(255,64,72);
        b[64] = 187+side;
        b.fill(0,84);
        b[88] = side+1;
        return 92;
      case 33:
        check(([0,2].includes(x) && !y && !z) || (x===10 && (y<4 && z<2 || y===255 && z===255)));
        return 4;
      case 34: check(x<=6); order(b.subarray(2,5)); return 5;
      case 43: case 44: check(half(b,1)<500); return 3;
      case 46: check(x<=9); return 2;
      case 48:
        check(x<=1 && y<=1);
        for (let p=4;p<52;p+=8) b.fill(0,p+2,p+4);
        return 52;
      case 52: check(x<=27); return 4;
      case 55: check(x>=1 && x<=3); return 2;
      default: throw Error('command');
    }
  }

  function clean(side,n,b) {
    if (n===1) {
      check(b.length===32 && half(b,0)===513 && half(b,2)<4096);
      b.fill(0,4);
    } else if (n<=4) {
      check(b.length===200);
      for (const p of [0,100]) {
        const slot = b.subarray(p,p+100);
        if (slot.some(Boolean)) member(slot,side);
      }
    } else {
      const [type,who,attacker,target] = b;
      check(type<=2 && who<2 && attacker<2 && target<=2 && half(b,4)===b.length-8 && b[6]<4 && b[7]<4);
      if (target===2) b[3] = 1-attacker; // past the last target after hitting both sides
      if (type===2) {
        check(b.length===16 && b[8]===side);
        b.fill(0,9);
      } else {
        const reply = [29,33,34].includes(b[8]);
        check(reply ? type===1 && (b[8]===29 || who===side) : !type && !side);
        b.fill(0,8+command(b.subarray(8),who));
      }
    }
    return btoa(String.fromCharCode(...b));
  }

  function stream() {
    const sequence = [0,0], teams = [new Uint8Array(600),new Uint8Array(600)], pending = [];
    const counts = [];
    let result;
    return (side,n,encoded) => {
      check((side===0 || side===1) && n===++sequence[side] && typeof encoded==='string' && encoded.length<=268);
      const b = Uint8Array.from(atob(encoded),c => c.charCodeAt(0));
      check(clean(side,n,b)===encoded);
      if (n>1 && n<=4) {
        check(sequence[1-side]>=n-1);
        teams[side].set(b,(n-2)*200);
        if (n===4) {
          let count = 6;
          while (count && !teams[side][100*count-81]) count--;
          party(teams[side],side,count);
          counts[side] = count;
        }
      } else if (n>4) {
        check(sequence.every(v => v>=4));
        const [type,who] = b, op = b[8];
        if (!type) {
          check(!result && !pending[who]);
          if (op===5) check(b[9]<counts[who]);
          pending[who] = { op, b, ack:[false,false], replied:[] };
          if (op===55) result = b[9];
        } else {
          const action = pending[who];
          check(action && !action.ack[side]);
          const expected = action.op===0 ? 29 : side!==who ? null : ({18:33,20:33,22:34})[action.op];
          if (type===1) {
            check(!action.replied[side] && expected===op && (op!==33 || (action.op===20)===(b[9]===10)));
            if (op===34) check(b[9]===6 || b[9]<counts[who]);
            if (action.op===20 && b[10]!==255) check(half(action.b,12+2*b[10]));
            action.replied[side] = true;
          } else {
            check(!expected || action.replied[side]);
            action.ack[side] = true;
            if (action.ack.every(Boolean)) pending[who] = null;
          }
        }
      }
      return { b,result };
    };
  }
  return { party,member,clean,stream };
})();
