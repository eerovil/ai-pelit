// Pukin reki: every drawing, as SVG text. A present is drawn in squares of 100 × 100.
var Kuvat = (function () {
  'use strict';
  // Paper, darker edge, ribbon, pattern. The special presents have colours of their own.
  var PAPERS = [
    ['#c9343d', '#7c161d', '#ffe08a', 'pallot'], ['#2f8a55', '#15492b', '#fff3cf', 'raidat'], ['#e9a62c', '#8a5a07', '#b0262f', 'tahdet'],
    ['#7a55b5', '#40286b', '#f6d2ff', 'pallot'], ['#2f6fb8', '#143a66', '#ffffff', 'tahdet'], ['#e2703a', '#86380f', '#fff0d0', 'raidat'],
    ['#1f9aa0', '#0b5256', '#ffe6a8', 'pallot'], ['#a8c23c', '#5b6c10', '#8c1f2a', 'raidat'], ['#c44a94', '#6d1c4d', '#ffe3f3', 'tahdet'], ['#f2ead8', '#8f7d5c', '#c9343d', 'pallot']
  ];
  var KINDS = {
    lasi: ['#bfe6f5', '#3f88a3', '#ffffff', 'raidat'], raskas: ['#66707d', '#2c333c', '#b9c2cc', ''],
    koira: ['#d9a566', '#7d4f1c', '#fff3dc', ''], kinkku: ['#f09a94', '#97413c', '#fff0ea', '']
  };
  var DEFS = '<defs>' +
    '<pattern id="pallot" width="50" height="50" patternUnits="userSpaceOnUse"><circle cx="12" cy="12" r="7" fill="#fff" opacity=".3"/><circle cx="37" cy="37" r="7" fill="#fff" opacity=".3"/></pattern>' +
    '<pattern id="raidat" width="34" height="34" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="13" height="34" fill="#fff" opacity=".22"/></pattern>' +
    '<pattern id="tahdet" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M25 11l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z" fill="#fff" opacity=".32"/></pattern>' +
    '<linearGradient id="yo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#101d3d"/><stop offset="1" stop-color="#2c4a7c"/></linearGradient></defs>';

  // Small pictures around 0,0, about 70 across: on the present and in the rules above.
  var ICONS = {
    lasi: '<path d="M-19-30H19L15-6Q12 8 0 8T-15-6Z" fill="#e9f8ff" stroke="#286a84" stroke-width="5" stroke-linejoin="round"/><path d="M-16-14H16L14-5Q11 4 0 4T-14-5Z" fill="#c9343d"/><path d="M0 8V27M-14 29H14" stroke="#286a84" stroke-width="6" stroke-linecap="round"/>',
    raskas: '<circle cx="0" cy="-19" r="11" fill="none" stroke="#2c333c" stroke-width="7"/><path d="M-17-9H17L29 29H-29Z" fill="#3d4650" stroke="#2c333c" stroke-width="4" stroke-linejoin="round"/><text y="22" font-size="23" font-weight="800" text-anchor="middle" fill="#fff" font-family="system-ui,sans-serif">kg</text>',
    koira: '<path d="M-20-20Q-36-18-31 8Q-26 14-18 4ZM20-20Q36-18 31 8Q26 14 18 4Z" fill="#6b3f14"/><ellipse cx="0" cy="0" rx="23" ry="27" fill="#c98b45"/><ellipse cx="0" cy="13" rx="13" ry="12" fill="#fff3dc"/><circle cx="-9" cy="-7" r="4" fill="#222"/><circle cx="9" cy="-7" r="4" fill="#222"/><ellipse cx="0" cy="6" rx="6" ry="4.5" fill="#222"/><path d="M0 10V15M-7 15Q0 22 7 15" fill="none" stroke="#222" stroke-width="3" stroke-linecap="round"/>',
    kinkku: '<path d="M10 10L27 27" stroke="#fff" stroke-width="11" stroke-linecap="round"/><path d="M10 10L27 27" stroke="#97413c" stroke-width="2"/><ellipse cx="-5" cy="-5" rx="26" ry="22" transform="rotate(35 -5 -5)" fill="#d9605c" stroke="#7d2b28" stroke-width="4"/><path d="M-22-12L4 14M-12-22L14 4M-22 4L4-22M-10 14L14-10" stroke="#ffd9b8" stroke-width="3" opacity=".8"/>'
  };
  function icon(kind) { return '<svg class="merkki" viewBox="-37 -37 74 74" aria-hidden="true">' + ICONS[kind] + '</svg>'; }

  // One present: paper to the edge of its squares, a ribbon along them, and a bow or its picture.
  // `big` makes the picture bigger where the present itself is small. Thin lines show the squares.
  function present(cells, kind, index, big) {
    var p = KINDS[kind] || PAPERS[index % PAPERS.length], has = {}, paper = '', edge = '', ribbon = '', seams = '', best = cells[0], most = -1;
    cells.forEach(function (c) { has[c] = true; });
    var DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    cells.forEach(function (c) {
      var x = c[0] * 100, y = c[1] * 100, near = DIRS.filter(function (d) { return has[[c[0] + d[0], c[1] + d[1]]]; });
      paper += 'M' + x + ' ' + y + 'h100v100h-100z';
      if (!has[[c[0], c[1] - 1]]) edge += 'M' + x + ' ' + y + 'h100';
      if (!has[[c[0], c[1] + 1]]) edge += 'M' + x + ' ' + (y + 100) + 'h100';
      if (!has[[c[0] - 1, c[1]]]) edge += 'M' + x + ' ' + y + 'v100';
      if (!has[[c[0] + 1, c[1]]]) edge += 'M' + (x + 100) + ' ' + y + 'v100';
      if (has[[c[0] + 1, c[1]]]) seams += 'M' + (x + 100) + ' ' + y + 'v100';
      if (has[[c[0], c[1] + 1]]) seams += 'M' + x + ' ' + (y + 100) + 'h100';
      near.forEach(function (d) { ribbon += 'M' + (x + 50) + ' ' + (y + 50) + 'l' + d[0] * 50 + ' ' + d[1] * 50; });
      if (near.length === 1) ribbon += 'M' + (x + 50) + ' ' + (y + 50) + 'l' + -near[0][0] * 50 + ' ' + -near[0][1] * 50;
      if (near.length > most) { most = near.length; best = c; }
    });
    var bx = best[0] * 100 + 50, by = best[1] * 100 + 50;
    return '<path d="' + paper + '" fill="' + p[0] + '"/>' + (p[3] ? '<path d="' + paper + '" fill="url(#' + p[3] + ')"/>' : '') +
      '<path d="' + seams + '" stroke="' + p[1] + '" stroke-width="5" opacity=".45" fill="none"/><path d="' + ribbon + '" stroke="' + p[2] + '" stroke-width="15" fill="none"/><path d="' + edge + '" stroke="' + p[1] + '" stroke-width="9" stroke-linecap="round" fill="none"/>' +
      (kind ? '<g transform="translate(' + bx + ' ' + by + ') scale(' + (big || 1) + ')"><circle r="45" fill="#fffaf0" stroke="' + p[1] + '" stroke-width="5"/>' + ICONS[kind] + '</g>'
        : '<g transform="translate(' + bx + ' ' + by + ')" fill="' + p[2] + '" stroke="' + p[1] + '" stroke-width="4" stroke-linejoin="round"><path d="M0 0Q-34-34-37-6T0 0Q34-34 37-6T0 0"/><path d="M-3 3L-20 30M3 3L20 30" stroke="' + p[2] + '" stroke-width="10"/><circle r="9"/></g>');
  }

  // The sleigh under and around a board of w × h squares of c px, its top left corner at 0,0.
  function sleigh(L, c) {
    var W = L.w * c, H = L.h * c, inside = '', lines = '';
    L.open.forEach(function (o, i) {
      if (!o) return;
      var x = i % L.w * c, y = Math.floor(i / L.w) * c;
      inside += 'M' + x + ' ' + y + 'h' + c + 'v' + c + 'h' + -c + 'z';
      lines += '<rect x="' + (x + 1.5) + '" y="' + (y + 1.5) + '" width="' + (c - 3) + '" height="' + (c - 3) + '" rx="5" fill="#51301f" stroke="#7a4e33" stroke-width="1.5"/>';
    });
    return '<path d="M' + (W * 0.2) + ' ' + H + 'v24M' + (W * 0.8) + ' ' + H + 'v24" stroke="#d9a53a" stroke-width="7"/>' +
      '<path d="M-10 ' + (H + 18) + 'Q-4 ' + (H + 27) + ' 12 ' + (H + 27) + 'H' + (W - 10) + 'Q' + (W + 14) + ' ' + (H + 27) + ' ' + (W + 13) + ' ' + (H + 6) + '" fill="none" stroke="#ffd97a" stroke-width="6" stroke-linecap="round"/>' +
      '<path d="' + inside + '" fill="#b0262f" stroke="#ffd97a" stroke-width="18" stroke-linejoin="round"/><path d="' + inside + '" fill="#b0262f" stroke="#b0262f" stroke-width="12" stroke-linejoin="round"/>' + lines;
  }
  function backdrop(w, h) {
    var out = '<rect width="' + w + '" height="' + h + '" fill="url(#yo)"/>';
    for (var i = 0; i < 26; i++) out += '<circle cx="' + (i * 137.5 % w).toFixed(0) + '" cy="' + (i * 61.8 % h).toFixed(0) + '" r="' + (1 + i % 3 * 0.6) + '" fill="#fff" opacity=".55"/>';
    return out;
  }
  return { DEFS: DEFS, icon: icon, present: present, sleigh: sleigh, backdrop: backdrop };
})();
