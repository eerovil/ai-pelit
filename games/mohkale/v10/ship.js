'use strict';
// Möhkäle: the mothership (the owner's ask). Between days the miner walks along its deck, a row of
// rooms (the owner's "hienompi ja monipuolisempi sisätila"): the bridge at the front, then one room
// for each upgrade with its station, and the hangar with the lander's hatch at the end. The lander
// flies from the ship to the pad and back, drawn as a short flight that a tap skips. The miner's
// place on the deck lives only while the page is open; it always starts beside the hatch.

const NEAR = 1.2;                  // standing this close to a station shows its card
// The rooms from front to back, in units; each upgrade's station stands in the middle of its room,
// the lander's in the hangar beside the hatch.
const ROOMS = [{ id: 'bridge', name: 'Komentosilta', w: 5.5, wall: '#16202c' }];
const ROOM_LOOK = { tool: ['Paja', '#1f1e24'], air: ['Happihuone', '#14262a'], bag: ['Ruuma', '#221d17'], scan: ['Tutkahuone', '#17202b'],
  jet: ['Konehuone', '#261a1a'], ref: ['Jalostamo', '#1a2419'], guns: ['Tykkikansi', '#1c1f26'] };
for (const u of UPGRADES) if (ROOM_LOOK[u.id]) ROOMS.push({ id: u.id, name: ROOM_LOOK[u.id][0], w: 4.4, wall: ROOM_LOOK[u.id][1] });
ROOMS.push({ id: 'hangar', name: 'Hangaari', w: 7.4, wall: '#1a222b' });
let DECK = 0;
for (const r of ROOMS) { r.x0 = DECK; DECK += r.w; }
const HANGAR = ROOMS[ROOMS.length - 1], HATCH = HANGAR.x0 + 4.6;
const STATIONS = UPGRADES.map(u => {
  const r = ROOMS.find(q => q.id === u.id);
  return { id: u.id, x: r ? r.x0 + r.w / 2 : HANGAR.x0 + 1.6 };
});
STATIONS.push({ id: 'hatch', x: HATCH });
const FLIGHT_SECS = 2;
// The stars seen through the windows, the same every time.
const STARS = (() => { const r = mulberry(605), a = []; for (let i = 0; i < 90; i++) a.push([r() * DECK, r(), r() * 0.6 + 0.4]); return a; })();

// The miner starts on the hangar's far side of the hatch, facing the stations.
const ship = { x: HATCH + 1.6, vx: 0, face: -1 };
function shipEnter() { ship.x = HATCH + 1.6; ship.vx = 0; ship.face = -1; }

// The station the miner stands at, or null.
function stationAt() {
  let best = null;
  for (const s of STATIONS) if (Math.abs(ship.x - s.x) < NEAR && (!best || Math.abs(ship.x - s.x) < Math.abs(ship.x - best.x))) best = s;
  return best;
}

function stepShip(dt) {
  const target = ctl.sx * WALK;
  ship.vx += Math.max(-34 * dt, Math.min(34 * dt, target - ship.vx));
  ship.x = Math.max(0.6, Math.min(DECK - 0.6, ship.x + ship.vx * dt));
  if (Math.abs(ship.vx) > 0.2) ship.face = ship.vx > 0 ? 1 : -1;
}

// ---- Drawing the deck ----

function deckView() {
  // The deck's floor a little below the middle (lower sideways, under the sign and the card); the
  // camera follows the miner along it.
  const floor = VH * (VW > VH ? 0.82 : 0.72), camX = Math.max(VW / 2 / S, Math.min(DECK - VW / 2 / S, ship.x));
  return { floor, x: u => (u - camX) * S + VW / 2 };
}

// The deck is drawn larger than the rock: a room about fills the space between the sign and the
// card. S (px a unit) is swapped for the drawing only.
function drawShip(now) {
  cx.setTransform(DPR, 0, 0, DPR, 0, 0);
  cx.clearRect(0, 0, VW, VH);
  const S0 = S;
  S = Math.max(S0, Math.round(Math.min(VH * 0.4 / 6.5, VW / 7)));
  try { drawDeck(now); } finally { S = S0; }
  drawStick();
}
function drawDeck(now) {
  const v = deckView(), f = v.floor, top = Math.max(70, f - 6.5 * S), h = f - top;
  for (const r of ROOMS) {
    const a = v.x(r.x0), b = v.x(r.x0 + r.w);
    if (b < 0 || a > VW) continue;
    cx.fillStyle = r.wall; cx.fillRect(a, top, b - a, h);
    // Wall panels, a little lighter, and a lamp in the ceiling with its pool of light.
    cx.fillStyle = 'rgba(255,255,255,.035)';
    for (let u = r.x0 + 0.3; u < r.x0 + r.w - 0.5; u += 1.4) cx.fillRect(v.x(u), top + h * 0.12, S * 1.2, h * 0.76);
    const lx = (a + b) / 2, g = cx.createRadialGradient(lx, top, 2, lx, top, h * 0.9);
    g.addColorStop(0, 'rgba(255,236,190,.16)'); g.addColorStop(1, 'rgba(255,236,190,0)');
    cx.fillStyle = g; cx.fillRect(a, top, b - a, h);
    cx.fillStyle = '#f3e7c4'; cx.fillRect(lx - S * 0.6, top, S * 1.2, S * 0.14);
    drawRoom(r, v, top, f, now);
    // The room's name on a small sign under the ceiling.
    cx.font = '600 ' + Math.round(S * 0.5) + 'px system-ui'; cx.textAlign = 'center';
    cx.fillStyle = 'rgba(200,215,230,.55)'; cx.fillText(r.name.toUpperCase(), lx, top + S * 0.75);
    // The bulkhead between rooms: a door frame.
    cx.fillStyle = '#2f3c4a'; cx.fillRect(a - S * 0.12, top, S * 0.24, h);
    cx.fillStyle = '#46576a'; cx.fillRect(a - S * 0.3, top, S * 0.6, S * 0.35);
  }
  cx.fillStyle = '#2b3846'; cx.fillRect(v.x(0), top - S * 0.4, DECK * S, S * 0.4);
  // The floor plates, and the ends of the deck.
  cx.fillStyle = '#56616c'; cx.fillRect(v.x(0), f, DECK * S, S * 0.5);
  cx.fillStyle = '#8b97a3'; cx.fillRect(v.x(0), f, DECK * S, S * 0.08);
  cx.fillStyle = '#0b1119'; cx.fillRect(v.x(0), f + S * 0.5, DECK * S, VH - f);
  const at = stationAt();
  for (const s of STATIONS) drawStation(s, v, at === s, now);
  drawFigure(v.x(ship.x), f, 0, { face: ship.face, ground: true, vx: ship.vx, stun: 0, jet: false, dig: null }, now);
}

// A window on space at (x, y), w × h px: stars that drift slowly past, and the rock's edge below.
function spaceWindow(x, y, w, h, v, now, round) {
  cx.save(); cx.beginPath();
  if (round) cx.arc(x + w / 2, y + h / 2, w / 2, 0, 7); else cx.rect(x, y, w, h);
  cx.clip();
  cx.fillStyle = '#04060c'; cx.fillRect(x, y, w, h);
  cx.fillStyle = '#fff';
  for (const [u, k, b] of STARS) {
    const sx = (((v.x(u) - now * 4 * b) % VW) + VW) % VW, sy = y + k * h;
    if (sx > x && sx < x + w) { cx.globalAlpha = b; cx.fillRect(sx, sy, 1.5, 1.5); }
  }
  cx.globalAlpha = 1;
  cx.fillStyle = '#6f655b'; cx.beginPath(); cx.ellipse(x + w * 0.55, y + h * 1.25, w * 0.9, h * 0.55, 0, 0, 7); cx.fill();
  cx.restore();
  cx.strokeStyle = '#5b6b7c'; cx.lineWidth = 3; cx.beginPath();
  if (round) cx.arc(x + w / 2, y + h / 2, w / 2, 0, 7); else cx.rect(x, y, w, h);
  cx.stroke();
}

// What makes each room its own: drawn behind its station.
function drawRoom(r, v, top, f, now) {
  const a = v.x(r.x0), w = r.w * S, mid = a + w / 2, h = f - top;
  if (r.id === 'bridge') {
    // The big front window, a pilot's seat and a desk of blinking lights.
    spaceWindow(a + S * 0.5, top + h * 0.18, w - S * 1.2, h * 0.42, v, now, false);
    cx.fillStyle = '#2b3846'; cx.fillRect(a + S * 0.6, f - S * 1.2, w - S * 1.4, S * 0.5);
    for (let i = 0; i < 8; i++) {
      cx.fillStyle = ['#ff6a5a', '#ffd65a', '#72f3ff', '#7be07b'][i % 4];
      cx.globalAlpha = (Math.sin(now * 3 + i * 1.7) > 0) ? 1 : 0.3;
      cx.fillRect(a + S * (0.9 + i * 0.5), f - S * 1.05, S * 0.22, S * 0.14);
    }
    cx.globalAlpha = 1;
    cx.fillStyle = '#3b4a5c'; cx.fillRect(mid + S * 0.6, f - S * 1.9, S * 0.9, S * 0.35); cx.fillRect(mid + S * 1.3, f - S * 2.6, S * 0.25, S * 1.1);
  } else if (r.id === 'tool') {
    // A tool wall and a workbench.
    cx.fillStyle = '#3a3530'; cx.fillRect(a + S * 0.4, top + h * 0.25, w - S * 0.8, h * 0.3);
    cx.font = Math.round(S * 0.7) + 'px system-ui'; cx.fillStyle = '#c8cdd2';
    ['⛏', '🔧', '🔨', '🪛'].forEach((t, i) => cx.fillText(t, a + S * (0.95 + i * 0.85), top + h * 0.45));
    cx.fillStyle = '#5a4a3a'; cx.fillRect(a + S * 0.3, f - S * 0.9, S * 1.2, S * 0.18);
  } else if (r.id === 'air') {
    // Tall tanks with bubbles rising in them.
    for (let i = 0; i < 2; i++) {
      const tx = a + S * (0.5 + i * 3), tw = S * 0.9, ty = top + h * 0.3, th = f - ty;
      cx.fillStyle = '#2e6b78'; cx.fillRect(tx, ty, tw, th);
      cx.fillStyle = '#8fe0ef';
      for (let k = 0; k < 4; k++) { const q = (now * 0.4 + k / 4 + i * 0.13) % 1; cx.fillRect(tx + tw * (0.3 + 0.3 * Math.sin(k * 2.1)), f - q * th, 3, 3); }
      cx.strokeStyle = '#9fb3c4'; cx.lineWidth = 2; cx.strokeRect(tx, ty, tw, th);
    }
  } else if (r.id === 'bag') {
    // Crates stacked by the wall.
    for (const [u, k, c] of [[0.3, 0, '#7a5c3a'], [1.25, 0, '#6a4f33'], [0.75, 1, '#86653f'], [3.1, 0, '#6a4f33']]) {
      const bx = a + u * S, by = f - (k + 1) * S * 0.92;
      cx.fillStyle = c; cx.fillRect(bx, by, S * 0.9, S * 0.9);
      cx.strokeStyle = 'rgba(0,0,0,.35)'; cx.lineWidth = 2; cx.strokeRect(bx + 2, by + 2, S * 0.9 - 4, S * 0.9 - 4);
    }
  } else if (r.id === 'jet') {
    // The engine: a big drum with a ring that glows in time.
    const ey = top + h * 0.42, er = Math.min(h * 0.26, w * 0.32);
    cx.fillStyle = '#3d3434'; cx.beginPath(); cx.arc(mid, ey, er, 0, 7); cx.fill();
    cx.strokeStyle = 'rgba(255,140,60,' + (0.45 + 0.35 * Math.sin(now * 5)).toFixed(2) + ')'; cx.lineWidth = Math.max(3, S * 0.25);
    cx.beginPath(); cx.arc(mid, ey, er * 0.65, 0, 7); cx.stroke();
    cx.fillStyle = '#4a3f3f'; cx.fillRect(a, ey - S * 0.15, w, S * 0.3);
  } else if (r.id === 'ref') {
    // Vats of melted ore, bubbling.
    for (let i = 0; i < 2; i++) {
      const vx = a + S * (0.4 + i * 3.1), vw = S * 0.95, vy = f - S * 1.6;
      cx.fillStyle = '#4d5a4a'; cx.fillRect(vx, vy, vw, S * 1.6);
      cx.fillStyle = i ? '#f4c84e' : '#d4803c'; cx.fillRect(vx + 3, vy + 3, vw - 6, S * 0.28);
      const q = (now * 0.8 + i * 0.5) % 1;
      cx.globalAlpha = 1 - q; cx.beginPath(); cx.arc(vx + vw / 2, vy - q * S, S * 0.12, 0, 7); cx.fill(); cx.globalAlpha = 1;
    }
  } else if (r.id === 'guns') {
    // A gun's breech coming through the wall, and a rack of shells.
    spaceWindow(a + S * 0.6, top + h * 0.2, S * 1.4, S * 1.4, v, now, true);
    cx.fillStyle = '#4b5563'; cx.fillRect(a + w - S * 1.9, top + h * 0.34, S * 1.6, S * 0.6);
    cx.fillStyle = '#c9a24a';
    for (let i = 0; i < 4; i++) cx.fillRect(a + w - S * (1.7 - i * 0.35), f - S * 0.9, S * 0.22, S * 0.8);
  } else if (r.id === 'hangar') {
    // A wide window on the rock, warning stripes and the lander's tools.
    spaceWindow(a + S * 2.6, top + h * 0.18, S * 3.8, h * 0.36, v, now, false);
    for (let i = 0; i < Math.floor(r.w / 0.5); i++) { cx.fillStyle = i % 2 ? '#1a1a1a' : '#a8811f'; cx.fillRect(a + i * S * 0.5, top + h * 0.66, S * 0.5, S * 0.14); }
  }
}

function drawStation(s, v, here, now) {
  const x = v.x(s.x), f = v.floor;
  if (x < -S * 2 || x > VW + S * 2) return;
  if (s.id === 'hatch') {
    // The hatch: a striped door in the floor, the lander's nose showing through it.
    cx.fillStyle = '#d9dee3'; cx.beginPath(); cx.arc(x, f + S * 0.45, S * 0.9, Math.PI, 0); cx.fill();
    for (let i = -3; i < 3; i++) { cx.fillStyle = i % 2 ? '#1a1a1a' : '#f4c84e'; cx.fillRect(x + i * S * 0.4, f, S * 0.4, S * 0.18); }
    cx.font = Math.round(S * 1.1) + 'px system-ui'; cx.textAlign = 'center';
    cx.fillText('🚀', x, f - S * 2.6);
    if (here) glow(x, f - S * 1.4, now);
    return;
  }
  const u = UP[s.id], lvl = G.up[s.id], max = u.price.length - 1;
  // A console: a screen with the icon, and one light for each level bought.
  cx.fillStyle = '#33414f'; cx.fillRect(x - S * 0.8, f - S * 1.5, S * 1.6, S * 1.5);
  cx.fillStyle = here ? '#244d6e' : '#1a2a3a'; cx.fillRect(x - S * 0.65, f - S * 2.9, S * 1.3, S * 1.2);
  cx.strokeStyle = '#7b8c9c'; cx.lineWidth = 2; cx.strokeRect(x - S * 0.65, f - S * 2.9, S * 1.3, S * 1.2);
  // A plain-text icon (the pick) takes the fill colour: draw it light on the dark screen.
  cx.font = Math.round(S * 0.8) + 'px system-ui'; cx.textAlign = 'center'; cx.fillStyle = '#e8eef4';
  cx.fillText(u.icon, x, f - S * 2.0);
  for (let i = 0; i < max; i++) {
    cx.fillStyle = i < lvl ? '#ffd65a' : '#46525e';
    cx.fillRect(x - S * 0.65 + i * (S * 1.3 / max) + 1, f - S * 1.25, S * 1.3 / max - 2, S * 0.22);
  }
  if (here) glow(x, f - S * 2.3, now);
}
function glow(x, y, now) {
  cx.strokeStyle = 'rgba(255,214,90,' + (0.5 + 0.3 * Math.sin(now * 6)).toFixed(2) + ')'; cx.lineWidth = 3;
  cx.beginPath(); cx.arc(x, y, S * 1.25, 0, 7); cx.stroke();
}

// ---- The flights: from the ship down to the pad, and back up ----

function drawFlight(fl, now) {
  cx.setTransform(DPR, 0, 0, DPR, 0, 0);
  cx.clearRect(0, 0, VW, VH);
  // The whole rock, small, with the ship above it. The picture is turned so the pad the lander
  // goes to is on top: the ship always hangs above it, as the dive's view turns with the miner.
  const turn = -Math.PI / 2 - G.pad.up, side = Math.abs(Math.sin(turn)) > 0.5;
  const ew = side ? GH : GW, eh = side ? GW : GH;
  const sc = Math.min(VW * 0.9 / ew, VH * 0.6 / eh), ox = VW / 2, oy = VH * 0.62;
  cx.save(); cx.translate(ox, oy); cx.rotate(turn); cx.scale(sc, sc);
  cx.imageSmoothingEnabled = true;
  cx.drawImage(miniCv, 0, 0, GW, GH, -ROCK_CX, -ROCK_CY, GW, GH);
  cx.restore();
  const qx = G.pad.x - ROCK_CX, qy = G.pad.y - ROCK_CY;
  const px = ox + (qx * Math.cos(turn) - qy * Math.sin(turn)) * sc, py = oy + (qx * Math.sin(turn) + qy * Math.cos(turn)) * sc;
  // The ship hangs well above the pad, so the lander has a way to fly.
  const shipY = Math.max(110, py - VH * 0.3);
  cx.fillStyle = '#5b6b7c';
  cx.beginPath(); cx.ellipse(VW / 2, shipY, VW * 0.3, 16, 0, 0, 7); cx.fill();
  cx.fillStyle = '#8b97a3'; cx.fillRect(VW / 2 - VW * 0.22, shipY - 4, VW * 0.44, 6);
  cx.fillStyle = '#ffd65a';
  for (let i = -3; i <= 3; i++) cx.fillRect(VW / 2 + i * VW * 0.06 - 2, shipY + 2, 4, 3);
  // The lander between the ship and the pad, slowing down near each end.
  const k = Math.min(1, fl.t / fl.T), e = k * k * (3 - 2 * k), p = fl.kind === 'down' ? e : 1 - e;
  const lx = VW / 2 + (px - VW / 2) * p, ly = shipY + 14 + (py - shipY - 14) * p;
  const s = Math.max(10, sc * 2.6);
  cx.fillStyle = '#d9dee3';
  cx.beginPath(); cx.moveTo(lx - s * 0.4, ly); cx.lineTo(lx + s * 0.4, ly); cx.lineTo(lx + s * 0.25, ly - s * 0.8);
  cx.quadraticCurveTo(lx, ly - s * 1.05, lx - s * 0.25, ly - s * 0.8); cx.closePath(); cx.fill();
  cx.fillStyle = '#e2574c'; cx.fillRect(lx - s * 0.4, ly - s * 0.1, s * 0.8, s * 0.1);
  // Its flame: pointing down on the way down (braking), and on the way up (lifting).
  const fl2 = s * (0.4 + Math.random() * 0.3);
  cx.fillStyle = '#ffb347';
  cx.beginPath(); cx.moveTo(lx - s * 0.15, ly); cx.lineTo(lx + s * 0.15, ly); cx.lineTo(lx, ly + fl2); cx.fill();
  cx.font = '15px system-ui'; cx.textAlign = 'center'; cx.fillStyle = 'rgba(255,255,255,.6)';
  cx.fillText('napauta: ohita', VW / 2, VH - 24);
}
