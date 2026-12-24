// The programs: their text form, the runner, their length and their Python view.
//
// A program is { m: [...], A: [...], B: [...] }: the main list and the player's own commands.
// Its text form is used for the puzzles' answers and for the saves:
//   e forward   < left   > right   p pick   w water   A B own commands
//   3(...) repeat   x(...) repeat x times   @S(...) repeat until   ?P(...)(...) if, otherwise
//   =3 set x   +1 -1 add to x   |A=... an own command's blocks, after the main list
// Conditions: P a carrot here, T no carrot here, K a dry plant here, S blocked ahead, M on the flag.
const Kieli = (() => {
  'use strict';
  const EHDOT = {
    P: { fi: 'tässä on porkkana', py: 'porkkana_tassa()' },
    T: { fi: 'tässä ei ole porkkanaa', py: 'not porkkana_tassa()' },
    K: { fi: 'tässä on kuiva kasvi', py: 'kuiva_kasvi_tassa()' },
    S: { fi: 'edessä on este', py: 'este_edessa()' },
    M: { fi: 'olen lipulla', py: 'lipulla()' },
  };
  const TEOT = { e: 'eteen', '<': 'vasemmalle', '>': 'oikealle', p: 'poimi', w: 'kastele' };
  const RAJA = 700; // steps before a program counts as never ending
  const SUUNNAT = { '^': 0, '>': 1, v: 2, '<': 3 };
  const DR = [-1, 0, 1, 0], DC = [0, 1, 0, -1];

  function lue(text) {
    const parts = String(text).split('|'), prog = { m: [], A: [], B: [] };
    parts.forEach((part, k) => {
      const name = k ? part[0] : 'm';
      if (k && !/^[AB]=/.test(part)) throw new Error('oma komento');
      const s = k ? part.slice(2) : part;
      let i = 0;
      const lista = () => {
        const out = [];
        while (i < s.length && s[i] !== ')') out.push(pala());
        return out;
      };
      const sulut = () => {
        if (s[i++] !== '(') throw new Error('( puuttuu');
        const b = lista();
        if (s[i++] !== ')') throw new Error(') puuttuu');
        return b;
      };
      const pala = () => {
        const c = s[i++];
        if (TEOT[c]) return { c };
        if (c === 'A' || c === 'B') {
          // B may use A; nothing else inside an own command, so none can call itself.
          if (name === c || name === 'A') throw new Error('kutsuu itseään');
          return { c };
        }
        if (/[2-9x]/.test(c)) return { c: 'n', n: c === 'x' ? 'x' : +c, b: sulut() };
        if (c === '@' || c === '?') {
          const q = s[i++];
          if (!EHDOT[q]) throw new Error('ehto');
          return c === '@' ? { c, q, b: sulut() } : { c, q, b: sulut(), e: sulut() };
        }
        if (c === '=' && /\d/.test(s[i])) return { c, n: +s[i++] };
        if ((c === '+' || c === '-') && /[12]/.test(s[i])) return { c: '+', n: (c === '-' ? -1 : 1) * s[i++] };
        throw new Error('tuntematon ' + c);
      };
      prog[name] = lista();
      if (i < s.length) throw new Error('ylimääräinen )');
    });
    return prog;
  }

  const kirjoitaLista = (l) => l.map((b) =>
    b.c === 'n' ? b.n + '(' + kirjoitaLista(b.b) + ')'
      : b.c === '@' ? '@' + b.q + '(' + kirjoitaLista(b.b) + ')'
        : b.c === '?' ? '?' + b.q + '(' + kirjoitaLista(b.b) + ')(' + kirjoitaLista(b.e) + ')'
          : b.c === '=' ? '=' + b.n
            : b.c === '+' ? (b.n < 0 ? '-' : '+') + Math.abs(b.n)
              : b.c).join('');
  const kirjoita = (p) => kirjoitaLista(p.m) + ['A', 'B'].map((k) => (p[k].length ? '|' + k + '=' + kirjoitaLista(p[k]) : '')).join('');

  const pituus = (l) => l.reduce((n, b) => n + 1 + pituus(b.b || []) + pituus(b.e || []), 0);
  const koko = (p) => pituus(p.m) + pituus(p.A) + pituus(p.B);
  // Read list by list: in the whole text '|A=3(...)' would look like setting x to 3.
  const kayttaaX = (p) => [p.m, p.A, p.B].some((l) => /[x+\-]|=\d/.test(kirjoitaLista(l)));

  // A garden: rows split by '/', the robot as ^ > v <, or after '@' as row, column, direction.
  // . free, # bush, P one carrot, 2-5 a pile of carrots, K a dry plant, F the flag.
  function puutarha(text) {
    const [map, at] = text.split('@'), rows = map.split('/');
    const g = { h: rows.length, w: rows[0].length, s: [], r: 0, k: 0, d: 1 };
    rows.forEach((row, r) => [...row].forEach((ch, k) => {
      if (ch in SUUNNAT) { g.r = r; g.k = k; g.d = SUUNNAT[ch]; ch = '.'; }
      g.s.push(ch === 'P' ? { p: 1 } : /[2-5]/.test(ch) ? { p: +ch } : ch === 'K' ? { kuiva: 1 } : ch === 'F' ? { lippu: 1 } : ch === '#' ? { este: 1 } : {});
    }));
    if (at) { g.r = +at[0]; g.k = +at[1]; g.d = SUUNNAT[at[2]]; }
    return g;
  }

  // Runs the program in one garden to its end. Every entry of `jalki` is the state after one
  // step: the block's place, what it did, where the robot is, and the cell it changed.
  function aja(prog, map) {
    const g = puutarha(map), jalki = [];
    let { r, k, d } = g, x = 0;
    const cell = () => g.s[r * g.w + k];
    const vapaa = () => {
      const nr = r + DR[d], nk = k + DC[d];
      return nr >= 0 && nk >= 0 && nr < g.h && nk < g.w && !g.s[nr * g.w + nk].este;
    };
    const ehto = (q) => (q === 'P' ? !!cell().p : q === 'T' ? !cell().p : q === 'K' ? !!cell().kuiva : q === 'S' ? !vapaa() : !!cell().lippu);
    const merkitse = (paikka, t, more) => {
      jalki.push(Object.assign({ paikka, t, r, k, d, x }, more));
      if (more && more.virhe) throw jalki;
      if (jalki.length >= RAJA) { jalki[jalki.length - 1].virhe = 'loputon'; throw jalki; }
    };
    const suorita = (lista, polku) => lista.forEach((b, i) => {
      const me = polku + '.' + i, c = b.c;
      if (c === 'e') {
        if (!vapaa()) merkitse(me, c, { virhe: 'este' });
        r += DR[d]; k += DC[d];
        merkitse(me, c);
      } else if (c === '<' || c === '>') {
        d = (d + (c === '<' ? 3 : 1)) % 4;
        merkitse(me, c);
      } else if (c === 'p') {
        if (!cell().p) merkitse(me, c, { virhe: 'poimi' });
        cell().p--;
        merkitse(me, c, { muutos: r * g.w + k });
      } else if (c === 'w') {
        if (!cell().kuiva) merkitse(me, c, { virhe: 'kastele' });
        cell().kuiva = 0;
        merkitse(me, c, { muutos: r * g.w + k });
      } else if (c === 'A' || c === 'B') {
        merkitse(me, c);
        suorita(prog[c], c);
      } else if (c === 'n') {
        for (let j = 0, n = b.n === 'x' ? x : b.n; j < n; j++) {
          merkitse(me, c, { kierros: j + 1, kaikki: n });
          suorita(b.b, me + '.b');
        }
      } else if (c === '@') {
        for (;;) {
          const on = ehto(b.q);
          merkitse(me, c, { on });
          if (on) break;
          suorita(b.b, me + '.b');
        }
      } else if (c === '?') {
        const on = ehto(b.q);
        merkitse(me, c, { on });
        suorita(on ? b.b : b.e, me + (on ? '.b' : '.e'));
      } else {
        x = c === '=' ? b.n : x + b.n;
        merkitse(me, c);
      }
    });
    let virhe = null;
    try { suorita(prog.m, 'm'); } catch (e) {
      if (e !== jalki) throw e;
      virhe = jalki[jalki.length - 1].virhe;
    }
    const sum = (f) => g.s.reduce((n, c) => n + (f(c) || 0), 0);
    const jai = { porkkanat: sum((c) => c.p), kuivat: sum((c) => c.kuiva), lippu: g.s.some((c) => c.lippu) && !cell().lippu };
    return { jalki, virhe, jai, r, k, ok: !virhe && !jai.porkkanat && !jai.kuivat && !jai.lippu };
  }

  // The same program as Python a computer would run, given the robot's commands.
  function python(prog) {
    const out = [];
    const teksti = (l, s) => {
      if (!l.length) out.push(s + 'pass');
      l.forEach((b) => {
        const c = b.c;
        if (TEOT[c]) out.push(s + TEOT[c] + '()');
        else if (c === 'A' || c === 'B') out.push(s + 'oma_' + c.toLowerCase() + '()');
        else if (c === 'n') { out.push(s + 'for kerta in range(' + b.n + '):'); teksti(b.b, s + '    '); }
        else if (c === '@') { out.push(s + 'while not ' + EHDOT[b.q].py.replace(/^not (.*)/, '(not $1)') + ':'); teksti(b.b, s + '    '); }
        else if (c === '?') {
          out.push(s + 'if ' + EHDOT[b.q].py + ':'); teksti(b.b, s + '    ');
          if (b.e.length) { out.push(s + 'else:'); teksti(b.e, s + '    '); }
        } else if (c === '=') out.push(s + 'x = ' + b.n);
        else out.push(s + 'x = x ' + (b.n < 0 ? '- ' : '+ ') + Math.abs(b.n));
      });
    };
    const text = kirjoita(prog);
    if (kayttaaX(prog)) out.push('x = 0');
    ['A', 'B'].forEach((k) => {
      if (!prog[k].length && !text.split('|').some((p, i) => p.slice(i ? 2 : 0).includes(k))) return;
      out.push('def oma_' + k.toLowerCase() + '():');
      if (/[+\-]|=\d/.test(kirjoitaLista(prog[k]))) out.push('    global x');
      teksti(prog[k], '    ');
      out.push('');
    });
    if (prog.m.length) teksti(prog.m, '');
    return out.join('\n');
  }

  return { EHDOT, TEOT, lue, kirjoita, koko, kayttaaX, puutarha, aja, python };
})();
