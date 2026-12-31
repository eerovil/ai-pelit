// Both languages use the same outdoor map. Each connection owns just one temporary pose.
export class Town {
  constructor(reserve) {
    this.reserve = reserve;
    this.players = new Map();
    this.next = 0;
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
    if (!Array.isArray(pose) || pose.length !== 6 || !pose.every(Number.isSafeInteger)) return this.drop(socket);
    const [version,seq,map,x,y,face] = pose;
    if (version !== 1 || seq <= player.sequence || map !== 0 ||
        x < 0 || x >= 24 || y < 0 || y >= 20 || face < 1 || face > 4) return this.drop(socket);
    player.sequence = seq;
    player.seen = now;
    player.pose = [player.id,x,y,face];
  }

  broadcast() {
    const now = Date.now();
    const available = this.reserve(0);
    for (const [socket,p] of this.players) {
      if (!available || now-p.seen > 6500 || socket.bufferedAmount > 8192) this.drop(socket);
    }
    const poses = Array.from(this.players.values(),p => p.pose).filter(Boolean);
    for (const [socket,p] of this.players) {
      if (!p.pose) continue;
      const frame = JSON.stringify(poses.filter(pose => pose !== p.pose));
      if (frame === p.last && now-p.sent < 2000) continue;
      try {
        socket.send(frame);
        p.last = frame;
        p.sent = now;
      } catch { this.drop(socket); }
    }
  }
}
