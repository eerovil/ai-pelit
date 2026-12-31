// Both languages use the same maps. Each connection owns just one temporary pose.
const whole = (n,from,end) => Number.isSafeInteger(n) && n >= from && n < end;
const LASTS = 15*60000;

// Versions up to 12 know only the home town, in whole squares of 24 x 20.
function oldPose([id,x,y,face]) {
  const square = [Math.round(x/16),Math.round(y/16)];
  return whole(square[0],0,24) && whole(square[1],0,20) ? [id,...square,face] : null;
}

export class Town {
  constructor(reserve) {
    this.reserve = reserve;
    this.players = new Map();
    this.next = 0;
    this.finds = []; // [when told, species, place name, group, map, x, y]
  }

  accept() {
    if (this.players.size >= 24 || !this.reserve(20)) return new Response('busy',{status:503});
    const [client,socket] = Object.values(new WebSocketPair());
    socket.accept();
    this.join(socket);
    return new Response(null,{status:101,webSocket:client});
  }

  join(socket) {
    const player = { id:++this.next, sequence:0, seen:Date.now(), start:0, count:0 };
    this.players.set(socket,player);
    socket.addEventListener('message',event => this.receive(socket,event.data));
    socket.addEventListener('close',() => this.drop(socket));
    socket.addEventListener('error',() => this.drop(socket));
    if (!this.timer) this.timer = setInterval(() => this.broadcast(),100);
  }

  drop(socket) {
    if (!this.players.delete(socket)) return;
    if (!this.players.size) {
      clearInterval(this.timer);
      this.timer = null;
    }
    try { socket.close(4000,'left'); } catch {}
  }

  receive(socket,data) {
    const player = this.players.get(socket);
    if (!player) return;
    const now = Date.now();
    if (now-player.start >= 1000) {
      player.start = now;
      player.count = 0;
    }
    if (++player.count > 14 || typeof data !== 'string' || data.length > 96 ||
        !this.reserve(1)) return this.drop(socket);
    let pose;
    try { pose = JSON.parse(data); } catch { return this.drop(socket); }
    if (!Array.isArray(pose) || !pose.every(Number.isSafeInteger)) return this.drop(socket);
    if (pose[0] === 3 && player.pose) return this.tell(pose.slice(1),now) || this.drop(socket);
    if (pose[0] === 1 && pose.length === 6 && pose[2] === 0 && whole(pose[3],0,24) && whole(pose[4],0,20)) {
      pose = [1,pose[1],3,0,pose[3]*16,pose[4]*16,pose[5]];
    } else if (pose[0] !== 2) return this.drop(socket);
    const [version,seq,group,map,x,y,face] = pose;
    if (pose.length !== 7 || seq <= player.sequence || !whole(group,0,43) || !whole(map,0,256) ||
        !whole(x,-256,16384) || !whole(y,-256,16384) || !whole(face,1,5)) return this.drop(socket);
    player.sequence = seq;
    player.seen = now;
    player.old = version === 1;
    player.map = group+','+map;
    player.pose = [player.id,x,y,face];
  }

  tell(find,now) {
    const [species,place,group,map,x,y] = find;
    if (find.length !== 6 || !whole(species,1,412) || !whole(place,0,109) || !whole(group,0,43) ||
        !whole(map,0,256) || !whole(x,-16,1024) || !whole(y,-16,1024)) return false;
    if (!this.finds.some(([,...known]) => String(known) === String(find))) {
      this.finds = [...this.finds,[Math.max(now,(this.finds.at(-1)?.[0] || 0)+1),...find]].slice(-8);
    }
    return true;
  }

  broadcast() {
    const now = Date.now();
    const available = this.reserve(0);
    for (const [socket,p] of this.players) {
      if (!available || now-p.seen > 6500 || socket.bufferedAmount > 8192) this.drop(socket);
    }
    this.finds = this.finds.filter(([told]) => now-told < LASTS);
    for (const [socket,p] of this.players) {
      if (!p.pose) continue;
      const poses = Array.from(this.players.values()).filter(q => q !== p && q.pose && q.map === p.map).map(q => q.pose);
      const frame = JSON.stringify(p.old ? poses.map(oldPose).filter(Boolean) : [p.map,poses,this.finds]);
      if (frame === p.last && now-p.sent < 2000) continue;
      try {
        socket.send(frame);
        p.last = frame;
        p.sent = now;
      } catch { this.drop(socket); }
    }
  }
}
