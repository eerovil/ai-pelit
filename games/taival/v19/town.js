'use strict';

function townPresence() {
  const tracks = new Map();
  const whole = (n,from,end) => Number.isSafeInteger(n) && n >= from && n < end;
  let token = 0, available = 0, published;
  let socket, retry = 0, delay = 1000, sequence, received, sent, previous, pose, place, turned;

  function leave() {
    tracks.clear();
    const old = socket;
    socket = null;
    available = published = 0;
    old?.close();
    presence.event?.('lost');
  }
  window.addEventListener('pagehide',leave);
  document.addEventListener('visibilitychange',() => { if (document.hidden) leave(); });

  function connect(now) {
    retry = now+delay+Math.random()*500;
    delay = Math.min(60000,delay*2);
    const url = new URL('/api/taival/town',location.href);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const friends = window.AiPelitKaverit;
    if (friends?.name() && !friends.nameNote()) url.searchParams.set('name',friends.name()); // a refused name stays unseen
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
        const message = JSON.parse(event.data);
        if (message[0]==='pair') {
          if (performance.now()-received>7500) return leave();
          return presence.event(...message.slice(1));
        }
        const [map,poses] = message, ids = new Set();
        if (poses.length > 23) return leave();
        for (const [id,x,y,face,name,ready=0,trade=0] of map === place ? poses : []) { // the others are on a map just left
          if (!whole(id,1,Infinity) || ids.has(id) || !whole(x,-256,16384) || !whole(y,-256,16384) || !whole(face,1,5) ||
               !whole(ready,0,Infinity) || typeof name !== 'string' || name.length > 32) return leave();
          ids.add(id);
          const track = tracks.get(id)?.track ?? AiPelitSulava.track({jump:4});
          track.push(null,{x:x/16,y:y/16});
          tracks.set(id,{track,face,name,ready,trade});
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
    if (map !== place) {
      place = map;
      turned = scene; // the game changes the map one step before the square, and a step can be drawn many times
      tracks.clear();
    } else if (scene !== turned && x > -16 && x < 1024 && y > -16 && y < 1024 && whole(face,1,5)) {
      pose = [scene.group,scene.map,Math.round(x*16),Math.round(y*16),face];
    }
  }

  function presence(scene,point,free) {
    const now = performance.now();
    look(scene,point);
    if (free!==undefined) available = free && scene!==turned ? available || ++token : 0;
    if (document.hidden || !navigator.onLine || !pose) {
      if (socket) leave();
      return [];
    }
    try {
      if (!socket && now >= retry) connect(now);
      if (socket && now-received > 7500) leave();
      if (socket?.readyState === WebSocket.OPEN) {
        const moved = pose.some((v,i) => v !== previous?.[i]);
        const travelled = pose[0] !== previous?.[0] || pose[1] !== previous?.[1];
        // Nobody sees the steps of a player alone on a map.
        if (travelled || now-sent >= 2000 || ((moved && tracks.size || published!==available) && now-sent >= 200)) {
          if (socket.bufferedAmount > 1024) leave();
          else {
            published = available;
            socket.send(JSON.stringify(presence.event ? [presence.trade ? 19 : 18,++sequence,...pose,available] : [2,++sequence,...pose]));
            previous = pose;
            sent = now;
          }
        }
      }
    } catch { leave(); }
    return Array.from(tracks,([id,{track,face,name,ready,trade}]) => {
      const peer = { ...track.at(),face,name };
      if (ready && available && published===available) Object.assign(peer,{ id,ready,...(trade===1 ? {trade:true} : {}) });
      return peer;
    });
  }

  presence.retire = () => { available = 0; };
  presence.token = () => published===available ? available : 0;
  presence.send = (...args) => {
    try {
      if (socket?.readyState!==WebSocket.OPEN || socket.bufferedAmount>1024 ||
          performance.now()-received>7500) return leave();
      socket.send(JSON.stringify(args));
    } catch { leave(); }
  };
  return presence;
}
