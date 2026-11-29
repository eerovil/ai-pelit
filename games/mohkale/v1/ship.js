'use strict';
// Möhkäle: the mothership (the owner's ask). Between days the miner walks along its deck: one
// station for each upgrade and the lander's hatch at the end. The lander flies from the ship to
// the pad and back, drawn as a short flight that a tap skips. The miner's place on the deck lives
// only while the page is open; it always starts beside the hatch.

const DECK = 27;                   // the deck's length, units
const HATCH = 24.6;                // the hatch's middle
const NEAR = 1.2;                  // standing this close to a station shows its card
const STATIONS = UPGRADES.map((u, i) => ({ id: u.id, x: 2.4 + i * 3.4 }));
STATIONS.push({ id: 'hatch', x: HATCH });
const FLIGHT_SECS = 2;

const ship = { x: HATCH - 2.2, vx: 0, face: -1 };
function shipEnter() { ship.x = HATCH - 2.2; ship.vx = 0; ship.face = -1; }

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
  // The deck's floor a little below the middle; the camera follows the miner along it.
  const floor = VH * 0.72, camX = Math.max(VW / 2 / S, Math.min(DECK - VW / 2 / S, ship.x));
  return { floor, x: u => (u - camX) * S + VW / 2 };
}

function drawShip(now) {
  cx.setTransform(DPR, 0, 0, DPR, 0, 0);
  cx.clearRect(0, 0, VW, VH);
  const v = deckView(), f = v.floor, top = Math.max(70, f - 6.5 * S);
  // The hull: a dark wall with ribs, round windows on the stars and the rock below.
  cx.fillStyle = '#18222e'; cx.fillRect(v.x(0), top, DECK * S, f - top);
  cx.fillStyle = '#212d3b';
  for (let u = 0; u <= DECK; u += 1.7) cx.fillRect(v.x(u), top, S * 0.18, f - top);
  for (let u = 1.2; u < DECK; u += 3.4) {
    const wx = v.x(u + 1.7), wy = top + (f - top) * 0.32, r = S * 0.9;
    cx.fillStyle = '#05070e'; cx.beginPath(); cx.arc(wx, wy, r, 0, 7); cx.fill();
    cx.fillStyle = '#6f655b'; cx.beginPath(); cx.arc(wx + r * 0.2, wy + r * 1.3, r * 0.9, Math.PI, 0); cx.fill();
    cx.strokeStyle = '#5b6b7c'; cx.lineWidth = 3; cx.beginPath(); cx.arc(wx, wy, r, 0, 7); cx.stroke();
  }
  cx.fillStyle = '#2b3846'; cx.fillRect(v.x(0), top - S * 0.4, DECK * S, S * 0.4);
  // The floor plates, and the ends of the deck.
  cx.fillStyle = '#56616c'; cx.fillRect(v.x(0), f, DECK * S, S * 0.5);
  cx.fillStyle = '#8b97a3'; cx.fillRect(v.x(0), f, DECK * S, S * 0.08);
  cx.fillStyle = '#0b1119'; cx.fillRect(v.x(0), f + S * 0.5, DECK * S, VH - f);
  const at = stationAt();
  for (const s of STATIONS) drawStation(s, v, at === s, now);
  drawFigure(v.x(ship.x), f, 0, { face: ship.face, ground: true, vx: ship.vx, stun: 0, jet: false, dig: null }, now);
  drawStick();
}

function drawStation(s, v, here, now) {
  const x = v.x(s.x), f = v.floor;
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
  // The whole rock, small, with the ship above it.
  const sc = Math.min(VW * 0.9 / GW, VH * 0.6 / GH), rx = VW / 2 - ROCK_CX * sc, ry = VH * 0.62 - ROCK_CY * sc;
  cx.imageSmoothingEnabled = true;
  cx.drawImage(rockCv, 0, 0, rockCv.width, rockCv.height, rx, ry, GW * sc, GH * sc);
  // The ship hangs well above the pad, so the lander has a way to fly.
  const px = rx + G.pad.x * sc, py = ry + G.pad.y * sc, shipY = Math.max(110, py - VH * 0.3);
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
