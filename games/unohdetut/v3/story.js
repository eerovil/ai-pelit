'use strict';
// Unohdetut v2 (#720): the story of chapter 1 as data. g.q is the step the story is at:
const Q = { HERAA: 0, PAJA: 1, KYSY: 2, MIEKKA: 3, RIIMU: 4, RISUT: 5, HIRVI: 6, ILPO: 7, LOPPU: 8 };
const GOAL = [
  'Juttele Lyylille',
  'Käy sepän pajalla',
  'Kysy sepästä: Martta ja Onni',
  'Hae miekka pajasta',
  'Seuraa laulua metsään',
  'Polta jäinen risukko pohjoisessa',
  'Etsi Hiiden hirvi korvesta',
  'Puhu Ilpolle pajalla',
  'Luku 1 on valmis',
];
const NAMES = { sina: 'Sinä', lyyli: 'Lyyli', martta: 'Martta', onni: 'Onni', ilpo: 'Seppä Ilpo', kivi: 'Riimukivi', '': '' };
const INTRO = [
  'Talvi oli pitkä. Joka yö jään yli kuului hiljainen laulu.',
  'Ja joka laulun jälkeen kylässä oli yksi vähemmän. Kukaan ei huomannut mitään.',
  'Kukaan paitsi sinä.',
];
// The people and things one can turn to. area + square; `at` says from which steps they are there.
const SPOTS = [
  { id: 'lyyli', area: 'kyla', x: 5.4, z: 11.4, label: 'Puhu' },
  { id: 'martta', area: 'kyla', x: 12.2, z: 6.4, label: 'Puhu' },
  { id: 'onni', area: 'kyla', x: 13.4, z: 12.9, label: 'Puhu', at: q => q < Q.LOPPU },
  { id: 'ilpo', area: 'kyla', x: 6.6, z: 6.5, label: 'Puhu', at: q => q >= Q.ILPO },
  { id: 'paja', area: 'kyla', x: 5.5, z: 6.2, label: 'Tutki', at: q => q < Q.ILPO },
  { id: 'ontupa', area: 'kyla', x: 14.5, z: 11.2, label: 'Tutki', at: q => q >= Q.LOPPU },
  { id: 'kivi', area: 'metsa', x: 2.5, z: 21.9, label: 'Lue' },
];
const spotThere = (s, q) => !s.at || s.at(q);
// What is said, by who one turns to and the step. A pair is [speaker, words].
function talk(id, g) {
  const q = g.q, S = 'sina';
  if (id === 'lyyli') {
    if (q === Q.HERAA) return [
      [S, 'Huomenta, Lyyli. Kuulitko sinäkin yöllä laulun?'],
      ['lyyli', '…'],
      [S, 'Et ole sanonut sanaakaan viime talven kuumeen jälkeen. Ei se mitään, pikkusisko.'],
      ['lyyli', '(Lyyli osoittaa pajaa. Sen piipusta ei nouse savua.)'],
      [S, 'Outoa. Ilpohan takoo joka aamu. Käyn katsomassa.'],
    ];
    if (q < Q.ILPO) return [['lyyli', '(Lyyli puristaa kättäsi ja katsoo metsään.)']];
    if (q === Q.ILPO) return [['lyyli', '(Lyyli katsoo Ilpoa pitkään. Hän ei hymyile.)']];
    return [['lyyli', '(Lyyli piirtää lumeen veneen. Sitten hän pyyhkii sen pois.)'], [S, 'Mistä sinä tiesit Onnin veneestä?'], ['lyyli', '…']];
  }
  if (id === 'martta') {
    if (q < Q.KYSY) return [['martta', 'Huomenta! Onpa taas hiljaista. Melkein kuin jotain puuttuisi.']];
    if (q === Q.KYSY) return [
      [S, 'Martta, missä seppä on?'],
      ['martta', 'Mikä seppä? Ei Hiljalassa ole koskaan ollut seppää.'],
      [S, 'Ilpohan takoi sinun patasi!'],
      ['martta', 'Se pata… Kumma. En muista, mistä se on tullut.'],
    ];
    if (q < Q.ILPO) return [['martta', 'Se laulu? Kyllä minä sen kuulin. Se tuli pohjoisesta, metsän takaa. Kaunis ääni. Nuori.']];
    if (q === Q.ILPO) return [['martta', 'Ilpo on takonut täällä kolmekymmentä vuotta. Miksi sinä sitä kysyt?']];
    return [['martta', 'Kuka Onni? Se rantatupa on ollut aina tyhjä.']];
  }
  if (id === 'onni') {
    if (q < Q.KYSY) return [['onni', 'Jää on vielä paksua. Kohta pääsee veneellä järvelle!']];
    if (q === Q.KYSY) return [
      [S, 'Onni, oletko nähnyt Ilpoa?'],
      ['onni', 'Ketä? En tunne ketään Ilpoa.'],
      [S, 'Seppää! Sinun parasta kaveriasi!'],
      ['onni', 'Tuo paja on ollut tyhjillään niin kauan kuin muistan. Voitko sinä hyvin?'],
    ];
    if (q < Q.ILPO) return [['onni', 'Pohjoisessa on Hiiden korpi. Vaari sanoi, että siellä juoksee hirvi, jonka Hiisi teki lahopuusta.']];
    return [['onni', 'Ilpo lupasi takoa veneeseen uudet hankaimet. Hyvä mies, paras kaverini!'], ['onni', 'Näin muuten unta, että joku lauloi minun nimeäni.']];
  }
  if (id === 'ilpo') {
    if (q === Q.ILPO) return [
      ['ilpo', 'No, mitä sinä siinä tuijotat? Kuin olisit aaveen nähnyt.'],
      [S, 'Ilpo! Sinä olit poissa. Kukaan ei muistanut sinua!'],
      ['ilpo', 'Poissa? Nukuin vain huonosti. Uneksin mustasta joesta. Joku lauloi sen toisella rannalla.'],
      ['ilpo', 'Ääni oli tuttu. En vain muista, kenen.'],
      [S, 'Se, joka laulaa, vie ihmisiltä nimen. Minä otan selvää, kuka se on.'],
      ['ilpo', 'Pidä miekka. Taon sinulle vielä paremman.'],
    ];
    return [['ilpo', 'Onni? Ei sano mitään. Mutta tein hankaimet veneeseen, enkä muista kenelle…']];
  }
  if (id === 'paja') {
    if (q === Q.PAJA) return [
      ['', 'Ahjo on kylmä. Pöydällä on pölyä kuin vuosien ajalta.'],
      [S, 'Ilpo oli täällä vielä eilen! Missä kaikki hänen tavaransa ovat?'],
      [S, 'Pitää kysyä muilta.'],
    ];
    if (q === Q.MIEKKA) return [
      ['', 'Oven takana seinällä roikkuu miekka. Kahvaan on kaiverrettu sinun nimesi.'],
      [S, 'Ilpo lupasi tämän syntymäpäivälahjaksi. Hän oli olemassa!'],
      [S, 'Laulu tuli pohjoisesta. Jos kukaan muu ei muista, minä haen hänet takaisin.'],
    ];
    if (q < Q.PAJA) return [['', 'Sepän paja. Piipusta ei nouse savua.']];
    return [['', 'Paja on tyhjä. Ovi narisee tuulessa.']];
  }
  if (id === 'ontupa') return [['', 'Onnin tupa on tyhjä. Pöydällä on kaksi kuppia, ja toisessa on vielä lämmintä teetä.'], [S, 'Minä muistan sinut, Onni. Odota vain.']];
  if (id === 'kivi') {
    if (g.fire) return [['kivi', 'TULI. Sana on nyt sinun.']];
    return [
      ['', 'Kiveen on hakattu vanha sana. Se hehkuu, kun kosket sitä.'],
      ['kivi', 'TULI'],
      [S, 'Sana lämmittää kättä. Uskallanko sanoa sen ääneen?'],
      ['', 'Opit tulen sanan! Se polttaa vihollisia ja sulattaa jäisen risukon.'],
    ];
  }
  return [];
}
// The story moves on once the words have been read to the end.
function heard(g, id) {
  if (id === 'lyyli' && g.q === Q.HERAA) g.q = Q.PAJA;
  else if (id === 'paja' && g.q === Q.PAJA) g.q = Q.KYSY;
  else if ((id === 'martta' || id === 'onni') && g.q === Q.KYSY) {
    if (!g.met.includes(id)) g.met.push(id);
    if (g.met.length === 2) g.q = Q.MIEKKA;
  } else if (id === 'paja' && g.q === Q.MIEKKA) { g.sword = true; g.q = Q.RIIMU; }
  else if (id === 'kivi' && !g.fire) { g.fire = true; g.heroes[0].word = 3; if (g.q === Q.RIIMU) g.q = Q.RISUT; }
  else if (id === 'ilpo' && g.q === Q.ILPO) g.q = Q.LOPPU;
}
const NAME_FOUND = [
  'Hirvi hajoaa lahopuuksi ja oksiksi. Sen sisällä hehkuu yksi sana.',
  'Se on nimi. Sanot sen ääneen: Ilpo.',
  'Kaukana Hiljalassa syttyy ahjo.',
];
const THE_END = [
  'Sinä yönä laulu kuului taas. Se oli lähempänä.',
  'Aamulla Onnin rantatupa oli tyhjä. Kukaan ei muistanut Onnia.',
  'Paitsi sinä. Ja ehkä Lyyli, joka ei sano mitään.',
  'Luku 1 päättyy. Tarina jatkuu järvelle pelin tulevassa versiossa.',
];

// The Worker imports these classic scripts as modules.
if (typeof window === 'undefined') Object.assign(globalThis, { Q, SPOTS, spotThere, heard });
