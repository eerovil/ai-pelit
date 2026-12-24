// Sanamatka v1 (#823): the content read into items, and the phone's own English voice.
'use strict';

const plain = s => s.replace(/[.,!?]+$/, '');
// Words that keep their capital letter when they start a sentence tile.
const CAPITAL = new Set(['I', 'Leo', 'Anna', 'Tom', 'Mia', 'English', 'Finnish', 'Swedish', 'Monday', 'Sunday', 'Saturdays']);
function tilesOf(sentence) {
  return sentence.split(' ').map((w, i) => { const t = plain(w); return i || CAPITAL.has(t) ? t : t[0].toLowerCase() + t.slice(1); });
}
// British and American spelling differ, or the spelling is unfair to ask: heard and read only.
const NO_SPELLING = new Set(['colour', 'favourite', 'grey', 'neighbour', 'practise', 'realise', 'theatre', 'centre', 'travelled']);

// STOPS[grade][stop] = { place, icon, souvenir, topic, ask, rule, words, sentences, talks }
const STOPS = {};
for (const g of GRADES) {
  STOPS[g.n] = g.stops.map(([place, icon, souvenir, topic, ask, rule, words, sentences, talks]) => ({
    place, icon, souvenir, topic, ask, rule,
    words: words.map(t => {
      const [en, fi, pic = ''] = t.split('='), bare = en.replace(/^to /, '');
      return { en, fi, pic, spell: /^[A-Za-z][a-z]{2,8}$/.test(bare) && !NO_SPELLING.has(bare) ? bare : '' };
    }),
    sentences: sentences.map(t => {
      const [fi, rest] = t.split('='), [all, extra = ''] = rest.split('~'), texts = all.split('|');
      return { fi, en: texts[0], texts, orders: texts.map(tilesOf), extra };
    }),
    talks: talks.map(t => { const [en, fi, right, w1, w2, ...why] = t.split('='); return { en, fi, right, wrong: [w1, w2], why: why.join('=') }; }),
  }));
}
const gradeInfo = n => GRADES.find(g => g.n === n);

// The voice. A phone without an English one, or one that fails, shows the text instead.
const Puhe = {
  broken: false, last: null,
  voice() {
    if (this.broken) return null;
    try {
      const all = speechSynthesis.getVoices().map(v => [v, String(v.lang).replace('_', '-').toLowerCase()]);
      for (const want of ['en-gb', 'en-us', 'en']) {
        const fit = all.filter(([, l]) => l.startsWith(want)).map(([v]) => v);
        if (fit.length) return fit.find(v => v.localService) || fit[0];   // the phone's own works offline too
      }
    } catch (e) { /* no speech on this phone */ }
    return null;
  },
  volume() {
    try {
      if (localStorage.getItem('ai-pelit:_aani:mykistetty') === '1') return 0;
      const v = localStorage.getItem('ai-pelit:_aani:voimakkuus');
      return v === null || !isFinite(v) ? 1 : Math.max(0, Math.min(1, v / 100));
    } catch (e) { return 1; }
  },
  // True when the player will hear it.
  can() { return !!this.voice() && this.volume() > 0; },
  hush() { try { speechSynthesis.cancel(); } catch (e) { /* no speech */ } },
  say(text, grade, failed) {
    const voice = this.voice(), volume = this.volume();
    if (!voice || !volume) return false;
    try {
      this.hush();
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice; u.lang = voice.lang; u.volume = volume; u.rate = grade <= 3 ? 0.85 : 0.95;
      u.onerror = e => {
        if (['interrupted', 'canceled', 'not-allowed'].includes(e.error)) return;
        this.broken = true; if (failed) failed();
      };
      this.last = u;   // kept, or Chrome may drop it half way through
      speechSynthesis.speak(u);
      return true;
    } catch (e) { this.broken = true; return false; }
  },
};
try { speechSynthesis.getVoices(); } catch (e) { /* asked early, as phones list their voices late */ }

const VOLUME = { naksu: 0.5, valinta: 0.4, virhe: 0.4, loiskis: 0.5, askel: 0.5, pop: 0.6, mitali: 0.5, voitto: 0.4 };
const sound = (name, opts) => { try { AiPelitAanet.play(name, { vol: VOLUME[name], ...opts }); } catch (e) { /* silent */ } };
try { AiPelitAanet.load(['naksu', 'valinta', 'onnistui', 'virhe', 'loiskis', 'askel', 'pop', 'mitali', 'voitto']); } catch (e) { /* silent */ }
