// Lukumetsä: the pictures, and numbers as HTML.
var Kuvat = (function () {
  'use strict';
  var COLORS = ['#8a5fc7', '#e0733d', '#3f9d8f', '#c94f7c', '#5b7fd4', '#93a83a'];
  // The animals of each grade's twelve places. Only signs an older phone also has.
  var ANIMALS = [null,
    ['🐰 Jänis', '🐞 Leppäkerttu', '🐿️ Orava', '🦔 Siili', '🐝 Mehiläinen', '🐭 Hiiri', '🐌 Etana', '🦋 Perhonen', '🐜 Muurahainen', '🐛 Toukka', '🐦 Lintu', '🦊 Kettu'],
    ['🐣 Tipu', '🐔 Kana', '🐷 Possu', '🐮 Lehmä', '🐑 Lammas', '🐐 Vuohi', '🐱 Kissa', '🐶 Koira', '🦆 Ankka', '🦃 Kalkkuna', '🐓 Kukko', '🐴 Hevonen'],
    ['🐸 Sammakko', '🐟 Kala', '🐢 Kilpikonna', '🦀 Rapu', '🦐 Katkarapu', '🐠 Koralli\u00adkala', '🦑 Kalmari', '🐙 Mustekala', '🦢 Joutsen', '🦈 Hai', '🐬 Delfiini', '🐳 Valas'],
    ['🦓 Seepra', '🦒 Kirahvi', '🐗 Villisika', '🐘 Norsu', '🦂 Skorpioni', '🐪 Dromedaari', '🦏 Sarvikuono', '🐃 Puhveli', '🦛 Virtahepo', '🦅 Kotka', '🐆 Leopardi', '🦁 Leijona'],
    ['🐒 Apina', '🦎 Lisko', '🦜 Papukaija', '🐍 Käärme', '🐨 Koala', '🦇 Lepakko', '🐼 Panda', '🕷️ Hämähäkki', '🐊 Krokotiili', '🦚 Riikinkukko', '🦍 Gorilla', '🐅 Tiikeri'],
    ['🐧 Pingviini', '🦌 Hirvi', '🦉 Pöllö', '🦡 Mäyrä', '🐏 Pässi', '🐕 Rekikoira', '🐺 Susi', '🐻 Karhu', '🦕 Pitkäkaula', '🦖 Dinosaurus', '🦄 Yksisarvinen', '🐉 Lohikäärme']];
  function animal(g, i) { var s = ANIMALS[g][i], at = s.indexOf(' '); return { pic: s.slice(0, at), name: s.slice(at + 1) }; }
  // 3/4 becomes a stacked fraction.
  function html(text) { return String(text).replace(/(\d+)\/(\d+)/g, '<span class="mu"><b>$1</b><b>$2</b></span>'); }

  function monster(k) {
    var c = COLORS[k % COLORS.length], eyes = k % 3 === 0 ? [60] : k % 3 === 1 ? [44, 76] : [36, 60, 84];
    return '<svg viewBox="0 0 120 120"><ellipse cx="60" cy="114" rx="40" ry="6" fill="#0003"/>' +
      '<path d="M30 40 L18 10 L44 28 M90 40 L102 10 L76 28" fill="#fff3d2" stroke="#33261c" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M16 108 Q8 24 60 22 Q112 24 104 108 L90 98 L76 110 L60 98 L44 110 L30 98 Z" fill="' + c + '" stroke="#33261c" stroke-width="3.5" stroke-linejoin="round"/>' +
      eyes.map(function (x) { return '<circle cx="' + x + '" cy="54" r="12" fill="#fff" stroke="#33261c" stroke-width="2.5"/><circle cx="' + (x - 4) + '" cy="56" r="5" fill="#33261c"/>'; }).join('') +
      '<path d="M38 76 Q60 94 82 76 Z" fill="#33261c"/><path d="M46 77 l5 7 5-5 M64 80 l5 5 5-8" fill="#fff"/></svg>';
  }
  var GATE = '<svg viewBox="0 0 90 130"><path d="M8 128 V50 L45 16 L82 50 V128 Z" fill="#b9814c" stroke="#5c3b1e" stroke-width="4"/><path d="M0 54 L45 8 L90 54" fill="none" stroke="#a8322b" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/><path d="M26 128 V86 Q45 66 64 86 V128 Z" fill="#5c3b1e"/><circle cx="45" cy="54" r="10" fill="#ffe27a" stroke="#5c3b1e" stroke-width="3"/></svg>';
  var FROG = '<svg viewBox="0 0 80 60"><path d="M10 54 Q-2 40 14 34 Q18 14 40 14 Q62 14 66 34 Q82 40 70 54 Z" fill="#63b53f" stroke="#2b5a20" stroke-width="3"/><circle cx="25" cy="14" r="11" fill="#63b53f" stroke="#2b5a20" stroke-width="3"/><circle cx="55" cy="14" r="11" fill="#63b53f" stroke="#2b5a20" stroke-width="3"/><circle cx="26" cy="14" r="5" fill="#17301a"/><circle cx="56" cy="14" r="5" fill="#17301a"/><path d="M24 34 Q40 46 56 34" fill="none" stroke="#2b5a20" stroke-width="3" stroke-linecap="round"/></svg>';
  var TREE = '<svg viewBox="0 0 60 100"><rect x="25" y="70" width="10" height="30" fill="#7a5230"/><path d="M30 2 L52 40 H42 L58 74 H2 L18 40 H8 Z" fill="#2f7d4a"/></svg>';
  function cauldron(target) {
    return '<svg viewBox="0 0 240 200"><path d="M60 196 L84 170 M180 196 L156 170 M120 198 V172" stroke="#7a4a22" stroke-width="12" stroke-linecap="round"/><path d="M92 198 Q104 168 120 190 Q138 164 148 198 Z" fill="#ff9d2e"/>' +
      '<path d="M28 62 Q14 172 120 176 Q226 172 212 62 Z" fill="#2b2f38" stroke="#14161b" stroke-width="5"/><ellipse cx="120" cy="62" rx="96" ry="22" fill="#14161b"/><ellipse cx="120" cy="64" rx="84" ry="16" fill="#7ad04e"/><circle cx="86" cy="60" r="9" fill="#a8ec7e"/><circle cx="146" cy="66" r="12" fill="#a8ec7e"/><circle cx="118" cy="58" r="6" fill="#d2ffb4"/>' +
      '<rect x="62" y="92" width="116" height="56" rx="12" fill="#fff3d2"/><text x="120" y="133" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="800" font-size="36" fill="#33261c">' + target + '</text></svg>';
  }
  // The picture beside an explanation: ten-frames, rows of dots, or a bar in parts.
  function figure(p) {
    if (!p) return '';
    var i, out = '', a = p[1], b = p[2];
    if (p[0] === 'dots') {
      for (i = 0; i < a * b; i++) out += '<i' + (Math.floor(i / b) >= 5 ? ' class="b"' : '') + '></i>';
      return '<div class="kuvio" style="grid-template-columns:repeat(' + b + ',14px)">' + out + '</div>';
    }
    if (p[0] === 'bar') {
      for (i = 0; i < b; i++) out += '<i class="' + (i < a ? '' : 't') + '"></i>';
      return '<div class="kuvio palkki" style="grid-template-columns:repeat(' + b + ',minmax(4px,1fr))">' + out + '</div>';
    }
    for (var f = 0; f < (a + b > 10 ? 2 : 1); f++) {
      out += '<div class="kuvio" style="grid-template-columns:repeat(5,14px)">';
      for (i = f * 10; i < f * 10 + 10; i++) out += '<i class="' + (i < a ? '' : i < a + b ? 'b' : 't') + '"></i>';
      out += '</div>';
    }
    return '<div class="kympit">' + out + '</div>';
  }
  return { animal: animal, html: html, monster: monster, GATE: GATE, FROG: FROG, TREE: TREE, cauldron: cauldron, figure: figure };
})();
