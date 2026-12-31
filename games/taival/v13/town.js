'use strict';

function townPresence() {
  const tracks = new Map();
  const whole = (n,from,end) => Number.isSafeInteger(n) && n >= from && n < end;
  let socket, retry = 0, delay = 1000, sequence, received, sent, previous, pose, place, finds = [];

  function leave() {
    tracks.clear();
    finds = [];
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
        const [map,poses,told] = JSON.parse(event.data), ids = new Set();
        if (poses.length > 23 || told.length > 8 || !told.every(find => find.length === 7 &&
            find.every(Number.isSafeInteger) && whole(find[1],1,412) && whole(find[2],0,109))) return leave();
        finds = told;
        for (const [id,x,y,face] of map === place ? poses : []) { // the others are on a map just left
          if (!whole(id,1,Infinity) || ids.has(id) || !whole(x,-256,16384) || !whole(y,-256,16384) || !whole(face,1,5)) return leave();
          ids.add(id);
          if (!tracks.has(id)) tracks.set(id,{track:AiPelitSulava.track({jump:4})});
          const peer = tracks.get(id);
          peer.face = face;
          peer.track.push(null,{x:x/16,y:y/16});
        }
        for (const id of tracks.keys()) if (!ids.has(id)) tracks.delete(id);
        received = performance.now();
        delay = 1000;
      } catch { leave(); }
    };
  }

  // In a battle or a menu the others see the player where the map was left.
  function look(scene, point) {
    if (!scene.field) return;
    const map = scene.group+','+scene.map, { x,y } = point || scene, face = point?.face || scene.facing;
    if (map !== place) { // the game changes the map one step before the square
      place = map;
      tracks.clear();
    } else if (x > -16 && x < 1024 && y > -16 && y < 1024 && whole(face,1,5)) {
      pose = [scene.group,scene.map,Math.round(x*16),Math.round(y*16),face];
    }
  }

  function meet(scene, point) {
    const now = performance.now();
    look(scene,point);
    if (document.hidden || !navigator.onLine || !pose) {
      if (socket) leave();
      return [];
    }
    try {
      if (!socket && now >= retry) connect(now);
      if (socket && now-received > 7500) leave();
      if (socket?.readyState === WebSocket.OPEN) {
        const moved = previous && pose.some((v,i) => v !== previous[i]);
        const travelled = previous && (pose[0] !== previous[0] || pose[1] !== previous[1]);
        // Nobody sees the steps of a player alone on a map.
        if (!previous || travelled || now-sent >= 2000 || (moved && tracks.size && now-sent >= 200)) {
          if (socket.bufferedAmount > 1024) leave();
          else {
            socket.send(JSON.stringify([2,++sequence,...pose]));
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
  }

  const online = () => !!previous && socket?.readyState === WebSocket.OPEN;
  function tell(find) {
    if (online()) socket.send(JSON.stringify([3,...find]));
  }
  return { meet, tell, online, finds:() => finds };
}
