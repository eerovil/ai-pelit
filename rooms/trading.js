import '../public/lib/vaihto-1/trade.js';

export function beginTrade(pair) {
  pair.trade = TaivalTrade.nonce();
  pair.seats = pair.members.map(()=>({ticket:TaivalTrade.nonce()}));
  pair.round = 0;
}

// Only the private Pages binding can supply a verified backup.
export function bindTrade(town,{action,trade,ticket,profile,base,stamp}) {
  for (const player of town.players.values()) {
    const pair = player.pair;
    if (!pair || pair.trade!==trade || town.expired(pair,Date.now())) continue;
    const seat = pair.seats.find(s=>s.ticket===ticket);
    if (!seat) break;
    if (action==='bind' && !seat.head && !pair.seats.some(s=>s.head?.profile===profile)) {
      seat.head = {profile,base,stamp};
    }
    if (seat.head?.profile!==profile || seat.head.base!==base || seat.head.stamp!==stamp) break;
    if (action==='bind') return Response.json(true);
    if (action==='register' && pair.revealed) return Response.json(pair.seats.map(s=>({...s.head,ticket:s.ticket})));
  }
  return new Response(null,{status:409});
}

export async function exchange(town,pair,side,[action,id,value,data]) {
  const {seats,members,trade} = pair, seat = seats[side];
  const both = (event,fn) => members.forEach((p,i)=>{
    if (p.pair===pair) town.send(p,event,id,...fn(i));
  });
  const cancel = () => { if (members[side].pair===pair) town.finish(pair); };
  try {
    if (action==='prepared' && seat.head && typeof value==='boolean' && seat.national===undefined) {
      seat.national = value;
      if (seats.every(s=>s.national!==undefined)) {
        pair.deadline = Date.now()+60000;
        pair.round = 1;
        both('select',i=>[seats[1-i].national]);
      }
      return;
    }
    if (!pair.round) return cancel();
    if (action==='change' && !pair.frozen) {
      seat.hash = seat.preview = null;
    } else if (action==='offer' && !pair.frozen) {
      if (typeof value!=='string' || value.length!==44) return cancel();
      TaivalTrade.preview(data,seat.national && seats[1-side].national);
      seat.hash = value;
      seat.preview = data;
    } else if (action==='confirm' && !pair.frozen) {
      if (value!==pair.round || !seats.every(s=>s.hash)) return;
      seat.yes = true;
      if (seats.every(s=>s.yes)) {
        pair.frozen = true;
        both('reveal',()=>[pair.round]);
      }
      return;
    }
    if (!pair.frozen && (action==='change' || action==='offer')) {
      for (const s of seats) s.yes = false;
      pair.round++;
      both('offers',()=>[pair.round,seats.map(s=>s.preview),seats.map(s=>s.hash)]);
      return;
    }
    if (action==='record' && pair.frozen && !seat.checking) {
      seat.checking = true;
      const [slot,record,salt] = data;
      if (value!==pair.round || !Number.isInteger(slot) || slot<0 || slot>5 ||
          typeof salt!=='string' || !/^[a-f0-9]{32}$/.test(salt) ||
          String(TaivalTrade.inspect(record,seat.national && seats[1-side].national))!==String(seat.preview) ||
          await TaivalTrade.commit(trade,side,slot,record,salt)!==seat.hash ||
          members[side].pair!==pair || town.expired(pair,Date.now())) return cancel();
      seat.record = data;
      if (seats.every(s=>s.record)) {
        pair.revealed = true;
        pair.deadline = Date.now()+60000;
        both('incoming',i=>[seats[1-i].record]);
      }
      return;
    }
    if (action==='registered' && pair.revealed && !seat.registered) {
      seat.registered = true;
      if (seats.every(s=>s.registered)) both('submit',()=>[]);
      return;
    }
    cancel();
  } catch { cancel(); }
}
