'use strict';

function townPresence() {
  const tracks = new Map();
  let socket, retry = 0, delay = 1000, sequence, received, sent, previous;

  function leave() {
    tracks.clear();
    const old = socket;
    socket = null;
    old?.close();
  }
  document.addEventListener('visibilitychange',() => { if (document.hidden) leave(); });

  function connect(now) {
    retry = now+delay+Math.random()*500;
    delay = Math.min(60000,delay*2);
    const url = new URL('/api/taival/town',location.href);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const current = socket = new WebSocket(url);
    sequence = 0;
    received = now;
    previous = null;
    current.onclose = current.onerror = () => {
      if (current === socket) leave();
    };
    current.onmessage = event => {
      if (current !== socket) return;
      try {
        if (typeof event.data !== 'string' || event.data.length > 2048) return leave();
        const poses = JSON.parse(event.data), ids = new Set();
        if (!Array.isArray(poses) || poses.length > 23) return leave();
        for (const pose of poses) {
          if (!Array.isArray(pose) || pose.length !== 4 || !pose.every(Number.isSafeInteger)) return leave();
          const [id,x,y,face] = pose;
          if (id < 1 || ids.has(id) || x < 0 || x >= 24 || y < 0 || y >= 20 || face < 1 || face > 4) return leave();
          ids.add(id);
          if (!tracks.has(id)) tracks.set(id,{track:AiPelitSulava.track({jump:1.6})});
          const peer = tracks.get(id);
          peer.face = face;
          peer.track.push(null,{x,y});
        }
        for (const id of tracks.keys()) if (!ids.has(id)) tracks.delete(id);
        received = performance.now();
        delay = 1000;
      } catch { leave(); }
    };
  }

  return scene => {
    const now = performance.now();
    if (document.hidden || !navigator.onLine || scene?.group !== 3 || scene.map !== 0 ||
        scene.x < 0 || scene.x >= 24 || scene.y < 0 || scene.y >= 20 ||
        scene.facing < 1 || scene.facing > 4) {
      if (socket) leave();
      return [];
    }
    try {
      if (!socket && now >= retry) connect(now);
      if (socket && now-received > 7500) leave();
      if (socket?.readyState === WebSocket.OPEN) {
        const pose = [scene.x,scene.y,scene.facing];
        if (!previous || now-sent >= 2000 || now-sent >= 100 && pose.some((v,i)=>v!==previous[i])) {
          if (socket.bufferedAmount > 1024) leave();
          else {
            socket.send(JSON.stringify([1,++sequence,0,...pose]));
            previous = pose;
            sent = now;
          }
        }
      }
    } catch { leave(); }
    return Array.from(tracks.values(),({track,face}) => {
      const point = track.at();
      return point && { ...point,face };
    }).filter(Boolean);
  };
}
