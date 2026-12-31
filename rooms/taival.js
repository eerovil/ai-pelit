import { beginTrade, exchange } from './trading.js';
import '../public/lib/taival-1/blocks.js';

// Both languages use the same maps. Each connection owns just one temporary pose.
const whole = (n,from,end) => Number.isSafeInteger(n) && n >= from && n < end;

// Versions up to 13 know only the home town, in whole squares of 24 x 20.
function oldPose([id,x,y,face]) {
  const square = [Math.round(x/16),Math.round(y/16)];
  return whole(square[0],0,24) && whole(square[1],0,20) ? [id,...square,face] : null;
}

export class Town {
  constructor(reserve) {
    this.reserve = reserve;
    this.players = new Map();
    this.next = 0;
  }

  accept(name) {
    if (this.players.size >= 24 || !this.reserve(20)) return new Response('busy',{status:503});
    const [client,socket] = Object.values(new WebSocketPair());
    socket.accept();
    this.join(socket,name);
    return new Response(null,{status:101,webSocket:client});
  }

  join(socket, name = '') {
    const player = { socket, id:++this.next, name, sequence:0, seen:Date.now(), start:0, count:0 };
    this.players.set(socket,player);
    socket.addEventListener('message',event => this.receive(socket,event.data));
    socket.addEventListener('close',() => this.drop(socket));
    socket.addEventListener('error',() => this.drop(socket));
    if (!this.timer) this.timer = setInterval(() => this.broadcast(),100);
  }

  drop(socket) {
    const player = this.players.get(socket);
    if (!this.players.delete(socket)) return;
    if (player.pair) this.finish(player.pair);
    if (!this.players.size) {
      clearInterval(this.timer);
      this.timer = null;
    }
    try { socket.close(4000,'left'); } catch {}
  }

  send(player, ...message) {
    if (!this.players.has(player.socket)) return;
    if (player.socket.bufferedAmount > 8192) return this.drop(player.socket);
    try { player.socket.send(JSON.stringify(['pair',...message])); }
    catch { this.drop(player.socket); }
  }

  finish(pair, result = 0) {
    for (const p of pair.members) {
      p.pair = null;
      p.ready = 0;
    }
    for (const p of pair.members) this.send(p,'end',pair.id,result);
  }

  expired(pair,now) {
    return now>=pair.deadline || pair.members.some(p => now-p.seen>6500 || p.socket.bufferedAmount>8192);
  }

  pair(player,message,now) {
    const [action,id,value,blocks,target,token] = message;
    const length = action==='invite' ? 6 : ['data','offer','record'].includes(action) ? 4 : ['result','prepared','confirm'].includes(action) ? 3 : 2;
    const pair = player.pair;
    if (!player.link || !whole(id,1,Infinity) || message.length!==length) return this.drop(player.socket);
    if (action === 'invite') {
      const other = Array.from(this.players.values()).find(p => p.id===target);
      if (pair || (value!=='battle' && !(value==='trade' && player.trade && other?.trade)) || !player.ready || player.ready!==blocks ||
          !other?.ready || other.ready!==token || other===player || other.pair ||
          now-other.seen>6500 || other.map!==player.map) return this.send(player,'busy',id);
      const offer = { id:++this.next, request:id, members:[player,other], deadline:now+30000 };
      if (value==='trade') beginTrade(offer);
      player.pair = other.pair = offer;
      this.send(player,'waiting',offer.id,other.name,id);
      if (other.pair===offer) this.send(other,'invite',offer.id,player.name,token,...(offer.trade ? ['trade'] : []));
      return;
    }
    if (!pair) return;
    if (this.expired(pair,now)) return this.finish(pair);
    const side = pair.members.indexOf(player);
    if (action==='withdraw') {
      if (!side && pair.request===id) this.finish(pair);
      return;
    }
    if (pair.id!==id) return;
    if (action==='cancel') return this.finish(pair);
    if (action==='accept' && side===1 && !pair.ready) {
      pair.ready = [false,false];
      pair.deadline = now+60000;
      if (pair.trade) {
        pair.members.forEach((p,i)=>{
          if (p.pair===pair) this.send(p,'prepare',id,i,pair.trade,pair.seats[i].ticket);
        });
        return;
      }
      this.send(pair.members[0],'prepare',id,0);
      if (player.pair===pair) this.send(player,'prepare',id,1);
      return;
    }
    if (pair.trade) return pair.ready ? exchange(this,pair,side,message) : this.finish(pair);
    if (action==='ready' && pair.ready && !pair.ready[side]) {
      pair.ready[side] = true;
      if (pair.ready.every(Boolean)) {
        pair.read = TaivalBlocks.stream();
        pair.deadline = Infinity;
        pair.reports = [];
        for (const p of pair.members) if (p.pair===pair) this.send(p,'start',id);
      }
      return;
    }
    if (pair.read) {
      if (action==='data' && whole(value,1,Infinity) && !pair.reports[side] && Array.isArray(blocks) && blocks.length && blocks.length<=16) {
        try {
          for (const [i,block] of blocks.entries()) pair.result = pair.read(side,value+i,block).result;
        } catch { return this.drop(player.socket); }
        for (const p of pair.members) if (p.pair===pair) this.send(p,'data',id,side,value,blocks);
        return;
      }
      if (action==='result' && pair.result && whole(value,1,4)) {
        if (pair.result!==value) return this.finish(pair);
        pair.reports[side] = value;
        if (pair.reports[1-side]) this.finish(pair,value);
        return;
      }
    }
    this.drop(player.socket);
  }

  receive(socket,data) {
    const player = this.players.get(socket);
    if (!player) return;
    const now = Date.now();
    if (now-player.start >= 1000) {
      player.start = now;
      player.count = 0;
    }
    if (++player.count > 14 || now-player.seen>6500 || typeof data !== 'string' || data.length > (player.link ? 1024 : 96) ||
        !this.reserve(1)) return this.drop(socket);
    let pose;
    try { pose = JSON.parse(data); } catch { return this.drop(socket); }
    if (Array.isArray(pose) && typeof pose[0] === 'string') return this.pair(player,pose,now);
    if (data.length>96 || !Array.isArray(pose) || !pose.every(Number.isSafeInteger)) return this.drop(socket);
    if (!player.link && pose[0] === 1 && pose.length === 6 && pose[2] === 0 && whole(pose[3],0,24) && whole(pose[4],0,20)) {
      pose = [1,pose[1],3,0,pose[3]*16,pose[4]*16,pose[5]];
    } else if ([18,19].includes(pose[0]) && pose.length === 8 && whole(pose[7],0,Infinity)) {
      player.link = true;
      player.trade = pose[0]===19;
      const token = pose.pop();
      if (token && token<=(player.latest||0) && token!==player.ready) return;
      if (token) player.latest = token;
      if (player.pair && player.ready!==token) this.finish(player.pair);
      player.ready = token;
    } else if (pose[0] !== 2 || player.link) return this.drop(socket);
    const [version,seq,group,map,x,y,face] = pose;
    if (pose.length !== 7 || seq <= player.sequence || !whole(group,0,43) || !whole(map,0,256) ||
        !whole(x,-256,16384) || !whole(y,-256,16384) || !whole(face,1,5)) return this.drop(socket);
    player.sequence = seq;
    player.seen = now;
    player.old = version === 1;
    if (player.pair && (!player.ready || player.map !== group+','+map)) this.finish(player.pair);
    player.map = group+','+map;
    player.pose = [player.id,x,y,face,player.name];
  }

  broadcast() {
    const now = Date.now();
    const available = this.reserve(0);
    for (const [socket,p] of this.players) {
      if (!available || now-p.seen > 6500 || socket.bufferedAmount > 8192) this.drop(socket);
      else if (p.pair && this.expired(p.pair,now)) this.finish(p.pair);
    }
    for (const [socket,p] of this.players) {
      if (!p.pose) continue;
      const poses = Array.from(this.players.values()).filter(q => q !== p && q.map === p.map).map(q =>
        p.link && q.ready && !q.pair ? [...q.pose,q.ready,...(p.trade && q.trade ? [1] : [])] : q.pose);
      const frame = JSON.stringify(p.old ? poses.map(oldPose).filter(Boolean) : [p.map,poses]);
      if (frame === p.last && now-p.sent < 2000) continue;
      try {
        socket.send(frame);
        p.last = frame;
        p.sent = now;
      } catch { this.drop(socket); }
    }
  }
}
