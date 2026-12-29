'use strict';
// Halkosavotta: the orders, the trees, the tools and everything that sets the money and the pace. Only data.
// x goes right, z toward the camera, metres. The forest is at the top of the map, the yard at the bottom.
const W_ = 32, D_ = 42, YARD = 31;   // the map's width and depth; the yard starts here
// The yard's places: trunks wait on the deck, are sawn on the horse, split on the block and stacked in the shed.
const DECK = [9, 34.3], HORSE = [9, 37], BLOCK = [15.5, 37], SHED = [21.5, 36];
const YARD_SOLID = [[7.4, 33.8, 10.6, 34.8], [8, 36.7, 12.6, 37.3], [15.1, 36.6, 15.9, 37.4], [20.3, 35.2, 22.7, 36.4], [26, 31.6, 31, 35.4]];
const T_ = 0.9;   // how long a log should be

// r: a trunk's thickness (radius), n: how many logs it gives, tough: how hard its logs split, knots: how many each log may have.
const KINDS = {
  koivu: { name: 'Koivu', it: 'koivu', r: [0.13, 0.17], n: [4, 4], tough: 1.5, knots: 0 },
  kuusi: { name: 'Kuusi', it: 'kuusi', r: [0.14, 0.19], n: [4, 5], tough: 1.7, knots: 2 },
  manty: { name: 'Mänty', it: 'mänty', r: [0.19, 0.24], n: [5, 5], tough: 2.1, knots: 1 },
};
// need: trunks ordered; kinds: what grows there; trees: how many; road: [x, z] from the yard up; bumps: at which z on the road;
// river: [z0, z1], crossed by a bridge on the road; storm: how many trees have already fallen.
const JOBS = [
  { name: 'Mummon sauna', who: 'Mummo', news: 'Sauna lämpiää lauantaina, kunhan on koivuhalkoja.', need: 2, pay: 90, kinds: ['koivu'], trees: 20, stones: 3,
    road: [[6, 33], [8, 27], [13, 18], [15, 8], [15, 3]], bumps: [], gap: 3.3 },
  { name: 'Naapurin takka', who: 'Naapuri', news: 'Metsätiessä on kuoppia. Aja niistä hiljaa.', need: 3, pay: 130, kinds: ['koivu', 'koivu', 'kuusi'], trees: 26, stones: 5,
    road: [[6, 33], [6, 26], [12, 19], [21, 14], [22, 4]], bumps: [25, 17], gap: 3 },
  { name: 'Mökin hella', who: 'Mökkiläinen', news: 'Tiheä kuusikko. Katso, minne puu mahtuu kaatumaan.', need: 3, pay: 170, kinds: ['kuusi'], trees: 40, stones: 4,
    road: [[6, 33], [12, 25], [10, 16], [18, 9], [18, 3]], bumps: [21, 12], gap: 2.4 },
  { name: 'Myrskyn jäljet', who: 'Metsänhoitaja', news: 'Myrsky kaatoi osan puista valmiiksi. Ne pitää hakea pois.', need: 4, pay: 220, kinds: ['kuusi', 'koivu', 'manty'], trees: 28, stones: 5, storm: 3,
    road: [[6, 33], [9, 26], [19, 20], [12, 11], [12, 3]], bumps: [23, 14, 8], gap: 2.8 },
  { name: 'Joen takana', who: 'Lauttamies', news: 'Paras metsä on joen toisella puolella. Silta kestää kyllä.', need: 4, pay: 270, kinds: ['koivu', 'manty'], trees: 30, stones: 4, river: [20, 22.4],
    road: [[6, 33], [16, 26], [16, 17], [10, 10], [10, 3]], bumps: [24, 13], gap: 2.8 },
  { name: 'Talven puut', who: 'Koko kylä', news: 'Vanhoja mäntyjä. Näillä pidetään kylä lämpimänä koko talvi.', need: 5, pay: 350, kinds: ['manty', 'manty', 'kuusi'], trees: 32, stones: 6, river: [15, 17], storm: 1,
    road: [[6, 33], [8, 26], [20, 20], [20, 12], [12, 7], [12, 3]], bumps: [28, 23, 10], gap: 2.8 },
];
// Tools: the dearest one owned of each line is the one in use. rate: how fast it saws, motor: held down instead of stroked, tape: shows where to cut.
// power: how hard the axe hits, wedge: a machine that presses a log in four. cap: trunks on the trailer, reach: how far it loads from (m).
const SHOP = [
  { id: 'pokasaha', line: 'saha', name: 'Pokasaha', price: 0, rate: 1, tell: 'Pitkät vedot, rauhallinen tahti.' },
  { id: 'justeeri', line: 'saha', name: 'Teroitettu saha', price: 45, rate: 1.7, tell: 'Melkein puolet vähemmän vetoja.' },
  { id: 'moottorisaha', line: 'saha', name: 'Moottorisaha', price: 150, rate: 0.55, motor: true, tell: 'Paina ja pidä. Liian kovaa painettuna se jumittaa.' },
  { id: 'ammattisaha', line: 'saha', name: 'Ammattisaha', price: 480, rate: 0.95, motor: true, tape: true, tell: 'Nopea, ja mitta näyttää katkaisukohdan.' },
  { id: 'kirves', line: 'kirves', name: 'Vanha kirves', price: 0, power: 1, tell: 'Osu halkeamaan, niin se puree.' },
  { id: 'halkaisukirves', line: 'kirves', name: 'Halkaisukirves', price: 60, power: 1.6, tell: 'Painava terä halkaisee oksaisetkin.' },
  { id: 'klapikone', line: 'kirves', name: 'Klapikone', price: 260, power: 1, wedge: true, tell: 'Kohdista pölkky, niin kone painaa sen neljään osaan.' },
  { id: 'peravaunu', line: 'karry', name: 'Peräkärry', price: 0, cap: 2, reach: 5, tell: 'Kaksi runkoa kerralla.' },
  { id: 'tukkikarry', line: 'karry', name: 'Tukkikärry', price: 120, cap: 4, reach: 5.5, tell: 'Neljä runkoa kerralla.' },
  { id: 'kuormain', line: 'karry', name: 'Kuormainkärry', price: 400, cap: 6, reach: 9, tell: 'Pitkä nosturi hakee rungot kaukaa metsästä.' },
];
const START = ['pokasaha', 'kirves', 'peravaunu'];
