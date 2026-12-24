// The pictures of Etsi tontut: five places, each two rooms of 600 x 500 units, as SVG text.
// Upright the rooms sit on top of each other, sideways side by side (peli.js places them).
// A hiding spot is [x, y, kind, scale]: the edge an elf peeks over ("up"), hangs down from
// ("down") or leans out from behind ("right", "left"). Keep a spot on a straight edge.
var Kuvat = (function () {
  'use strict';

  // ---- small drawing helpers ----
  function r(x, y, w, h, fill, rx, extra) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + fill + '"' +
      (rx ? ' rx="' + rx + '"' : '') + (extra ? ' ' + extra : '') + '/>';
  }
  function c(x, y, rad, fill, extra) {
    return '<circle cx="' + x + '" cy="' + y + '" r="' + rad + '" fill="' + fill + '"' + (extra ? ' ' + extra : '') + '/>';
  }
  function e(x, y, rx, ry, fill, extra) {
    return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + fill + '"' + (extra ? ' ' + extra : '') + '/>';
  }
  function p(d, fill, extra) {
    return '<path d="' + d + '" fill="' + fill + '"' + (extra ? ' ' + extra : '') + '/>';
  }
  function l(d, stroke, w) {
    return '<path d="' + d + '" fill="none" stroke="' + stroke + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"/>';
  }
  function at(x, y, s, body) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' + body + '</g>';
  }
  function many(n, f) {
    var out = '';
    for (var i = 0; i < n; i++) out += f(i);
    return out;
  }

  // ---- walls and floors ----
  function logWall(a, b) {
    return r(0, 0, 600, 500, a) + many(9, function (i) { return r(0, i * 46, 600, 4, b) + r(0, i * 46 + 4, 600, 5, '#fff', 0, 'opacity=".07"'); });
  }
  function boardWall(a, b) {
    return r(0, 0, 600, 500, a) + many(13, function (i) { return r(i * 48, 0, 3, 410, b); });
  }
  function floor(a, b) {
    return r(0, 400, 600, 100, a) + r(0, 400, 600, 5, b) +
      many(3, function (i) { return r(0, 428 + i * 26, 600, 2.5, b); }) +
      many(8, function (i) { return r(40 + i * 77, 405 + (i % 3) * 26, 2.5, 24, b); });
  }
  function nightSky() {
    return r(0, 0, 600, 500, 'url(#yo)') + many(34, function (i) {
      return c((i * 83 + 27) % 600, (i * 47 + 13) % 220, i % 4 ? 1.7 : 2.8, '#fff', 'opacity="' + (0.5 + (i % 3) * 0.2) + '"');
    });
  }
  function snowGround(y) {
    return p('M0 ' + y + ' Q120 ' + (y - 34) + ' 270 ' + (y - 6) + ' T600 ' + (y - 14) + ' V500 H0Z', '#cfe0f2') +
      p('M0 ' + (y + 50) + ' Q190 ' + (y + 14) + ' 360 ' + (y + 42) + ' T600 ' + (y + 34) + ' V500 H0Z', '#eef5fc');
  }

  // ---- things ----
  function gift(x, y, w, h, col, rib) {
    return r(x, y, w, h, col, 4) + r(x, y + h * 0.72, w, h * 0.28, '#000', 4, 'opacity=".1"') +
      r(x + w / 2 - w * 0.07, y, w * 0.14, h, rib) + r(x, y + h * 0.4, w, h * 0.13, rib);
  }
  function bow(x, y, col) {
    return p('M' + x + ' ' + y + ' q-22 -20 -24 -2 q0 14 24 2 q22 -20 24 -2 q0 14 -24 2Z', col) + c(x, y, 5, col);
  }
  function windowNight(x, y, w, h, curtain) {
    return r(x - 8, y - 8, w + 16, h + 16, '#f3e6cc', 4) + r(x, y, w, h, '#1d3561') +
      many(9, function (i) { return c(x + 10 + (i * 37) % (w - 18), y + 10 + (i * 29) % (h - 30), 2.6, '#fff'); }) +
      p('M' + x + ' ' + (y + h) + ' v-20 q' + w / 4 + ' -18 ' + w / 2 + ' -4 t' + w / 2 + ' -2 v26Z', '#e6f0fa') +
      r(x + w / 2 - 3, y, 6, h, '#f3e6cc') + r(x, y + h * 0.45, w, 6, '#f3e6cc') +
      (curtain ? p('M' + (x - 14) + ' ' + (y - 14) + ' h34 q2 ' + h * 0.6 + ' -30 ' + (h + 10) + 'Z', curtain) +
        p('M' + (x + w + 14) + ' ' + (y - 14) + ' h-34 q-2 ' + h * 0.6 + ' 30 ' + (h + 10) + 'Z', curtain) +
        r(x - 18, y - 20, w + 36, 9, '#7a4a28', 4) : '') +
      r(x - 16, y + h + 6, w + 32, 12, '#e2cfa8', 3);
  }
  function candle(x, y, h, col) {
    return r(x - 6, y - h, 12, h, col || '#fff6e0', 3) + e(x, y - h - 12, 14, 18, '#ffd76a', 'opacity=".35"') +
      p('M' + x + ' ' + (y - h - 24) + ' q10 14 0 21 q-10 -7 0 -21Z', '#ffb52e');
  }
  function candelabra(x, y) {   // the electric candle bridge of every Finnish window
    return p('M' + (x - 50) + ' ' + y + ' L' + x + ' ' + (y - 24) + ' L' + (x + 50) + ' ' + y + 'Z', '#a9733f') +
      many(5, function (i) { var d = i - 2; return candle(x + d * 20, y - 24 + Math.abs(d) * 9, 17); });
  }
  function tree(x, y, h, dec) {
    var w = h * 0.36, out = r(x - 10, y - 24, 20, 26, '#6d4426');
    for (var i = 0; i < 4; i++) {
      var ww = w * (1 - i * 0.2), top = y - h * (0.42 + i * 0.19), bot = y - 18 - h * i * 0.2;
      out += p('M' + x + ' ' + top + ' L' + (x + ww) + ' ' + bot + ' Q' + x + ' ' + (bot + 24) + ' ' + (x - ww) + ' ' + bot + 'Z', i % 2 ? '#2f7a4a' : '#256a40');
      if (dec === 'snow') out += l('M' + (x - ww) + ' ' + bot + ' Q' + x + ' ' + (bot + 24) + ' ' + (x + ww) + ' ' + bot, '#f4faff', 9);
      if (dec === 'full') {
        out += l('M' + (x - ww * 0.8) + ' ' + (bot - 6) + ' Q' + x + ' ' + (bot + 12) + ' ' + (x + ww * 0.72) + ' ' + (bot - 12), '#f3c64a', 4);
        out += many(4, function (k) { return c(x - ww * 0.62 + k * ww * 0.41, bot - 14 - (k % 2) * 12, 8, ['#d8323a', '#f3c64a', '#5fa8e0', '#e8e8f2'][(k + i) % 4]); });
      }
    }
    if (dec === 'full') out += star(x, y - h * 0.99, 20);
    return out;
  }
  function star(x, y, s) {
    var d = '';
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? s * 0.45 : s;
      d += (i ? 'L' : 'M') + (x + Math.cos(a) * q).toFixed(1) + ' ' + (y + Math.sin(a) * q).toFixed(1);
    }
    return p(d + 'Z', '#ffd34d');
  }
  function stocking(x, y, col) {
    return p('M' + x + ' ' + y + ' h24 v34 q22 4 20 18 q-2 10 -22 8 q-22 -2 -22 -20Z', col) + r(x - 3, y - 4, 30, 13, '#fff', 5);
  }
  function lantern(x, y) {
    return c(x, y - 24, 46, '#ffd76a', 'opacity=".22"') + r(x - 17, y - 44, 34, 44, '#3a3f4c', 4) + r(x - 12, y - 38, 24, 32, '#ffe9a6') +
      candle(x, y - 6, 10) + p('M' + (x - 21) + ' ' + (y - 44) + ' L' + x + ' ' + (y - 62) + ' L' + (x + 21) + ' ' + (y - 44) + 'Z', '#3a3f4c');
  }
  function barrel(x, y, w, h) {
    return p('M' + x + ' ' + y + ' h' + w + ' q12 ' + h / 2 + ' 0 ' + h + ' h-' + w + ' q-12 -' + h / 2 + ' 0 -' + h + 'Z', '#a8713d') +
      many(4, function (i) { return r(x + (i + 1) * w / 5, y, 2, h, '#7d5029'); }) +
      r(x - 5, y + h * 0.2, w + 10, 8, '#5b5f6b', 2) + r(x - 5, y + h * 0.72, w + 10, 8, '#5b5f6b', 2);
  }
  function crate(x, y, w, h) {
    return r(x, y, w, h, '#b98148', 3) + many(3, function (i) { return r(x, y + (i + 1) * h / 4 - 1, w, 3, '#875a2d'); }) +
      r(x + 4, y, 10, h, '#9a6835') + r(x + w - 14, y, 10, h, '#9a6835');
  }
  function basket(x, y, w, h, fill) {
    return p('M' + x + ' ' + y + ' h' + w + ' l-10 ' + h + ' h-' + (w - 20) + 'Z', fill || '#c08a4b') +
      many(3, function (i) { return l('M' + (x + 5) + ' ' + (y + 14 + i * h / 4) + ' H' + (x + w - 5), '#8d5f2e', 3); }) + r(x - 5, y - 5, w + 10, 11, '#d7a562', 5);
  }
  function shelf(x, y, w) { return r(x, y, w, 11, '#7a4a28', 2) + r(x, y + 11, w, 4, '#000', 0, 'opacity=".18"'); }
  function garland(x1, x2, y, sag) {
    var out = l('M' + x1 + ' ' + y + ' Q' + (x1 + x2) / 2 + ' ' + (y + sag * 2) + ' ' + x2 + ' ' + y, '#2f7a4a', 9);
    var n = Math.round((x2 - x1) / 36);
    return out + many(n - 1, function (i) {
      var t = (i + 1) / n;
      return c(x1 + (x2 - x1) * t, y + sag * 4 * t * (1 - t) + 4, 6, ['#d8323a', '#ffd34d', '#ffffff'][i % 3]);
    });
  }
  function flags(x1, x2, y) {    // red pennants, easy to take for a hat
    var n = Math.floor((x2 - x1) / 40);
    return l('M' + x1 + ' ' + y + ' H' + x2, '#f3e6cc', 3) + many(n, function (i) {
      return p('M' + (x1 + 6 + i * 40) + ' ' + y + ' h28 l-14 32Z', i % 2 ? '#f3e6cc' : '#cf2f38');
    });
  }
  function cat(x, y, col) {
    return e(x, y - 16, 34, 17, col) + c(x + 30, y - 32, 15, col) + p('M' + (x + 18) + ' ' + (y - 40) + ' l3 -17 l11 11Z M' + (x + 32) + ' ' + (y - 46) + ' l10 -11 l3 17Z', col) +
      l('M' + (x - 30) + ' ' + (y - 14) + ' q-26 -8 -14 -30', col, 8) + l('M' + (x + 23) + ' ' + (y - 32) + ' q4 4 7 0 M' + (x + 34) + ' ' + (y - 32) + ' q4 4 7 0', '#222', 2);
  }
  function cottage(x, y, w, h, wall, lit) {
    return r(x, y, w, h, wall) + many(Math.floor(h / 16), function (i) { return r(x, y + i * 16, w, 2, '#000', 0, 'opacity=".15"'); }) +
      p('M' + (x - 16) + ' ' + y + ' L' + (x + w / 2) + ' ' + (y - h * 0.62) + ' L' + (x + w + 16) + ' ' + y + 'Z', '#f1f7fd') +
      p('M' + x + ' ' + y + ' L' + (x + w / 2) + ' ' + (y - h * 0.46) + ' L' + (x + w) + ' ' + y + 'Z', wall) +
      r(x + w * 0.14, y + h * 0.25, w * 0.24, h * 0.32, '#fff') + r(x + w * 0.17, y + h * 0.28, w * 0.18, h * 0.26, lit || '#ffdf80') +
      r(x + w * 0.58, y + h * 0.3, w * 0.26, h * 0.7, '#6b3f22') + c(x + w * 0.79, y + h * 0.66, 3, '#ffd34d');
  }
  function fence(x, y, w) {
    return many(Math.floor(w / 26), function (i) { return p('M' + (x + i * 26) + ' ' + (y + 60) + ' v-50 l9 -10 l9 10 v50Z', '#b5483c'); }) +
      r(x - 4, y + 18, w, 9, '#9c3a30') + r(x - 4, y + 42, w, 9, '#9c3a30');
  }
  function spruce(x, y, h) { return tree(x, y, h, 'snow'); }
  function reindeer(x, y, s, nose) {
    return at(x, y, s, r(-46, -46, 12, 46, '#6d4a30') + r(-24, -46, 12, 46, '#7d5638') + r(24, -46, 12, 46, '#6d4a30') + r(42, -46, 12, 46, '#7d5638') +
      e(2, -66, 62, 32, '#8f6644') + e(-60, -76, 10, 8, '#f4ece0') + p('M34 -82 L62 -134 L88 -126 L66 -58Z', '#8f6644') + e(84, -134, 32, 18, '#9c7250') +
      c(112, -132, 8, nose || '#3b2a20') + c(88, -140, 4, '#1e1512') + p('M56 -146 l-18 -10 l18 -4Z', '#7d5638') +
      l('M70 -150 q-22 -30 -6 -62 M60 -178 q-20 -2 -22 -22 M63 -192 q14 -6 16 -20 M82 -150 q4 -30 26 -46 M90 -174 q18 2 24 -8', '#c9a57c', 7) +
      r(38, -106, 34, 12, '#cf2f38', 4, 'transform="rotate(24 55 -100)"') + c(66, -84, 6, '#ffd34d'));
  }
  function horse(x, y) {         // a Finnhorse looking over its stall
    return at(x, y, 1, p('M-70 120 Q-64 10 -20 -30 L-6 -84 Q26 -112 52 -84 L96 -30 Q104 -6 84 2 Q62 8 48 -14 L30 -22 Q50 40 52 120Z', '#b5713a') +
      p('M-20 -30 Q-2 -100 24 -100 Q10 -70 6 -40 Q-10 20 -40 60 Q-50 10 -20 -30Z', '#efd9a8') + p('M-2 -82 l2 -30 l18 20Z', '#a4632f') +
      c(40, -62, 6, '#23160e') + p('M52 -76 L84 -34 L74 -26 L46 -68Z', '#fff', 'opacity=".85"') + e(86, -14, 4, 5, '#4a2a14') + l('M66 -46 L38 -18 M88 -34 L60 -4', '#5a2f18', 5));
  }
  function hay(x, y, w, h) {
    return r(x, y, w, h, '#dcb65a', 8) + many(Math.floor(w / 13), function (i) {
      return l('M' + (x + 8 + i * 13) + ' ' + (y + 8 + (i * 17) % (h * 0.5)) + ' l' + (i % 2 ? 9 : -7) + ' ' + h * 0.3, '#b98f38', 3);
    }) + r(x + w * 0.25, y, 5, h, '#a34a32') + r(x + w * 0.72, y, 5, h, '#a34a32');
  }
  function teddy(x, y, s) {
    return at(x, y, s, e(0, -24, 22, 25, '#b27a45') + c(0, -60, 20, '#b27a45') + c(-16, -76, 8, '#b27a45') + c(16, -76, 8, '#b27a45') +
      e(0, -54, 9, 7, '#e8c596') + c(0, -57, 3, '#2a1a10') + c(-7, -64, 2.6, '#2a1a10') + c(7, -64, 2.6, '#2a1a10') + e(-18, -6, 10, 8, '#94612f') + e(18, -6, 10, 8, '#94612f'));
  }
  function nutcracker(x, y, s) {
    return at(x, y, s, r(-13, -30, 11, 30, '#28456f') + r(2, -30, 11, 30, '#28456f') + r(-17, -66, 34, 38, '#cf2f38', 4) + r(-15, -92, 30, 26, '#f3cda2', 5) +
      r(-17, -114, 34, 24, '#222b3d', 4) + c(-6, -82, 2.6, '#222') + c(6, -82, 2.6, '#222') + r(-8, -75, 16, 6, '#fff', 2) + r(-3, -62, 6, 30, '#ffd34d'));
  }
  function train(x, y) {
    return r(x, y - 26, 44, 20, '#2f7a4a', 3) + r(x + 26, y - 44, 20, 38, '#cf2f38', 3) + r(x + 6, y - 40, 9, 16, '#444') + r(x + 54, y - 28, 36, 20, '#5fa8e0', 3) +
      many(4, function (i) { return c(x + 9 + i * 24, y - 6, 7, '#333') + c(x + 9 + i * 24, y - 6, 3, '#ddd'); });
  }
  function tableBox(x, y, w, h, cloth) {   // a table whose cloth hangs to the floor
    return r(x, y, w, h, cloth, 4) + r(x, y + h - 20, w, 8, '#fff', 0, 'opacity=".65"') +
      many(Math.floor(w / 38), function (i) { return p('M' + (x + 19 + i * 38) + ' ' + (y + h - 46) + ' l8 9 l-8 9 l-8 -9Z', '#fff', 'opacity=".65"'); }) + r(x - 7, y - 4, w + 14, 13, '#fff', 4);
  }
  function snowman(x, y, s) {
    return at(x, y, s, c(0, -38, 42, '#fff') + c(0, -98, 31, '#fff') + c(0, -146, 23, '#fff') + e(8, -30, 30, 28, '#dbe8f5', 'opacity=".6"') +
      c(-8, -151, 3.4, '#222') + c(8, -151, 3.4, '#222') + p('M0 -146 l26 5 l-26 5Z', '#f08a2c') + l('M-9 -136 q9 7 18 0', '#222', 2.5) +
      r(-22, -132, 44, 11, '#2f7a4a', 5) + r(6, -128, 11, 34, '#2f7a4a', 4) + c(0, -100, 4, '#222') + c(0, -84, 4, '#222') +
      r(-25, -170, 50, 7, '#2b2f3a', 3) + r(-16, -198, 32, 30, '#2b2f3a', 3) + l('M-30 -104 l-34 -20 M30 -104 l34 -24', '#6d4426', 5));
  }

  // ---- the places ----
  var PLACES = [
    { id: 'tupa', name: 'Tupa ja keittiö', icon: '🎄', rooms: [
      { art: function () {
        return logWall('#9a663f', '#74482a') + floor('#b98550', '#8d5f35') + r(0, 0, 600, 26, '#5f3a20') +
          windowNight(262, 78, 128, 116, '#c23a3f') + candelabra(326, 194) +
          // the fireplace
          r(40, 178, 160, 226, '#efe7da') + r(28, 164, 184, 18, '#7a4a28', 3) + r(66, 262, 108, 142, '#2c1c16', 6) +
          p('M80 398 q10 -70 38 -96 q0 34 18 40 q8 -10 6 -24 q26 36 18 80Z', '#f08a2c') + p('M98 398 q6 -40 24 -52 q2 24 20 52Z', '#ffd34d') +
          r(76, 388, 88, 12, '#6d4426', 6) + stocking(58, 186, '#cf2f38') + stocking(140, 186, '#2f7a4a') + candle(50, 164, 24, '#cf2f38') + candle(190, 164, 24, '#cf2f38') +
          e(316, 452, 160, 28, '#b8403f') + e(316, 452, 126, 19, '#e9d6ae') + e(316, 452, 92, 12, '#b8403f') +
          tree(500, 420, 340, 'full') +
          // the armchair and the wood basket
          r(276, 268, 104, 118, '#3f6f8f', 14) + r(262, 322, 26, 92, '#355f7b', 10) + r(368, 322, 26, 92, '#355f7b', 10) + r(284, 356, 88, 36, '#4d82a5', 8) + r(272, 408, 14, 18, '#5f3a20') + r(370, 408, 14, 18, '#5f3a20') +
          basket(206, 372, 62, 46) + cat(330, 470, '#4b4b55') +
          gift(414, 392, 58, 56, '#cf2f38', '#ffd34d') + bow(443, 392, '#ffd34d') + gift(534, 398, 54, 54, '#5a4a9a', '#e8e8f2') + gift(480, 424, 60, 40, '#2f7a4a', '#fff') + bow(510, 424, '#fff') +
          flags(410, 590, 40);
      }, spots: [[118, 164, 'up', 0.85], [345, 268, 'up', 0.85], [237, 368, 'up', 0.72], [294, 200, 'up', 0.68], [561, 398, 'up', 0.8], [240, 26, 'down', 0.8], [200, 300, 'right', 0.85], [498, 262, 'up', 0.62]] },
      { art: function () {
        return boardWall('#e4d3a8', '#cdb884') + floor('#a9744a', '#7f5230') + r(0, 0, 600, 20, '#7a4a28') +
          windowNight(236, 66, 120, 104, '#2f7a4a') +
          // the oven
          r(24, 150, 168, 258, '#f4efe6', 6) + r(14, 138, 188, 16, '#d8cdb8', 3) + r(56, 0, 104, 140, '#f4efe6') + p('M58 262 v-34 q50 -44 100 0 v34Z', '#2c1c16') + p('M76 262 q8 -26 24 -32 q10 10 14 32 q8 -14 16 -18 l8 18Z', '#f08a2c') +
          r(52, 290, 112, 92, '#4a4e59', 6) + r(64, 304, 88, 46, '#ffcf6a', 4) + p('M76 344 q30 -34 64 0Z', '#b4683a') + r(70, 364, 76, 7, '#c8ccd6', 3) +
          // shelves with mugs, straw goat, gingerbread house
          shelf(398, 128, 184) + many(4, function (i) { return r(408 + i * 27, 104, 18, 24, ['#cf2f38', '#fff', '#5fa8e0', '#2f7a4a'][i], 3) + l('M' + (426 + i * 27) + ' 110 q9 6 0 12', '#8d5f2e', 3); }) +
          shelf(398, 226, 184) + r(412, 182, 60, 44, '#a8642f', 3) + p('M404 184 L442 152 L480 184Z', '#f6f0ea') + r(434, 200, 16, 26, '#6b3a18') + c(420, 196, 4, '#cf2f38') + c(463, 196, 4, '#2f7a4a') +
          l('M516 224 l6 -26 h34 l5 26 M522 198 l-14 -18 M508 180 q-4 -20 16 -20 M506 182 l-10 4', '#dcb65a', 8) + r(528, 194, 7, 13, '#cf2f38') + r(544, 194, 7, 13, '#cf2f38') +
          garland(216, 392, 22, 11) +
          // the long table with the Christmas food
          tableBox(222, 316, 356, 96, '#b8353c') +
          e(316, 306, 56, 9, '#e8e8f2') + p('M268 304 q4 -46 52 -46 q42 0 44 46Z', '#c9764a') + l('M284 286 q30 -20 62 -6 M280 298 q34 -18 76 -4', '#8f4a28', 3) + c(300, 276, 3, '#40210f') + c(322, 270, 3, '#40210f') + c(342, 280, 3, '#40210f') +
          r(408, 282, 62, 30, '#f4efe6', 5) + e(439, 283, 31, 7, '#e9953a') + r(494, 288, 60, 24, '#7e8fae', 5) + e(524, 289, 30, 7, '#a03c56') + candle(388, 312, 30, '#cf2f38') + candle(482, 312, 30, '#cf2f38') +
          basket(28, 420, 74, 50) + c(48, 412, 12, '#cf2f38') + c(66, 408, 12, '#cf2f38') + c(84, 413, 12, '#cf2f38') +
          crate(146, 400, 82, 58) + cat(300, 480, '#d98a3d');
      }, spots: [[176, 138, 'up', 0.75], [320, 176, 'up', 0.75], [186, 400, 'up', 0.85], [555, 128, 'up', 0.72], [494, 226, 'up', 0.62], [560, 312, 'up', 0.7], [198, 250, 'right', 0.85], [510, 20, 'down', 0.75]] }
    ] },
    { id: 'sauna', name: 'Sauna ja piha', icon: '♨️', rooms: [
      { art: function () {
        return logWall('#b07a48', '#875a30') + floor('#9c7044', '#76502c') + r(0, 0, 600, 22, '#5f3a20') +
          windowNight(134, 82, 76, 84) +
          // the benches
          r(300, 204, 300, 24, '#dcae74', 3) + r(300, 228, 300, 60, '#a8743f') + r(262, 288, 338, 22, '#e4b981', 3) + r(262, 310, 338, 58, '#b27d46') + r(222, 368, 378, 20, '#ecc48e', 3) + r(222, 388, 378, 50, '#ba854c') +
          many(8, function (i) { return r(300 + i * 40, 228, 4, 60, '#7f5530') + r(262 + i * 46, 310, 4, 58, '#8b5f36') + r(222 + i * 50, 388, 4, 50, '#8f6238'); }) +
          // the stove, its pipe and steam
          r(94, 0, 26, 252, '#3b3f4a') + r(48, 268, 122, 152, '#4a4e59', 8) + r(66, 316, 86, 62, '#2a2d36', 5) + p('M80 372 q8 -34 28 -46 q8 22 30 46Z', '#f08a2c') +
          many(9, function (i) { return c(56 + i * 13.5, 262 - (i % 3) * 9, 13, i % 2 ? '#8b8f9a' : '#73777f'); }) +
          many(3, function (i) { return l('M' + (150 + i * 30) + ' ' + (236 - i * 14) + ' q-16 -24 4 -46 t2 -48', '#fff', 11); }).replace(/stroke-width/g, 'opacity=".32" stroke-width') +
          // bucket, whisk, towels, lamp
          basket(182, 388, 66, 58, '#c99a5e') + l('M188 386 q28 -48 54 0', '#8d5f2e', 5) + l('M232 392 l32 -44', '#8d5f2e', 7) +
          l('M560 200 l-30 -54', '#8d5f2e', 8) + e(518, 128, 26, 34, '#4d9650', 'transform="rotate(-28 518 128)"') + e(506, 116, 14, 20, '#6bb25f', 'transform="rotate(-28 506 116)"') +
          r(222, 92, 104, 8, '#5f3a20', 3) + r(232, 96, 34, 88, '#fff', 3) + r(232, 160, 34, 8, '#cf2f38') + r(280, 96, 34, 74, '#cf2f38', 3) + r(280, 146, 34, 7, '#fff') +
          r(380, 174, 52, 30, '#eef3fa', 6) + r(380, 184, 52, 6, '#5fa8e0') + lantern(478, 288) + r(346, 340, 50, 28, '#f6c9b8', 6) +
          barrel(20, 412, 62, 66) + e(300, 474, 84, 13, '#c94c46') + e(300, 474, 58, 7, '#ecd9b2');
      }, spots: [[460, 204, 'up', 0.85], [430, 288, 'up', 0.75], [540, 288, 'up', 0.72], [300, 368, 'up', 0.78], [51, 412, 'up', 0.8], [560, 368, 'up', 0.75], [172, 172, 'up', 0.68], [390, 22, 'down', 0.85]] },
      { art: function () {
        return nightSky() + c(500, 70, 34, '#fdf3cf') + p('M0 292 q90 -66 200 -24 q120 -70 240 -10 q90 -36 160 6 v160 H0Z', '#5b7ba6') +
          snowGround(340) + cottage(40, 226, 200, 142, '#a5382f') + r(176, 118, 26, 62, '#8a8d97') + r(172, 112, 34, 11, '#f1f7fd') +
          l('M190 104 q-20 -24 4 -44 t0 -40', '#dfe7f2', 13).replace('stroke-width', 'opacity=".45" stroke-width') +
          spruce(300, 372, 190) + spruce(560, 384, 260) + snowman(424, 420, 0.95) +
          // sheaf of grain for the birds, wood pile, sledge, buckets, fence
          l('M514 440 V300', '#6d4426', 8) + p('M514 330 q-34 -50 -26 -78 q26 -14 52 0 q8 28 -26 78Z', '#dcb65a') + r(499, 298, 30, 8, '#cf2f38') + c(488, 246, 9, '#cf5a3a') + c(481, 240, 6, '#39404e') +
          many(3, function (k) { return many(5 - k, function (i) { return c(40 + i * 28 + k * 14, 440 - k * 25, 14, '#c08a4b') + c(40 + i * 28 + k * 14, 440 - k * 25, 8, '#e2b679'); }); }) +
          fence(196, 402, 160) + lantern(250, 486) +
          r(384, 446, 120, 13, '#cf2f38', 5) + l('M394 459 v14 M490 459 v14 M378 476 h128 q18 0 18 -20', '#7a4a28', 6) + gift(398, 412, 44, 34, '#2f7a4a', '#ffd34d') + gift(446, 402, 48, 44, '#5fa8e0', '#fff') +
          barrel(548, 428, 44, 52) + r(544, 420, 52, 11, '#fff', 5);
      }, spots: [[96, 390, 'up', 0.7], [222, 420, 'up', 0.8], [470, 402, 'up', 0.75], [570, 420, 'up', 0.7], [240, 320, 'right', 0.8], [189, 112, 'up', 0.65], [560, 262, 'up', 0.62], [326, 420, 'up', 0.75]] }
    ] },
    { id: 'talli', name: 'Talli ja porot', icon: '🦌', rooms: [
      { art: function () {
        return boardWall('#8f5e39', '#6d4426') + floor('#9b7a4c', '#7a5c35') + r(0, 0, 600, 10, '#4f301a') + r(0, 118, 600, 14, '#5f3a20') +
          // the hayloft
          hay(20, 82, 110, 36) + hay(136, 76, 124, 42) + hay(330, 84, 96, 34) + windowNight(462, 40, 78, 58) +
          l('M276 132 V400 M316 132 V400', '#b98148', 9) + many(7, function (i) { return l('M276 ' + (166 + i * 35) + ' H316', '#b98148', 7); }) +
          horse(110, 262) + r(20, 304, 220, 100, '#a8713d') + r(12, 296, 236, 15, '#c08a4b', 3) + many(4, function (i) { return r(66 + i * 48, 311, 4, 93, '#7d5029'); }) + r(90, 330, 84, 30, '#f3e6cc', 4) +
          '<text x="132" y="353" font-size="22" font-weight="700" text-anchor="middle" fill="#5f3a20" font-family="system-ui,sans-serif">Liinu</text>' +
          // the sheep and its pen, harness, lantern
          e(470, 300, 52, 36, '#f3efe6') + many(7, function (i) { return c(430 + i * 14, 274 + (i % 2) * 6, 15, '#f3efe6'); }) + e(418, 290, 18, 23, '#4b4650') + c(412, 284, 3, '#fff') + c(422, 284, 3, '#fff') +
          r(370, 330, 216, 74, '#b27d46') + r(362, 322, 232, 13, '#cf9b5c', 3) + many(5, function (i) { return r(404 + i * 40, 335, 4, 69, '#7d5029'); }) +
          l('M566 176 q-34 40 0 82 q34 -42 0 -82', '#5a2f18', 8) + many(3, function (i) { return c(546 + i * 20, 250 - (i % 2) * -10, 7, '#ffd34d'); }) + lantern(368, 206) + r(364, 132, 6, 14, '#333') +
          hay(30, 420, 120, 60) + barrel(520, 412, 58, 66) + basket(190, 420, 70, 52) + many(4, function (i) { return p('M' + (200 + i * 15) + ' 416 l7 -26 l6 26Z', '#f08a2c'); }) +
          crate(372, 414, 90, 58) + cat(300, 482, '#eee3d2') + flags(12, 252, 146);
      }, spots: [[76, 82, 'up', 0.72], [378, 84, 'up', 0.72], [210, 296, 'up', 0.85], [560, 322, 'up', 0.68], [90, 420, 'up', 0.85], [549, 412, 'up', 0.72], [420, 414, 'up', 0.72], [450, 132, 'down', 0.72]] },
      { art: function () {
        return nightSky() + p('M0 120 q110 -70 240 -10 T600 70 v70 q-170 60 -330 4 T0 180Z', '#4fd6a0', 'opacity=".28"') + p('M0 200 q160 -60 300 -8 T600 160 v36 q-160 44 -300 6 T0 236Z', '#8a7be0', 'opacity=".22"') +
          snowGround(320) + spruce(50, 340, 220) + spruce(150, 326, 150) + spruce(556, 330, 200) +
          // a lean-to hut
          p('M196 230 L330 170 L464 230 V336 H196Z', '#7a4f2e') + p('M176 238 L330 160 L484 238 L476 250 L330 180 L184 250Z', '#f1f7fd') + r(224, 252, 212, 84, '#3b2617') + r(214, 292, 232, 12, '#b98148', 3) + r(224, 304, 212, 34, '#96633a') +
          hay(250, 262, 70, 30) + lantern(400, 292) +
          reindeer(120, 424, 0.86) + reindeer(292, 436, 0.8, '#e23a3a') +
          // Santa's sleigh with the sack
          p('M392 340 q12 86 48 92 h118 q26 -8 26 -92 h-40 q-6 40 -34 42 h-60 q-30 -4 -34 -42Z', '#c22f38') + p('M392 340 h24 q6 38 34 42 h60 q28 -2 34 -42 h40', 'none', 'stroke="#ffd34d" stroke-width="6"') +
          l('M394 462 H566 q30 -4 26 -34 M440 434 v26 M544 434 v26', '#8a5a2e', 8) +
          p('M446 384 q-14 -60 20 -76 h44 q34 18 22 76Z', '#a9824e') + r(462, 300, 54, 11, '#8a5a2e', 4) +
          crate(16, 430, 92, 54) + many(6, function (i) { return e(30 + i * 13, 428, 9, 7, '#dfe5c4'); }) + fence(196, 434, 84) + gift(300, 446, 52, 42, '#5a4a9a', '#ffd34d') + bow(326, 446, '#ffd34d');
      }, spots: [[489, 300, 'up', 0.8], [290, 262, 'up', 0.6], [354, 292, 'up', 0.66], [62, 424, 'up', 0.8], [232, 444, 'up', 0.7], [326, 440, 'up', 0.66], [50, 262, 'up', 0.66], [566, 340, 'up', 0.62]] }
    ] },
    { id: 'paja', name: 'Joulupukin paja', icon: '🎁', rooms: [
      { art: function () {
        return boardWall('#5f8a7a', '#4c7365') + floor('#b27d4a', '#875a30') + r(0, 0, 600, 20, '#4f301a') + garland(6, 300, 24, 12) + garland(300, 594, 24, 12) +
          shelf(24, 138, 250) + shelf(24, 246, 250) + shelf(330, 138, 250) +
          teddy(58, 138, 0.8) + nutcracker(112, 138, 0.62) + train(160, 138) + c(48, 226, 20, '#e23a3a') + p('M28 226 a20 20 0 0 1 40 0Z', '#fff') + nutcracker(98, 246, 0.72) + teddy(238, 246, 0.86) +
          r(344, 106, 34, 32, '#cf2f38', 3) + r(378, 106, 34, 32, '#5fa8e0', 3) + r(361, 76, 34, 30, '#ffd34d', 3) + '<g font-family="system-ui,sans-serif" font-size="22" font-weight="800" fill="#fff" text-anchor="middle"><text x="361" y="130">A</text><text x="395" y="130">B</text><text x="378" y="99">C</text></g>' +
          teddy(558, 138, 0.7) + c(496, 118, 19, '#5a4a9a') + l('M478 112 q18 14 36 0', '#ffd34d', 5) +
          // tools on the wall
          r(330, 176, 250, 92, '#c9a06a', 5) + l('M360 192 v58 M346 194 h28', '#4a4e59', 9) + l('M412 190 v32', '#8d5f2e', 9) + r(400, 222, 24, 34, '#9aa0ad', 2) + p('M450 196 h50 l-8 14 h-42Z', '#9aa0ad') + r(440, 194, 14, 22, '#8d5f2e', 4) + l('M532 192 l28 58 M560 192 l-28 58', '#cf2f38', 7) +
          // the workbench with a rocking horse, a paint pot
          r(150, 322, 340, 18, '#d7a562', 3) + r(170, 340, 300, 72, '#9a6835') + r(190, 352, 120, 48, '#7d5029', 3) + r(330, 352, 120, 48, '#7d5029', 3) + c(250, 376, 6, '#ffd34d') + c(390, 376, 6, '#ffd34d') +
          p('M196 306 q70 34 140 0', 'none', 'stroke="#cf2f38" stroke-width="9" stroke-linecap="round"') + p('M226 308 l10 -42 h46 l14 -30 l26 10 l-6 14 l-16 2 l-8 46 h-9 l-4 -24 h-34 l-10 24Z', '#f3e6cc') + r(240, 260, 32, 10, '#2f7a4a', 3) + c(306, 246, 2.5, '#222') +
          r(424, 290, 38, 32, '#dfe5ee', 3) + e(443, 290, 19, 6, '#e23a3a') + l('M446 288 l20 -34', '#8d5f2e', 5) +
          barrel(24, 372, 82, 90) + many(4, function (i) { return l('M' + (38 + i * 17) + ' 372 l' + (i * 3 - 5) + ' -38', ['#cf2f38', '#fff', '#5fa8e0', '#ffd34d'][i], 8); }) +
          crate(506, 384, 84, 82) + r(230, 440, 90, 16, '#7a4a28', 4) + r(240, 456, 10, 28, '#5f3a20') + r(300, 456, 10, 28, '#5f3a20') + gift(388, 436, 66, 46, '#2f7a4a', '#ffd34d');
      }, spots: [[65, 372, 'up', 0.78], [170, 246, 'up', 0.76], [446, 138, 'up', 0.76], [378, 322, 'up', 0.85], [548, 384, 'up', 0.9], [275, 440, 'up', 0.6], [421, 436, 'up', 0.72], [110, 20, 'down', 0.6]] },
      { art: function () {
        return r(0, 0, 600, 500, '#a8434a') + many(10, function (i) { return many(7, function (k) { return p('M' + (30 + i * 60) + ' ' + (22 + k * 58) + ' l7 9 l-7 9 l-7 -9Z', '#c4666a'); }); }) + floor('#a9744a', '#7f5230') + r(0, 0, 600, 18, '#4f301a') +
          // pigeonholes for the letters
          r(24, 96, 236, 186, '#7a4a28', 4) + many(3, function (k) { return many(3, function (i) {
            return r(34 + i * 75, 105 + k * 58, 66, 50, '#4a2b16') + (((i + k) % 3 === 1) ? '' : r(42 + i * 75, 123 + k * 58, 44, 32, '#fff8e6', 2) + l('M' + (42 + i * 75) + ' ' + (123 + k * 58) + ' l22 16 l22 -16', '#cdbb93', 2.5) + c(64 + i * 75, 141 + k * 58, 5, '#cf2f38'));
          }); }) +
          windowNight(330, 66, 110, 100, '#e9dcc0') + candelabra(385, 166) +
          // the wall map and the calendar
          r(480, 54, 98, 112, '#fff8e6', 3) + r(480, 54, 98, 28, '#cf2f38', 3) + '<text x="529" y="142" text-anchor="middle" font-size="54" font-weight="800" fill="#33261c" font-family="system-ui,sans-serif">24</text>' +
          // Santa's desk with the big book
          r(270, 292, 316, 18, '#c98d50', 3) + r(284, 310, 288, 102, '#8a5a2e') + r(300, 324, 74, 74, '#754820', 3) + r(482, 324, 74, 74, '#754820', 3) + c(337, 360, 5, '#ffd34d') + c(519, 360, 5, '#ffd34d') +
          p('M352 286 q36 -20 72 0 q36 -20 72 0 v-40 q-36 -18 -72 0 q-36 -18 -72 0Z', '#fff8e6') + l('M424 246 v40 M366 256 q24 -10 46 -2 M366 268 q24 -10 46 -2 M438 254 q24 -8 46 2 M438 266 q24 -8 46 2', '#bba982', 2.5) + candle(542, 292, 40) +
          l('M318 288 q-6 -34 16 -58', '#fff', 5) + r(306, 270, 22, 22, '#28456f', 4) +
          // rolls of paper, parcels and the mail bag
          p('M36 420 q-14 -84 20 -96 h80 q34 14 22 96Z', '#a9824e') + r(46, 316, 100, 13, '#8a5a2e', 4) + r(66, 346, 60, 40, '#fff8e6', 3) + l('M66 346 l30 22 l30 -22', '#cdbb93', 3) +
          gift(180, 352, 74, 62, '#2f7a4a', '#ffd34d') + bow(217, 352, '#ffd34d') + gift(40, 430, 92, 54, '#5fa8e0', '#fff') + gift(152, 436, 62, 46, '#ffd34d', '#cf2f38') +
          basket(500, 420, 82, 60) + many(4, function (i) { return l('M' + (516 + i * 17) + ' 418 l' + (i * 4 - 6) + ' -44', ['#cf2f38', '#2f7a4a', '#fff', '#5a4a9a'][i], 11); }) + e(350, 464, 104, 18, '#2f5f7a') + e(350, 464, 74, 11, '#ecd9b2');
      }, spots: [[142, 96, 'up', 0.76], [412, 172, 'up', 0.66], [80, 316, 'up', 0.62], [228, 346, 'up', 0.78], [292, 292, 'up', 0.8], [184, 436, 'up', 0.72], [541, 416, 'up', 0.76], [296, 18, 'down', 0.75]] }
    ] },
    { id: 'kyla', name: 'Joulukylä', icon: '⛪', rooms: [
      { art: function () {
        return nightSky() + c(90, 66, 28, '#fdf3cf') + p('M0 260 q140 -80 300 -30 t300 -10 v160 H0Z', '#4b6a96') + snowGround(312) +
          // the church
          r(236, 190, 130, 140, '#f4efe6') + p('M222 194 L301 128 L380 194Z', '#dfe9f4') + r(276, 88, 50, 110, '#f4efe6') + p('M268 90 L301 32 L334 90Z', '#5a6b80') + l('M301 12 v22 M293 19 h16', '#ffd34d', 4) + c(301, 116, 13, '#ffdf80') + l('M301 116 v-8 M301 116 h6', '#33261c', 2.5) +
          p('M288 330 v-44 q13 -18 26 0 v44Z', '#6b3f22') + many(2, function (i) { return p('M' + (250 + i * 82) + ' 290 v-44 q10 -14 20 0 v44Z', '#ffdf80'); }) +
          cottage(28, 262, 142, 104, '#c98d2f') + cottage(432, 254, 144, 108, '#a5382f') + spruce(200, 340, 130) + spruce(400, 340, 120) +
          // the graves' candles, a wall, a big tree, a sledge horse track
          r(196, 352, 212, 40, '#8d93a1', 3) + r(190, 344, 224, 13, '#f4faff', 5) + many(6, function (i) { return r(204 + i * 34, 366, 28, 11, '#a3a9b6', 2); }) + many(4, function (i) { return candle(222 + i * 52, 344, 11); }) +
          tree(84, 474, 180, 'full') + lantern(176, 456) + r(250, 440, 120, 14, '#7a4a28', 4) + r(250, 424, 120, 9, '#8d5f2e', 4) + r(262, 454, 10, 26, '#5b5f6b') + r(348, 454, 10, 26, '#5b5f6b') + r(250, 435, 120, 7, '#fff', 3) +
          crate(500, 424, 80, 58) + r(496, 416, 88, 12, '#fff', 5) + r(414, 402, 46, 78, '#cf2f38', 6) + r(410, 394, 54, 13, '#fff', 6) + r(422, 422, 30, 6, '#33261c', 2) + '<text x="437" y="456" text-anchor="middle" font-size="12" font-weight="800" fill="#fff" font-family="system-ui,sans-serif">POSTI</text>';
      }, spots: [[437, 394, 'up', 0.72], [540, 416, 'up', 0.8], [310, 424, 'up', 0.72], [246, 344, 'up', 0.6], [348, 344, 'up', 0.6], [170, 322, 'right', 0.68], [432, 316, 'left', 0.68], [84, 424, 'up', 0.6]] },
      { art: function () {
        return nightSky() + p('M0 250 q140 -50 300 -20 t300 -10 v130 H0Z', '#4b6a96') + snowGround(300) + spruce(300, 316, 210) + spruce(26, 316, 180) + spruce(582, 316, 190) +
          l('M0 62 Q150 118 300 70 T600 60', '#39404e', 3) + many(11, function (i) { return c(28 + i * 55, 72 + [10, 20, 24, 20, 8, 2, -3, -6, -5, -4, -4][i], 8, ['#ffd34d', '#e23a3a', '#7fd0ff', '#8ee08a'][i % 4]); }) +
          stall(50, 190, '#cf2f38', 'Glögi') + stall(360, 184, '#2f7a4a', 'Piparit') +
          r(74, 266, 22, 24, '#b5483c', 3) + r(104, 266, 22, 24, '#b5483c', 3) + r(168, 250, 48, 40, '#7e8590', 8) + r(186, 240, 12, 10, '#5b5f6b') +
          many(4, function (i) { return star(386 + i * 26, 272, 12).replace('#ffd34d', '#b4683a'); }) + p('M508 284 q-13 -20 0 -22 q13 2 0 22Z M508 262 m0 0', '#b4683a') +
          // the ice rink and its skaters
          e(300, 440, 270, 52, '#a9d3ef') + e(300, 440, 270, 52, 'none', 'stroke="#fff" stroke-width="9"') + l('M170 430 q80 34 180 4 M300 462 q80 8 140 -16', '#fff', 3) +
          skater(200, 440, '#5a4a9a', '#ffd34d') + skater(392, 448, '#2f7a4a', '#7fd0ff') + r(276, 366, 76, 12, '#7a4a28', 3) + r(284, 378, 9, 16, '#5b5f6b') + r(334, 378, 9, 16, '#5b5f6b') +
          barrel(8, 380, 50, 56) + r(4, 372, 58, 12, '#fff', 5) + gift(536, 376, 54, 50, '#cf2f38', '#fff') + r(532, 368, 62, 12, '#fff', 5) + lantern(296, 366).replace(/#3a3f4c/g, '#8a2f2f');
      }, spots: [[146, 290, 'up', 0.68], [240, 290, 'up', 0.62], [532, 284, 'up', 0.62], [33, 372, 'up', 0.76], [563, 368, 'up', 0.76], [334, 366, 'up', 0.62], [248, 340, 'right', 0.62], [456, 152, 'up', 0.74]] }
    ] }
  ];
  function stall(x, y, col, name) {
    return r(x + 6, y, 10, 160, '#7a4a28') + r(x + 184, y, 10, 160, '#7a4a28') + r(x + 16, y + 20, 168, 90, '#4a2b16') +
      p('M' + (x - 10) + ' ' + (y + 28) + ' L' + (x + 14) + ' ' + (y - 24) + ' H' + (x + 186) + ' L' + (x + 210) + ' ' + (y + 28) + 'Z', col) +
      many(4, function (i) { return p('M' + (x + 14 + i * 55 - i * 1.5) + ' ' + (y + 28) + ' L' + (x + 32 + i * 43) + ' ' + (y - 24) + ' h20 L' + (x + 40 + i * 53) + ' ' + (y + 28) + 'Z', '#fff'); }) +
      r(x + 6, y - 32, 188, 12, '#fff', 6) + r(x, y + 100, 200, 12, '#c98d50', 3) + r(x + 6, y + 112, 188, 48, '#9a6835') +
      '<text x="' + (x + 100) + '" y="' + (y + 145) + '" text-anchor="middle" font-size="27" font-weight="800" fill="#fff3d6" font-family="system-ui,sans-serif">' + name + '</text>';
  }
  function skater(x, y, coat, hat) {
    return l('M' + (x - 5) + ' ' + (y - 20) + ' l-6 20 M' + (x + 5) + ' ' + (y - 20) + ' l12 18', '#33261c', 6) + r(x - 13, y - 54, 26, 36, coat, 8) + c(x, y - 66, 12, '#f3cda2') +
      p('M' + (x - 12) + ' ' + (y - 68) + ' q12 -22 24 0Z', hat) + l('M' + (x - 12) + ' ' + (y - 46) + ' l-15 9 M' + (x + 12) + ' ' + (y - 46) + ' l16 5', coat, 7);
  }

  // Hats: red, and for the hard game also ones that melt into the picture.
  var HATS = [['#d62f38', '#b01f29'], ['#2f7a4a', '#1f5c36'], ['#8d5f35', '#6d4426'], ['#5b7ba6', '#40608a']];

  // An elf, feet at 0,0 and the hat's tip near y -118: grandpa, grandma, girl, boy.
  function elf(look, wave, hat) {
    hat = HATS[hat] || HATS[0];
    var coat = ['#6f7480', '#7a5a86', '#3f7f5c', '#4a6f9c'][look], hair = ['#f2f2f2', '#dfe0e6', '#c97a34', '#8a5a2e'][look];
    var out = r(-15, -14, 12, 14, '#4a2f1c', 4) + r(3, -14, 12, 14, '#4a2f1c', 4) + p('M-22 -8 q-2 -34 12 -40 h20 q14 6 12 40Z', coat) + r(-21, -24, 42, 6, '#33261c') + r(-5, -26, 10, 10, '#ffd34d', 2);
    out += wave ? l('M-17 -36 L-36 -58', coat, 10) + c(-38, -61, 7, '#cf2f38') + l('M17 -36 L36 -58', coat, 10) + c(38, -61, 7, '#cf2f38') : l('M-17 -36 L-22 -18 M17 -36 L22 -18', coat, 10);
    if (look === 1) out += c(-19, -52, 8, hair) + c(19, -52, 8, hair);
    if (look === 2) out += l('M-19 -58 q-10 14 -6 28 M19 -58 q10 14 6 28', hair, 9) + c(-25, -28, 5, '#ffd34d') + c(25, -28, 5, '#ffd34d');
    if (look === 3) out += c(-18, -62, 7, hair) + c(18, -62, 7, hair);
    out += c(0, -58, 21, '#f6cfa8') + c(-20, -56, 5, '#efbd92') + c(20, -56, 5, '#efbd92');
    if (look === 0) out += p('M-21 -56 q3 38 21 42 q18 -4 21 -42 q-10 10 -21 10 q-11 0 -21 -10Z', hair);
    out += c(-8, -61, 3.6, '#2a1a10') + c(8, -61, 3.6, '#2a1a10') + c(-7, -62, 1.2, '#fff') + c(9, -62, 1.2, '#fff') + c(-13, -52, 4.5, '#f09a8a', 'opacity=".7"') + c(13, -52, 4.5, '#f09a8a', 'opacity=".7"') + c(0, -54, 4.5, '#eaa07e');
    if (look === 1) out += '<g fill="none" stroke="#5b5f6b" stroke-width="2"><circle cx="-8" cy="-61" r="7.5"/><circle cx="8" cy="-61" r="7.5"/></g>';
    out += look === 0 ? '' : l('M-7 -46 q7 6 14 0', '#9a3a30', 2.6);
    return out + p('M-25 -68 Q-14 -98 14 -118 Q12 -92 25 -68 Q0 -78 -25 -68Z', hat[0]) + l('M-24 -69 Q0 -79 24 -69', hat[1], 6);
  }

  var DEFS = '<defs><linearGradient id="yo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#142449"/><stop offset=".6" stop-color="#3a5688"/></linearGradient>' +
    '<clipPath id="leikkaa-up"><rect x="-70" y="-150" width="140" height="150"/></clipPath><clipPath id="leikkaa-side"><rect x="0" y="-140" width="160" height="220"/></clipPath>' +
    '<clipPath id="huone"><rect width="600" height="500"/></clipPath></defs>';

  return { PLACES: PLACES, DEFS: DEFS, elf: elf };
})();
