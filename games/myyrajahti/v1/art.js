'use strict';
// The critters and the hammer, drawn as SVG. `.dizzy` on the critter swaps its eyes.
const EYES = (x1, x2, y) => `<g class="eyes" fill="#1d1512"><ellipse cx="${x1}" cy="${y}" rx="4.6" ry="5.6"/><ellipse cx="${x2}" cy="${y}" rx="4.6" ry="5.6"/>
<g fill="#fff"><circle cx="${x1 + 1.5}" cy="${y - 2}" r="1.7"/><circle cx="${x2 + 1.5}" cy="${y - 2}" r="1.7"/></g></g>
<g class="stars" fill="none" stroke="#1d1512" stroke-width="3" stroke-linecap="round">${[x1, x2].map(x => `<path d="M${x - 5} ${y - 5}l10 10m0-10l-10 10"/>`).join('')}</g>`;

function moleArt(fur, dark, belly, extra = '') {
  return `<svg viewBox="0 0 100 120"><path d="M12 125V52C12 22 28 8 50 8s38 14 38 44v73z" fill="${fur}" stroke="${dark}" stroke-width="3"/>
<path d="M22 60c0-28 10-42 24-45-20 0-30 14-30 38v60h6z" fill="#fff" opacity=".16"/>
<ellipse cx="50" cy="100" rx="25" ry="31" fill="${belly}"/>
<g stroke="${dark}" stroke-width="1.8" stroke-linecap="round"><path d="M27 55l-14-4M27 60l-15 2M73 55l14-4M73 60l15 2"/></g>
<ellipse cx="50" cy="57" rx="22" ry="15" fill="${belly}"/>
<path d="M44 66h12v8q0 2-2 2h-8q-2 0-2-2z" fill="#fff" stroke="#8d7a6a" stroke-width="1.3"/><path d="M50 66v9" stroke="#8d7a6a" stroke-width="1.3"/>
<path d="M36 63q7 7 14 1 7 6 14-1" fill="none" stroke="${dark}" stroke-width="2.4" stroke-linecap="round"/>
<ellipse cx="50" cy="49" rx="9.5" ry="7.5" fill="#f2798f" stroke="#b84a63" stroke-width="1.6"/><ellipse cx="47" cy="46.500" rx="3" ry="2" fill="#fff" opacity=".7"/>
${EYES(34, 66, 35)}
<g fill="#f4a9a0" stroke="#b86a62" stroke-width="1.6"><path d="M8 90c-3-9 5-15 12-12s10 9 7 16-16 6-19-4z"/><path d="M92 90c3-9-5-15-12-12s-10 9-7 16 16 6 19-4z"/></g>${extra}</svg>`;
}

const SPIKES = (() => {
  let d = '';
  for (let i = 0; i <= 14; i++) {
    const a = Math.PI * (1.12 - i / 14 * 1.24), r = i % 2 ? 37 : 52;
    d += (i ? 'L' : 'M') + (50 + Math.cos(a) * r).toFixed(1) + ' ' + (56 - Math.sin(a) * r).toFixed(1);
  }
  return d + 'L92 125H8z';
})();

// The hedgehog must read as "hands off" at a glance: red spikes, a frown and a no-entry sign.
const ART = {
  mole: moleArt('#7a5340', '#46291d', '#c79a7b'),
  gold: moleArt('#ffc928', '#a86b00', '#fff0a8',
    '<path d="M31 14l-3-17 12 8L50-9l10 14 12-8-3 17z" fill="#ff5d6c" stroke="#9c2338" stroke-width="2.4" stroke-linejoin="round"/>'),
  hedgehog: `<svg viewBox="0 0 100 120"><path d="${SPIKES}" fill="#d92b2b" stroke="#6d0f14" stroke-width="3" stroke-linejoin="round"/>
<g stroke="#ffb3a6" stroke-width="2.500" stroke-linecap="round"><path d="M50 12v9M30 17l4 8M70 17l-4 8M15 33l8 5M85 33l-8 5M9 54l9 1M91 54l-9 1"/></g>
<path d="M22 125V66c0-20 13-31 28-31s28 11 28 31v59z" fill="#ffe3bd" stroke="#b98f5f" stroke-width="2"/>
<g fill="#ff9d8a" opacity=".7"><circle cx="31" cy="72" r="5.500"/><circle cx="69" cy="72" r="5.500"/></g>
<ellipse cx="50" cy="66" rx="6.500" ry="5.500" fill="#23263a"/><g stroke="#6d0f14" stroke-width="3.4" stroke-linecap="round"><path d="M30 44l13 5M70 44l-13 5"/></g>
${EYES(38, 62, 56)}
<circle cx="50" cy="95" r="21" fill="#e01b24" stroke="#fff" stroke-width="4"/><rect x="36" y="90" width="28" height="10" rx="2" fill="#fff"/></svg>`,
};

const HAMMER = `<svg viewBox="0 0 120 120"><path d="M56 58l50 50" stroke="#6b3f1d" stroke-width="15" stroke-linecap="round"/><path d="M56 58l50 50" stroke="#c98647" stroke-width="9" stroke-linecap="round"/>
<g transform="rotate(-45 46 48)"><rect x="8" y="26" width="76" height="44" rx="9" fill="var(--mine)" stroke="#3a1b20" stroke-width="4"/><path d="M22 28v40M70 28v40" stroke="#3a1b20" stroke-width="3" opacity=".5"/><rect x="26" y="32" width="40" height="8" rx="4" fill="#fff" opacity=".45"/></g></svg>`;
