'use strict';
// Kameleontti v11 (#713, #971, #1033, #1040, #1047): the places one hides in, and their things. A new place is one more addMap().
//
// Every place fills the same floor (HX, HZ) and leaves START clear and even; every room has two ways out.
// ---- The things: parts are [shape, x, y (bottom), z, w, h, d, pattern]; a round one is drawn,
// seen and shot at round, and stops one as round too, as wide all the way up as at its widest. `hide`: a hider can turn into one (Prop hunt). ----
const box = (x, y, z, w, h, d, p) => ['box', x, y, z, w, h, d, p], cyl = (x, y, z, w, h, p) => ['cyl', x, y, z, w, h, w, p], ball = (x, y, z, w, h, p) => ['ball', x, y, z, w, h, w, p];
const legs = (w, d, h, t, p) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => box(a * (w - t) / 2, 0, b * (d - t) / 2, t, h, t, p));
// What stands on a shop's shelves, from the lowest up: packets, tins, jars and boxes.
const GOODS = [['books', '', '', 0.28], ['stripes', '#d8342c', '#f7efe0', 0.1], ['stripes', '#e0a526', '#6b9c3a', 0.16], ['stripes', '#2f7fc1', '#f4f8fa', 0.22]];
const KINDS = {
  tuoli: { name: 'tuoli', hide: 1, w: 0.5, d: 0.5, h: 1, parts: [...legs(0.46, 0.46, 0.45, 0.06, '#7a4a2a'), box(0, 0.45, 0, 0.48, 0.07, 0.48, '#d94f43'), box(0, 0.52, -0.21, 0.46, 0.48, 0.06, '#7a4a2a')] },
  jakkara: { name: 'jakkara', hide: 1, w: 0.42, d: 0.42, h: 0.5, parts: [...legs(0.4, 0.4, 0.44, 0.06, '#e8d3a8'), box(0, 0.44, 0, 0.42, 0.07, 0.42, '#4fa3d1')] },
  nojatuoli: { name: 'nojatuoli', hide: 1, w: 0.95, d: 0.85, h: 1, parts: [box(0, 0.08, 0.04, 0.6, 0.36, 0.74, '#3f8a6b'), box(0, 0.1, -0.33, 0.95, 0.88, 0.2, '#347659'), box(-0.4, 0.08, 0.06, 0.18, 0.54, 0.7, '#347659'), box(0.4, 0.08, 0.06, 0.18, 0.54, 0.7, '#347659'), ...legs(0.85, 0.75, 0.08, 0.08, '#5b3a22')] },
  kukka: { name: 'kukkaruukku', hide: 1, w: 0.5, d: 0.5, h: 1.15, parts: [cyl(0, 0, 0, 0.36, 0.34, '#c8663c'), cyl(0, 0.3, 0, 0.4, 0.06, '#b2552e'), cyl(0, 0.36, 0, 0.05, 0.3, '#5b7a35'), ball(0, 0.55, 0, 0.5, 0.6, '#3f9a4b')] },
  lamppu: { name: 'lamppu', hide: 1, w: 0.44, d: 0.44, h: 1.6, parts: [cyl(0, 0, 0, 0.32, 0.05, '#40444d'), cyl(0, 0.05, 0, 0.05, 1.2, '#40444d'), cyl(0, 1.2, 0, 0.44, 0.38, '#f7e3a1')] },
  roskis: { name: 'roskis', hide: 1, w: 0.36, d: 0.36, h: 0.55, parts: [cyl(0, 0, 0, 0.34, 0.47, '#8d99a6'), cyl(0, 0.47, 0, 0.36, 0.07, '#5d6873')] },
  yopoyta: { name: 'yöpöytä', hide: 1, w: 0.5, d: 0.45, h: 0.55, parts: [box(0, 0, 0, 0.5, 0.55, 0.42, '#a8683c'), box(0, 0.3, 0.215, 0.42, 0.18, 0.02, '#8a5230'), box(0, 0.07, 0.215, 0.42, 0.18, 0.02, '#8a5230')] },
  lelulaatikko: { name: 'lelulaatikko', hide: 1, w: 0.8, d: 0.5, h: 0.5, parts: [box(0, 0, 0, 0.78, 0.42, 0.48, ['stripes', '#ef6f6c', '#ffd166', 0.13]), box(0, 0.42, 0, 0.8, 0.07, 0.5, '#4d7ea8')] },
  pallo: { name: 'pallo', hide: 1, w: 0.5, d: 0.5, h: 0.5, parts: [ball(0, 0, 0, 0.5, 0.5, '#e8483f')] },
  nalle: { name: 'nalle', hide: 1, w: 0.5, d: 0.45, h: 0.8, parts: [ball(0, 0, 0, 0.44, 0.46, '#b27a44'), ball(0, 0.38, 0, 0.36, 0.36, '#b27a44'), ball(-0.15, 0.66, 0, 0.14, 0.14, '#8d5c30'), ball(0.15, 0.66, 0, 0.14, 0.14, '#8d5c30'), ball(0, 0.44, 0.13, 0.16, 0.14, '#e8cfa4'), ball(-0.18, 0, 0.17, 0.17, 0.17, '#8d5c30'), ball(0.18, 0, 0.17, 0.17, 0.17, '#8d5c30')] },
  pesukone: { name: 'pesukone', hide: 1, w: 0.62, d: 0.6, h: 0.88, parts: [box(0, 0, 0, 0.62, 0.88, 0.58, '#eef1f4'), box(0, 0.72, 0.295, 0.56, 0.12, 0.01, '#aab6c2'), box(0, 0.2, 0.295, 0.4, 0.4, 0.015, '#4a5a6a')] },
  kori: { name: 'pyykkikori', hide: 1, w: 0.46, d: 0.46, h: 0.6, parts: [cyl(0, 0, 0, 0.44, 0.52, '#dcbf8a'), cyl(0, 0.5, 0, 0.46, 0.08, '#c4a26a')] },
  laatikko: { name: 'pahvilaatikko', hide: 1, w: 0.6, d: 0.6, h: 0.55, parts: [box(0, 0, 0, 0.6, 0.55, 0.6, '#c99b62'), box(0, 0.55, 0, 0.1, 0.006, 0.6, '#e8dcb8'), box(0, 0.38, 0.301, 0.1, 0.17, 0.004, '#e8dcb8')] },
  jaakaappi: { name: 'jääkaappi', hide: 1, w: 0.7, d: 0.68, h: 1.75, parts: [box(0, 0, 0, 0.7, 1.75, 0.64, '#e9eef0'), box(0, 1.13, 0.325, 0.68, 0.015, 0.01, '#9fb0b8'), box(0.26, 1.2, 0.335, 0.04, 0.3, 0.03, '#7d8c94'), box(0.26, 0.7, 0.335, 0.04, 0.35, 0.03, '#7d8c94')] },
  sohva: { w: 2.2, d: 0.9, h: 0.85, parts: [box(0, 0.08, 0.05, 1.8, 0.36, 0.8, '#4a7fb5'), box(0, 0.08, -0.35, 2.2, 0.78, 0.2, '#3c6a99'), box(-1, 0.08, 0.05, 0.2, 0.55, 0.8, '#3c6a99'), box(1, 0.08, 0.05, 0.2, 0.55, 0.8, '#3c6a99'), box(-0.55, 0.44, -0.16, 0.42, 0.34, 0.14, ['checks', '#f2c14e', '#e07a5f', 0.105])] },
  sohvapoyta: { w: 1.2, d: 0.6, h: 0.45, parts: [...legs(1.15, 0.55, 0.4, 0.07, '#6b432a'), box(0, 0.4, 0, 1.2, 0.05, 0.6, '#8a5a3b')] },
  tv: { w: 1.6, d: 0.42, h: 1.2, parts: [box(0, 0, 0, 1.6, 0.42, 0.42, '#5a3d2b'), box(0, 0.42, 0, 0.4, 0.05, 0.2, '#22262c'), box(0, 0.47, 0, 1.25, 0.72, 0.06, '#22262c'), box(0, 0.51, 0.032, 1.17, 0.64, 0.006, '#37506b')] },
  hylly: { w: 1.4, d: 0.34, h: 2, parts: [box(-0.68, 0, 0, 0.04, 2, 0.34, '#7a4f30'), box(0.68, 0, 0, 0.04, 2, 0.34, '#7a4f30'), box(0, 0, -0.155, 1.36, 2, 0.03, '#6b4327'), ...[0, 0.48, 0.96, 1.44, 1.96].map(y => box(0, y, 0, 1.36, 0.04, 0.34, '#7a4f30')), ...[0.04, 0.52, 1, 1.48].map((y, i) => box(i % 2 ? 0.1 : -0.08, y, -0.02, 1.12, 0.34, 0.22, ['books', '', '', 0.07]))] },
  poyta: { w: 1.8, d: 0.95, h: 0.76, parts: [...legs(1.7, 0.85, 0.7, 0.08, '#f1ead8'), box(0, 0.7, 0, 1.8, 0.06, 0.95, '#c08a52')] },
  kaapisto: { w: 2.4, d: 0.6, h: 0.92, parts: [box(0, 0, 0, 2.4, 0.86, 0.56, ['stripes', '#5b9279', '#528571', 0.6]), box(0, 0.86, 0, 2.4, 0.06, 0.6, '#e8e2d4')] },
  hella: { w: 0.62, d: 0.6, h: 0.93, parts: [box(0, 0, 0, 0.62, 0.9, 0.58, '#f1f1ee'), box(0, 0.15, 0.295, 0.5, 0.42, 0.012, '#2f343a'), box(0, 0.9, 0, 0.62, 0.02, 0.58, '#2f343a')] },
  sanky: { w: 1.7, d: 2.1, h: 1, parts: [box(0, 0, 0, 1.7, 0.3, 2.1, '#8d5a35'), box(0, 0.3, 0, 1.62, 0.2, 2, '#f4efe6'), box(0, 0.5, 0.3, 1.66, 0.05, 1.4, ['checks', '#6c8ebf', '#dbe6f4', 0.2]), box(0, 0, -1.02, 1.7, 1, 0.07, '#7a4b2a'), box(-0.4, 0.5, -0.72, 0.6, 0.12, 0.36, '#ffffff'), box(0.4, 0.5, -0.72, 0.6, 0.12, 0.36, '#ffffff')] },
  lastensanky: { w: 1, d: 1.9, h: 0.8, parts: [box(0, 0, 0, 1, 0.28, 1.9, '#f5f5f0'), box(0, 0.28, 0, 0.92, 0.16, 1.82, '#ffffff'), box(0, 0.44, 0.25, 0.96, 0.05, 1.3, ['dots', '#ff9aa2', '#fff1d6', 0.24]), box(0, 0, -0.92, 1, 0.8, 0.06, '#e76f51')] },
  kaappi: { w: 1.5, d: 0.6, h: 2.1, parts: [box(0, 0, 0, 1.5, 2.1, 0.58, ['stripes', '#d9c3a0', '#cfb68e', 0.75]), box(-0.08, 0.95, 0.3, 0.03, 0.2, 0.03, '#5d5145'), box(0.08, 0.95, 0.3, 0.03, 0.2, 0.03, '#5d5145')] },
  amme: { w: 1.7, d: 0.8, h: 0.6, parts: [box(0, 0, 0, 1.7, 0.15, 0.8, '#fafafa'), box(0, 0.15, -0.36, 1.7, 0.45, 0.08, '#fafafa'), box(0, 0.15, 0.36, 1.7, 0.45, 0.08, '#fafafa'), box(-0.81, 0.15, 0, 0.08, 0.45, 0.64, '#fafafa'), box(0.81, 0.15, 0, 0.08, 0.45, 0.64, '#fafafa')] },
  pontto: { w: 0.42, d: 0.68, h: 0.85, parts: [box(0, 0, 0.05, 0.28, 0.38, 0.42, '#f7f7f7'), box(0, 0.38, 0.08, 0.4, 0.06, 0.5, '#ffffff'), box(0, 0.35, -0.25, 0.42, 0.5, 0.18, '#f0f0f0')] },
  lavuaari: { w: 0.8, d: 0.45, h: 1.7, parts: [box(0, 0, 0, 0.7, 0.75, 0.4, '#87b5a8'), box(0, 0.75, 0, 0.8, 0.12, 0.45, '#ffffff'), box(0, 1.1, -0.2, 0.6, 0.6, 0.03, '#bcd9e6')] },
  matto: { w: 2.6, d: 1.7, h: 0.02, flat: 1, parts: [box(0, 0, 0, 2.6, 0.02, 1.7, ['stripes', '#a33b3b', '#e7cfa2', 0.2])] },
  leikkimatto: { w: 2, d: 2, h: 0.02, flat: 1, parts: [box(0, 0, 0, 2, 0.02, 2, ['checks', '#7bc86c', '#f7d154', 0.5])] },
  // The school's things.
  pulpetti: { name: 'pulpetti', hide: 1, w: 0.7, d: 0.5, h: 0.74, parts: [...legs(0.66, 0.46, 0.68, 0.05, '#6d7780'), box(0, 0.68, 0, 0.7, 0.06, 0.5, '#d9b27a'), box(0, 0.52, 0, 0.58, 0.14, 0.4, '#8b97a1')] },
  koulutuoli: { name: 'koulutuoli', hide: 1, w: 0.42, d: 0.42, h: 0.84, parts: [...legs(0.4, 0.4, 0.42, 0.04, '#6d7780'), box(0, 0.42, 0, 0.42, 0.05, 0.42, '#2f7fc1'), box(0, 0.56, -0.19, 0.4, 0.28, 0.04, '#2f7fc1'), box(0, 0.47, -0.19, 0.05, 0.1, 0.03, '#6d7780')] },
  reppu: { name: 'reppu', hide: 1, w: 0.42, d: 0.34, h: 0.55, parts: [box(0, 0, -0.03, 0.4, 0.44, 0.24, '#e2583e'), cyl(0, 0.4, -0.03, 0.24, 0.12, '#e2583e'), box(0, 0.05, 0.12, 0.3, 0.22, 0.09, '#f2b134'), box(0, 0.52, -0.03, 0.14, 0.03, 0.04, '#35404a')] },
  karttapallo: { name: 'karttapallo', hide: 1, w: 0.46, d: 0.46, h: 0.68, parts: [cyl(0, 0, 0, 0.32, 0.05, '#7a4a2a'), cyl(0, 0.05, 0, 0.06, 0.17, '#7a4a2a'), ball(0, 0.22, 0, 0.46, 0.46, ['speckle', '#3a86c8', '#5aa65a', 0.09, '#3a86c8'])] },
  maalausteline: { name: 'maalausteline', hide: 1, w: 0.7, d: 0.5, h: 1.45, parts: [box(-0.26, 0, 0.05, 0.05, 1.45, 0.05, '#c79a5f'), box(0.26, 0, 0.05, 0.05, 1.45, 0.05, '#c79a5f'), box(0, 0, -0.2, 0.05, 1.3, 0.05, '#c79a5f'), box(0, 0.55, 0.08, 0.7, 0.05, 0.14, '#c79a5f'), box(0, 0.6, 0.1, 0.64, 0.74, 0.03, '#fbf7ea'), box(0.03, 0.72, 0.12, 0.4, 0.2, 0.01, '#58a55c'), box(0.12, 1.06, 0.12, 0.16, 0.16, 0.01, '#f2b134'), box(-0.12, 0.92, 0.12, 0.14, 0.2, 0.01, '#d94f43')] },
  pukki: { name: 'voimistelupukki', hide: 1, w: 1.1, d: 0.5, h: 1, parts: [...legs(0.9, 0.46, 0.7, 0.07, '#d9b27a'), box(0, 0.7, 0, 1.1, 0.3, 0.38, '#8a4a2b')] },
  patja: { name: 'patjapino', hide: 1, w: 1.1, d: 0.7, h: 0.48, parts: [box(0, 0, 0, 1.1, 0.15, 0.7, '#2f6fb0'), box(0, 0.16, 0, 1.08, 0.15, 0.68, '#3f83c8'), box(0, 0.32, 0, 1.1, 0.16, 0.7, '#2f6fb0')] },
  koripallo: { name: 'koripallo', hide: 1, w: 0.42, d: 0.42, h: 0.42, parts: [ball(0, 0, 0, 0.42, 0.42, '#e07a2c')] },
  kartio: { name: 'kartio', hide: 1, w: 0.4, d: 0.4, h: 0.6, parts: [box(0, 0, 0, 0.4, 0.04, 0.4, '#d9531e'), cyl(0, 0.04, 0, 0.3, 0.16, '#f26a2a'), cyl(0, 0.2, 0, 0.22, 0.16, '#ffffff'), cyl(0, 0.36, 0, 0.14, 0.24, '#f26a2a')] },
  lokerot: { w: 1.8, d: 0.4, h: 1.9, parts: [box(0, 0, 0, 1.8, 0.1, 0.36, '#3d4852'), box(0, 0.1, 0, 1.8, 1.8, 0.38, ['stripes', '#3f8fa8', '#4aa3bd', 0.3]), ...[-0.75, -0.45, -0.15, 0.15, 0.45, 0.75].map(x => box(x + 0.09, 1, 0.195, 0.03, 0.12, 0.01, '#dfe7ea'))] },
  liitutaulu: { w: 2.6, d: 0.18, h: 2, parts: [box(0, 0.75, 0, 2.6, 1.25, 0.05, '#9a6a3c'), box(0, 0.82, 0.03, 2.46, 1.11, 0.02, '#2f5d4a'), box(0, 0.75, 0.05, 2.2, 0.04, 0.08, '#9a6a3c'), box(-0.6, 1.5, 0.041, 0.8, 0.04, 0.004, '#eef4ee'), box(-0.7, 1.3, 0.041, 0.6, 0.04, 0.004, '#eef4ee')] },
  ruokapoyta: { w: 2, d: 0.8, h: 0.74, parts: [...legs(1.8, 0.6, 0.68, 0.07, '#6d7780'), box(0, 0.68, 0, 2, 0.06, 0.8, '#f0d38a')] },
  penkki: { w: 2, d: 0.36, h: 0.44, parts: [box(-0.75, 0, 0, 0.08, 0.38, 0.32, '#6d7780'), box(0.75, 0, 0, 0.08, 0.38, 0.32, '#6d7780'), box(0, 0.38, 0, 2, 0.06, 0.36, '#d9b27a')] },
  tarjoilu: { w: 2.6, d: 0.7, h: 1.3, parts: [box(0, 0, 0, 2.6, 0.9, 0.66, ['stripes', '#e9eef0', '#d5dee2', 0.65]), box(0, 0.9, 0, 2.6, 0.05, 0.7, '#9fb0b8'), ...[-0.8, 0, 0.8].map((x, i) => box(x, 0.95, 0.05, 0.6, 0.05, 0.4, ['#e0a526', '#58a55c', '#c0392b'][i])), box(-1.25, 0.95, -0.28, 0.05, 0.3, 0.05, '#9fb0b8'), box(1.25, 0.95, -0.28, 0.05, 0.3, 0.05, '#9fb0b8'), box(0, 1.25, -0.16, 2.6, 0.05, 0.36, '#cfe0e8')] },
  koriteline: { w: 1.2, d: 1, h: 2.7, parts: [box(0, 0, -0.3, 0.8, 0.12, 0.4, '#3d4852'), box(0, 0.12, -0.3, 0.12, 2.2, 0.12, '#3d4852'), box(0, 1.9, -0.2, 1.2, 0.8, 0.05, '#f7f7f7'), box(0, 2.05, -0.17, 0.44, 0.34, 0.01, '#d9531e'), cyl(0, 2, 0.08, 0.45, 0.04, '#d9531e')] },
  puolapuut: { w: 1.8, d: 0.16, h: 2.4, parts: [...[-0.87, 0, 0.87].map(x => box(x, 0, 0, 0.06, 2.4, 0.16, '#b98548')), ...[0.3, 0.6, 0.9, 1.2, 1.5, 1.8, 2.1].map(y => box(0, y, 0.03, 1.74, 0.05, 0.05, '#dcb377'))] },
  koppi: { w: 0.06, d: 1.3, h: 1.9, parts: [box(0, 0.15, 0, 0.06, 1.75, 1.3, '#e8b04a')] },
  // The supermarket's.
  hedelmalaatikko: { name: 'omenalaatikko', hide: 1, w: 0.62, d: 0.46, h: 0.42, parts: [box(0, 0, 0, 0.62, 0.3, 0.46, ['planks', '#c99b62', '#8f6538', 0.1, '#bd8f57']), ...[-0.2, 0, 0.2].flatMap((x, i) => [-0.11, 0.11].map(z => ball(x, 0.22, z, 0.2, 0.2, i === 1 ? '#7fb441' : '#cf3a32')))] },
  meloni: { name: 'vesimeloni', hide: 1, w: 0.52, d: 0.52, h: 0.48, parts: [ball(0, 0, 0, 0.52, 0.48, ['stripes', '#2f7d3a', '#8cc152', 0.075])] },
  karry: { name: 'ostoskärry', hide: 1, w: 0.6, d: 0.92, h: 0.93, parts: [...legs(0.5, 0.7, 0.34, 0.08, '#3d4852'), box(0, 0.34, 0.03, 0.54, 0.05, 0.8, '#9fb0b8'), box(0, 0.45, 0.03, 0.56, 0.42, 0.82, ['checks', '#c3ced4', '#93a3ac', 0.06]), box(0, 0.87, -0.42, 0.6, 0.06, 0.06, '#d8342c'), box(-0.27, 0.34, -0.4, 0.04, 0.55, 0.04, '#9fb0b8'), box(0.27, 0.34, -0.4, 0.04, 0.55, 0.04, '#9fb0b8')] },
  ostoskori: { name: 'ostoskori', hide: 1, w: 0.52, d: 0.38, h: 0.46, parts: [box(0, 0, 0, 0.5, 0.28, 0.36, ['checks', '#d8342c', '#b42822', 0.07]), box(0, 0.28, 0, 0.52, 0.03, 0.38, '#d8342c'), box(-0.23, 0.31, 0, 0.03, 0.12, 0.03, '#3d4852'), box(0.23, 0.31, 0, 0.03, 0.12, 0.03, '#3d4852'), box(0, 0.43, 0, 0.49, 0.03, 0.05, '#3d4852')] },
  maitolaatikko: { name: 'maitokori', hide: 1, w: 0.52, d: 0.42, h: 0.5, parts: [box(0, 0, 0, 0.52, 0.28, 0.42, '#2f7fc1'), ...[-0.16, 0, 0.16].flatMap(x => [-0.1, 0.1].map(z => box(x, 0.2, z, 0.12, 0.3, 0.13, x ? '#fafafa' : '#cfe6f5')))] },
  pullo: { name: 'mehupullo', hide: 1, w: 0.36, d: 0.36, h: 0.95, parts: [cyl(0, 0, 0, 0.36, 0.62, '#f08a24'), cyl(0, 0.2, 0, 0.37, 0.24, '#fdf2d0'), cyl(0, 0.62, 0, 0.24, 0.14, '#f08a24'), cyl(0, 0.76, 0, 0.14, 0.11, '#f08a24'), cyl(0, 0.87, 0, 0.16, 0.08, '#2f7d3a')] },
  tolkkipino: { name: 'tölkkipino', hide: 1, w: 0.75, d: 0.75, h: 0.9, parts: [...[-0.25, 0, 0.25].flatMap(x => [-0.25, 0, 0.25].map(z => cyl(x, 0, z, 0.24, 0.3, '#c0392b'))), ...[-0.125, 0.125].flatMap(x => [-0.125, 0.125].map(z => cyl(x, 0.3, z, 0.24, 0.3, '#e0a526'))), cyl(0, 0.6, 0, 0.24, 0.3, '#c0392b')] },
  tynnyri: { name: 'tynnyri', hide: 1, w: 0.62, d: 0.62, h: 0.9, parts: [cyl(0, 0, 0, 0.58, 0.9, '#9a6a3c'), cyl(0, 0.16, 0, 0.62, 0.07, '#4a5056'), cyl(0, 0.67, 0, 0.62, 0.07, '#4a5056')] },
  sakki: { name: 'säkki', hide: 1, w: 0.52, d: 0.52, h: 0.75, parts: [ball(0, 0, 0, 0.52, 0.3, '#c8ad7f'), cyl(0, 0.12, 0, 0.46, 0.46, '#c8ad7f'), cyl(0, 0.56, 0, 0.18, 0.06, '#7a5a34'), cyl(0, 0.62, 0, 0.3, 0.13, '#d6bd92')] },
  tavarahylly: { w: 2.4, d: 0.6, h: 1.75, parts: [box(0, 0, 0, 2.4, 0.12, 0.6, '#5d6873'), box(0, 0.12, 0, 2.4, 1.63, 0.04, '#c9d3d9'), box(-1.18, 0, 0, 0.04, 1.75, 0.6, '#5d6873'), box(1.18, 0, 0, 0.04, 1.75, 0.6, '#5d6873'), ...[0.52, 0.94, 1.36].map(y => box(0, y, 0, 2.32, 0.04, 0.56, '#e9eef0')), ...[0.12, 0.56, 0.98, 1.4].flatMap((y, i) => [-1, 1].map(s => box((i % 2 - 0.5) * 0.1, y, s * 0.14, 2.2, [0.34, 0.26, 0.3, 0.24][i], 0.22, GOODS[i])))] },
  hedelmatiski: { w: 1.8, d: 1, h: 0.95, parts: [box(0, 0, 0, 1.8, 0.7, 1, ['planks', '#b9844d', '#8a5c30', 0.14, '#ad7943']), ...[[-0.45, -0.25, '#cf3a32', '#e05a45', '#b52d2a'], [0.45, -0.25, '#f0a52c', '#f7ba4a', '#df8e1c'], [-0.45, 0.25, '#7fb441', '#98c95a', '#6a9d33'], [0.45, 0.25, '#f3d23c', '#f9e06a', '#e0bb28']].map(([x, z, a, b, c]) => box(x, 0.7, z, 0.82, 0.2, 0.42, ['speckle', a, b, 0.1, c])), box(0, 0.7, 0, 1.8, 0.25, 0.04, '#8a5c30'), box(0, 0.7, 0, 0.04, 0.25, 1, '#8a5c30')] },
  kassa: { w: 2, d: 0.8, h: 1.25, parts: [box(0, 0, 0, 2, 0.8, 0.76, ['stripes', '#d8342c', '#c22c25', 0.5]), box(-0.35, 0.8, 0.05, 1.3, 0.05, 0.6, '#2f343a'), box(0.65, 0.8, 0, 0.7, 0.05, 0.8, '#c3ced4'), box(0.6, 0.85, -0.15, 0.4, 0.4, 0.08, '#35404a'), box(0.6, 0.93, -0.105, 0.34, 0.26, 0.01, '#8fd0e8')] },
  pakastin: { w: 1.9, d: 0.9, h: 0.9, parts: [box(0, 0, 0, 1.9, 0.7, 0.9, ['stripes', '#f4f8fa', '#e3ecf1', 0.95]), box(0, 0.7, -0.4, 1.9, 0.2, 0.1, '#2f7fc1'), box(0, 0.7, 0.4, 1.9, 0.2, 0.1, '#2f7fc1'), box(-0.9, 0.7, 0, 0.1, 0.2, 0.7, '#2f7fc1'), box(0.9, 0.7, 0, 0.1, 0.2, 0.7, '#2f7fc1'), box(0, 0.7, 0, 1.7, 0.08, 0.7, ['checks', '#dff0f7', '#a9d3e6', 0.22])] },
  kylmakaappi: { w: 1.4, d: 0.6, h: 2, parts: [box(0, 0, -0.27, 1.4, 2, 0.06, '#f4f8fa'), box(-0.67, 0, 0.03, 0.06, 2, 0.54, '#f4f8fa'), box(0.67, 0, 0.03, 0.06, 2, 0.54, '#f4f8fa'), ...[0, 0.5, 0.98, 1.46, 1.9].map(y => box(0, y, 0.03, 1.28, y ? 0.04 : 0.12, 0.54, '#e3ecf1')), ...[0.12, 0.54, 1.02, 1.5].map((y, i) => box(0, y, -0.02, 1.2, 0.3, 0.34, i % 2 ? ['stripes', '#fafafa', '#7fb8dc', 0.12] : ['books', '', '', 0.12]))] },
  kuormalava: { w: 1.2, d: 1, h: 1.1, parts: [box(0, 0, 0, 1.2, 0.14, 1, ['stripes', '#b98a55', '#8a6238', 0.1]), box(-0.3, 0.14, 0, 0.56, 0.5, 0.92, '#c99b62'), box(0.3, 0.14, 0, 0.56, 0.5, 0.92, '#bd8f57'), box(-0.1, 0.64, 0, 0.7, 0.46, 0.8, '#d3a86f'), box(-0.1, 0.8, 0.401, 0.3, 0.14, 0.004, '#f4efe6')] },
  // The farm's.
  paali: { name: 'heinäpaali', hide: 1, w: 1, d: 0.6, h: 0.55, parts: [box(0, 0, 0, 1, 0.55, 0.6, ['speckle', '#dcb84e', '#cfa63c', 0.07, '#e8ca6a']), box(-0.25, 0, 0, 0.03, 0.555, 0.61, '#a8433a'), box(0.25, 0, 0, 0.03, 0.555, 0.61, '#a8433a')] },
  kurpitsa: { name: 'kurpitsa', hide: 1, w: 0.62, d: 0.62, h: 0.56, parts: [ball(0, 0, 0, 0.62, 0.48, ['stripes', '#ee7f1f', '#dc6b12', 0.09]), cyl(0, 0.44, 0, 0.08, 0.12, '#5b7a35')] },
  tonkka: { name: 'maitotonkka', hide: 1, w: 0.42, d: 0.42, h: 0.85, parts: [cyl(0, 0, 0, 0.42, 0.56, '#aab6c0'), cyl(0, 0.56, 0, 0.26, 0.16, '#98a5b0'), cyl(0, 0.72, 0, 0.34, 0.13, '#bcc7cf')] },
  kottikarry: { name: 'kottikärry', hide: 1, w: 0.68, d: 1.25, h: 0.66, parts: [box(0, 0.26, 0.12, 0.66, 0.34, 0.72, '#2f8f5b'), cyl(0, 0.04, 0.46, 0.3, 0.24, '#35404a'), box(-0.27, 0.3, -0.42, 0.05, 0.05, 0.4, '#8a5c30'), box(0.27, 0.3, -0.42, 0.05, 0.05, 0.4, '#8a5c30'), box(-0.27, 0, -0.18, 0.05, 0.28, 0.05, '#35404a'), box(0.27, 0, -0.18, 0.05, 0.28, 0.05, '#35404a'), ball(0, 0.46, 0.12, 0.58, 0.2, '#5b3f28')] },
  linnunpelatin: { name: 'linnunpelätin', hide: 1, w: 1.1, d: 0.42, h: 1.65, parts: [box(0, 0, 0, 0.07, 0.7, 0.07, '#8a5c30'), box(0, 0.6, 0, 0.42, 0.55, 0.24, ['checks', '#c0392b', '#35495e', 0.07]), box(0, 0.98, 0, 1.1, 0.12, 0.12, ['checks', '#c0392b', '#35495e', 0.07]), ball(0, 1.14, 0, 0.32, 0.32, '#e8ca6a'), cyl(0, 1.4, 0, 0.42, 0.04, '#6b432a'), cyl(0, 1.43, 0, 0.26, 0.22, '#6b432a')] },
  lammas: { name: 'lammas', hide: 1, w: 0.56, d: 1, h: 0.86, parts: [...legs(0.36, 0.56, 0.3, 0.08, '#35302e'), ...[-0.17, 0.12].map(z => ball(0, 0.24, z, 0.56, 0.58, ['speckle', '#f4f0e6', '#e6dfd0', 0.07, '#ece6d9'])), ball(0, 0.5, 0.36, 0.26, 0.32, '#35302e'), ball(0, 0.66, 0.3, 0.26, 0.2, '#f4f0e6')] },
  kanto: { name: 'kanto', hide: 1, w: 0.52, d: 0.52, h: 0.42, parts: [cyl(0, 0, 0, 0.52, 0.38, '#7a5434'), cyl(0, 0.38, 0, 0.46, 0.04, '#e0bd86')] },
  sanko: { name: 'sanko', hide: 1, w: 0.38, d: 0.38, h: 0.42, parts: [cyl(0, 0, 0, 0.32, 0.36, '#3a86c8'), cyl(0, 0.34, 0, 0.38, 0.05, '#2c6fa6'), box(0, 0.39, 0, 0.36, 0.03, 0.03, '#35404a')] },
  pensas: { name: 'pensas', hide: 1, w: 0.9, d: 0.9, h: 0.85, parts: [cyl(0, 0, 0, 0.14, 0.2, '#6b432a'), ball(0, 0.05, 0, 0.9, 0.8, ['speckle', '#3f8f45', '#357c3c', 0.08, '#4fa054'])] },
  heinakasa: { w: 2.2, d: 1.3, h: 1.65, parts: [[0, 0, 2.2], [0.1, 0.55, 1.7], [-0.1, 1.1, 1]].map(([x, y, w]) => box(x, y, 0, w, 0.55, 1.3 - y * 0.3, ['speckle', '#dcb84e', '#cfa63c', 0.07, '#e8ca6a'])) },
  pilttuu: { w: 0.1, d: 2, h: 1.3, parts: [box(0, 0.1, 0, 0.08, 1.1, 2, ['planks', '#c08a52', '#8a5c30', 0.22, '#b57f48']), box(0, 0, 0.95, 0.1, 1.3, 0.1, '#8a5c30')] },
  kaukalo: { w: 1.3, d: 0.5, h: 0.45, parts: [box(0, 0, 0, 1.3, 0.42, 0.5, '#8d99a6'), box(0, 0.42, 0, 1.2, 0.03, 0.4, '#6fb7dc')] },
  kasvipenkki: { w: 1.8, d: 0.7, h: 0.42, parts: [box(0, 0, 0, 1.8, 0.16, 0.7, '#5b3f28'), ...[-0.7, -0.35, 0, 0.35, 0.7].map((x, i) => ball(x, 0.1, 0, 0.36, 0.32, i % 2 ? '#8cc152' : '#5aa65a'))] },
  kaivo: { w: 1.1, d: 1.1, h: 2, parts: [cyl(0, 0, 0, 1.1, 0.75, ['bricks', '#9aa3a8', '#6d7780', 0.15]), cyl(0, 0.75, 0, 0.9, 0.02, '#274a5e'), box(-0.48, 0.7, 0, 0.08, 1.1, 0.08, '#8a5c30'), box(0.48, 0.7, 0, 0.08, 1.1, 0.08, '#8a5c30'), box(0, 1.8, 0, 1.1, 0.1, 0.9, '#a8433a'), box(0, 1.9, 0, 1.1, 0.1, 0.45, '#a8433a')] },
  puu: { w: 0.6, d: 0.6, h: 3.4, parts: [cyl(0, 0, 0, 0.32, 1.9, '#7a5434'), ball(0, 1.8, 0, 2, 1.6, ['speckle', '#4d9a48', '#3f8640', 0.1, '#62ad58']), ball(0.5, 2, 0.62, 0.16, 0.16, '#cf3a32'), ball(-0.6, 2.1, 0.5, 0.16, 0.16, '#cf3a32')] },
  traktori: { w: 1.5, d: 2.5, h: 1.95, parts: [box(0, 0.45, 0.55, 0.7, 0.6, 1.3, '#d8342c'), box(0, 0.4, -0.5, 0.9, 0.5, 0.9, '#d8342c'), box(0, 1.05, 0.9, 0.1, 0.5, 0.1, '#35404a'), ...[-1, 1].flatMap(s => [box(s * 0.6, 0, -0.6, 0.28, 1.1, 1.1, '#2b3036'), box(s * 0.75, 0.3, -0.6, 0.01, 0.5, 0.5, '#f2c14e'), box(s * 0.5, 0, 0.85, 0.2, 0.62, 0.62, '#2b3036'), box(s * 0.4, 0.9, -0.85, 0.06, 1, 0.06, '#35404a'), box(s * 0.4, 0.9, -0.15, 0.06, 1, 0.06, '#35404a')]), box(0, 1.85, -0.5, 1, 0.08, 0.95, '#d8342c')] },
  // The gorge's.
  kivi: { name: 'kivenlohkare', hide: 1, w: 0.9, d: 0.75, h: 0.7, parts: [box(-0.05, 0, 0, 0.8, 0.45, 0.75, ['speckle', '#8d8f8c', '#7d807e', 0.08, '#9b9d99']), box(0.08, 0.45, -0.04, 0.56, 0.25, 0.5, ['speckle', '#8d8f8c', '#7d807e', 0.08, '#9b9d99']), box(0.36, 0, 0.1, 0.18, 0.28, 0.44, '#7d807e')] },
  sieni: { name: 'kärpässieni', hide: 1, w: 0.62, d: 0.62, h: 0.72, parts: [cyl(0, 0, 0, 0.2, 0.42, '#efe6d2'), cyl(0, 0.38, 0, 0.62, 0.14, '#d3362b'), ball(0, 0.36, 0, 0.54, 0.36, ['dots', '#d3362b', '#f8efe2', 0.17])] },
  nuotio: { name: 'nuotio', hide: 1, w: 0.8, d: 0.8, h: 0.62, parts: [...[0, 1, 2, 3, 4, 5].map(i => ball(Math.sin(i * TAU / 6) * 0.3, 0, Math.cos(i * TAU / 6) * 0.3, 0.2, 0.17, '#7d807e')), box(0, 0.06, 0, 0.5, 0.1, 0.1, '#6b432a'), box(0, 0.12, 0, 0.1, 0.1, 0.5, '#7a5434'), cyl(0, 0.2, 0, 0.24, 0.22, '#f0862a'), cyl(0, 0.4, 0, 0.12, 0.22, '#ffd054')] },
  halkopino: { name: 'halkopino', hide: 1, w: 0.95, d: 0.45, h: 0.6, parts: [box(0, 0, 0, 0.95, 0.56, 0.42, ['bricks', '#c99a62', '#6b432a', 0.14]), box(0, 0.56, 0, 0.95, 0.04, 0.45, '#5b7a45')] },
  rinkka: { name: 'rinkka', hide: 1, w: 0.46, d: 0.4, h: 0.86, parts: [box(0, 0, -0.03, 0.42, 0.62, 0.28, '#3f6f8f'), box(0, 0.08, 0.14, 0.3, 0.26, 0.09, '#2f556f'), box(0, 0.62, -0.03, 0.44, 0.08, 0.3, '#2f556f'), box(0, 0.7, -0.03, 0.46, 0.16, 0.18, '#e0a526')] },
  pikkukuusi: { name: 'pikkukuusi', hide: 1, w: 0.8, d: 0.8, h: 1.45, parts: [cyl(0, 0, 0, 0.12, 0.2, '#6b432a'), ...[[0.15, 0.8], [0.5, 0.6], [0.85, 0.4], [1.15, 0.2]].map(([y, w], i) => cyl(0, y, 0, w, 0.36 - i * 0.02, ['speckle', '#2f6b45', '#28603c', 0.08, '#3a7a50']))] },
  kuusi: { w: 0.5, d: 0.5, h: 5, parts: [cyl(0, 0, 0, 0.34, 1.9, '#6b432a'), ...[[1.8, 2], [2.5, 1.6], [3.2, 1.15], [3.9, 0.7]].map(([y, w]) => cyl(0, y, 0, w, 0.75, ['speckle', '#2f6b45', '#28603c', 0.12, '#3a7a50']))] },
  teltta: { w: 1.9, d: 2, h: 1.4, parts: [0, 1, 2, 3, 4, 5, 6].map(i => box(0, i * 0.2, 0, 1.9 - i * 0.28, 0.2, 2, i % 3 === 2 ? '#d9682e' : '#e88a3a')).concat([box(0, 0, 1.001, 0.5, 0.9, 0.004, '#5b3a22')]) },
  // The castle's.
  haarniska: { name: 'haarniska', hide: 1, w: 0.6, d: 0.42, h: 1.6, parts: [box(0, 0, 0, 0.5, 0.08, 0.42, '#5b3a22'), ...[-0.11, 0.11].map(x => box(x, 0.08, 0, 0.15, 0.6, 0.18, '#8d99a6')), box(0, 0.66, 0, 0.42, 0.5, 0.26, '#9facb8'), ...[-0.25, 0.25].map(x => box(x, 0.6, 0, 0.1, 0.54, 0.16, '#7f8c99')), cyl(0, 1.17, 0, 0.27, 0.3, '#8d99a6'), box(0, 1.29, 0.125, 0.2, 0.04, 0.03, '#23282e'), box(0, 1.46, -0.03, 0.06, 0.14, 0.22, '#b8322c')] },
  arkku: { name: 'aarrearkku', hide: 1, w: 0.9, d: 0.55, h: 0.62, parts: [box(0, 0, 0, 0.88, 0.38, 0.52, ['planks', '#8a5230', '#5b3a22', 0.13, '#7d4a2b']), box(0, 0.38, 0, 0.9, 0.24, 0.55, '#744326'), ...[-0.32, 0.32].map(x => box(x, 0, 0, 0.07, 0.622, 0.554, '#d9a63a')), box(0, 0.3, 0.27, 0.14, 0.16, 0.02, '#d9a63a')] },
  kanuuna: { name: 'kanuuna', hide: 1, w: 0.72, d: 1.2, h: 0.72, parts: [box(0, 0.14, -0.15, 0.36, 0.22, 0.8, '#7a4a2a'), ...[-0.28, 0.28].flatMap(x => [-0.35, 0.1].map(z => box(x, 0, z, 0.12, 0.34, 0.34, '#5b3a22'))), box(0, 0.36, 0.08, 0.34, 0.34, 1.04, '#343b43'), box(0, 0.33, 0.52, 0.4, 0.39, 0.12, '#454e58')] },
  valtaistuin: { name: 'valtaistuin', hide: 1, w: 0.85, d: 0.75, h: 1.5, parts: [box(0, 0, 0, 0.8, 0.42, 0.7, '#c9962e'), box(0, 0.42, 0.04, 0.56, 0.08, 0.6, '#a62a3a'), box(0, 0.42, -0.3, 0.8, 0.95, 0.12, '#c9962e'), box(0, 0.55, -0.235, 0.54, 0.7, 0.02, '#a62a3a'), ...[-0.36, 0.36].flatMap(x => [box(x, 0.42, 0.04, 0.12, 0.26, 0.6, '#b28325'), ball(x, 1.34, -0.3, 0.13, 0.16, '#e7bd52')])] },
  lippu: { name: 'lippu', hide: 1, w: 0.7, d: 0.4, h: 1.65, parts: [cyl(0, 0, 0, 0.38, 0.1, '#6d7780'), cyl(0, 0.1, 0, 0.06, 1.5, '#7a4a2a'), box(0, 0.55, 0.05, 0.66, 0.95, 0.03, ['checks', '#a62a3a', '#d9a63a', 0.33]), box(0, 1.5, 0.05, 0.7, 0.05, 0.05, '#7a4a2a')] },
  soihtu: { name: 'soihtu', hide: 1, w: 0.4, d: 0.4, h: 1.3, parts: [cyl(0, 0, 0, 0.4, 0.07, '#343b43'), cyl(0, 0.07, 0, 0.07, 0.8, '#343b43'), cyl(0, 0.85, 0, 0.3, 0.14, '#454e58'), ball(0, 0.94, 0, 0.24, 0.36, '#f0862a')] },
  katapultti: { w: 1.1, d: 1.9, h: 1.5, parts: [...[-0.45, 0.45].flatMap(x => [box(x, 0.12, 0, 0.12, 0.2, 1.8, '#7a4a2a'), box(x, 0.3, 0.2, 0.12, 0.9, 0.14, '#8a5c30'), ...[-0.6, 0.6].map(z => box(x * 1.1, 0, z, 0.1, 0.4, 0.4, '#5b3a22'))]), box(0, 1.15, 0.2, 1, 0.12, 0.14, '#8a5c30'), box(0, 0.4, -0.3, 0.12, 0.12, 1.1, '#a87445'), box(0, 0.46, -0.8, 0.4, 0.14, 0.3, '#5b3a22')] },
  // The harbour's.
  poiju: { name: 'poiju', hide: 1, w: 0.6, d: 0.6, h: 1.15, parts: [cyl(0, 0, 0, 0.6, 0.4, '#d8342c'), cyl(0, 0.4, 0, 0.42, 0.22, '#f4f0e6'), cyl(0, 0.62, 0, 0.28, 0.25, '#d8342c'), cyl(0, 0.87, 0, 0.06, 0.16, '#35404a'), ball(0, 0.99, 0, 0.16, 0.16, '#ffd054')] },
  ankkuri: { name: 'ankkuri', hide: 1, w: 0.9, d: 0.3, h: 1.2, parts: [box(0, 0, 0, 0.5, 0.12, 0.3, '#5d6873'), box(0, 0.1, 0, 0.1, 0.95, 0.1, '#35404a'), box(0, 0.8, 0, 0.56, 0.08, 0.1, '#35404a'), box(0, 0.12, 0, 0.8, 0.1, 0.1, '#35404a'), ...[-0.4, 0.4].map(x => box(x, 0.16, 0, 0.1, 0.26, 0.12, '#35404a')), cyl(0, 1.03, 0, 0.2, 0.17, '#4a5560')] },
  lokki: { name: 'lokki', hide: 1, w: 0.42, d: 0.8, h: 0.72, parts: [...[-0.07, 0.07].map(x => box(x, 0, 0, 0.04, 0.22, 0.04, '#f0862a')), ball(0, 0.18, 0, 0.36, 0.34, '#f4f4f0'), box(0, 0.3, -0.22, 0.3, 0.1, 0.36, '#9aa7b3'), ball(0, 0.42, 0.16, 0.24, 0.28, '#f4f4f0'), box(0, 0.53, 0.32, 0.07, 0.06, 0.16, '#f0a52c')] },
  koysi: { name: 'köysikieppi', hide: 1, w: 0.66, d: 0.66, h: 0.44, parts: [0, 1, 2, 3].map(i => cyl(0, i * 0.11, 0, i % 2 ? 0.58 : 0.66, 0.11, i % 2 ? '#b08a50' : '#cfa868')) },
  katiska: { name: 'katiska', hide: 1, w: 0.8, d: 0.56, h: 0.6, parts: [box(0, 0, 0, 0.8, 0.54, 0.54, ['checks', '#4f8a6b', '#315d49', 0.08]), box(0, 0.54, 0, 0.8, 0.05, 0.06, '#7a4a2a'), box(0, 0, 0, 0.05, 0.6, 0.56, '#7a4a2a')] },
  kalalaatikko: { name: 'kalalaatikko', hide: 1, w: 0.8, d: 0.5, h: 0.44, parts: [box(0, 0, 0, 0.8, 0.32, 0.5, ['planks', '#5d93b5', '#3d6f8f', 0.11, '#5488aa']), ...[-0.24, 0, 0.24].map((x, i) => box(x, 0.32, i % 2 ? 0.04 : -0.04, 0.14, 0.1, 0.38, i % 2 ? '#8fa9b8' : '#a9c0cc'))] },
  soutuvene: { w: 1.2, d: 2.7, h: 0.6, parts: [box(0, 0, 0, 0.8, 0.14, 2.2, '#8a3f2c'), ...[-0.5, 0.5].map(x => box(x, 0.1, 0, 0.12, 0.45, 2.2, '#b5523a')), box(0, 0.1, -1.1, 1.1, 0.45, 0.12, '#b5523a'), box(0, 0.12, 1.15, 0.7, 0.46, 0.4, '#b5523a'), ...[-0.4, 0.4].map(z => box(0, 0.34, z, 0.9, 0.06, 0.26, '#d9b27a'))] },
  kontti: { w: 2.4, d: 1.1, h: 1.5, parts: [box(0, 0, 0, 2.4, 1.5, 1.1, ['stripes', '#2f7f8f', '#286f7d', 0.15])] },
  majakka: { w: 1.9, d: 1.9, h: 6, parts: [cyl(0, 0, 0, 1.9, 0.4, '#8d8f8c'), ...[0, 1, 2, 3].map(i => cyl(0, 0.4 + i, 0, 1.6 - i * 0.12, 1, i % 2 ? '#f4f0e6' : '#c8372d')), cyl(0, 4.4, 0, 1.5, 0.12, '#35404a'), cyl(0, 4.52, 0, 0.8, 0.8, '#ffe28a'), cyl(0, 5.32, 0, 1.1, 0.16, '#c8372d'), cyl(0, 5.48, 0, 0.6, 0.3, '#c8372d')] },
};

// ---- The places ----
// rooms: { name, at: [x0, z0, x1, z1], wall, floor, h: how high its walls are, sides: { n, s, w, e: another [pattern, height] } }.
// doors: a gap in both rooms' walls: [x, z: the middle, the way the wall runs, width].
// furniture, what always stands where it stands: [kind, x, z, rot].
// Outdoors a room may have y: how high its ground is, and rock: the pattern of that ground's sides; a side that is 0 has no
// wall. The top and the bottom of stairs count as doors. more: other boxes (stairs, water, a bridge, the land around) as
// addBox takes them; 'maa' is ground, and the computer's players walk only on that and on the floors.
// around: things out of reach beyond the edge, [kind, x, z, rot, y].
const MAPS = {};
function addMap(id, name, icon, rooms, doors, furniture, more = [], around = []) {
  const shell = buildShell(rooms, doors);
  for (const b of more) addBox(shell, ...b);
  for (const p of around) addProp(shell, ...p);
  const soil = shell.filter(s => s.kind === 'maa');
  for (const p of furniture) p[4] = groundY(soil, p[1], p[2]);
  MAPS[id] = { id, name, icon, rooms, doors, furniture, shell, soil, kinds: Object.keys(KINDS).filter(k => KINDS[k].hide && furniture.some(p => p[0] === k)) };
}
// The place a message or a save names; the home when there is no such place.
const mapOf = id => typeof id === 'string' && Object.hasOwn(MAPS, id) ? MAPS[id] : MAPS.koti;

addMap('koti', 'Koti', '🏠', [
  { name: 'Lastenhuone', at: [-9, -6.5, -3, 0], wall: ['stripes', '#8ccbe8', '#f6f1dc', 0.3], floor: ['planks', '#d9a867', '#b5834a', 0.2, '#cf9c5a'] },
  { name: 'Kylpyhuone', at: [-3, -6.5, 2, 0], wall: ['half', '#5fb8b0', '#eef4ee', 0.25, '#d8efe9', '#2f7f7a'], floor: ['checks', '#f2f2ee', '#3f5563', 0.4] },
  { name: 'Makuuhuone', at: [2, -6.5, 9, 0], wall: ['dots', '#b990cf', '#f3dff0', 0.4], floor: ['planks', '#8a5a3b', '#6b432a', 0.2, '#7f5133'] },
  { name: 'Olohuone', at: [-9, 0, 1, 6.5], wall: ['stripes', '#e8b04a', '#d1912f', 0.24], floor: ['planks', '#b97a45', '#935c30', 0.2, '#ad6f3c'] },
  { name: 'Keittiö', at: [1, 0, 9, 6.5], wall: ['bricks', '#c96a50', '#ecd9c4', 0.16], floor: ['checks', '#f0dfb4', '#b9543f', 0.4] },
], [[-6, 0, 'x', 1.4], [-3, -4.6, 'z', 1.3], [-1.2, 0, 'x', 1.3], [2, -2, 'z', 1.3], [5.2, 0, 'x', 1.4], [1, 3.6, 'z', 2.4]], [
  ['sohva', -6, 5.9, 2], ['matto', -5.8, 3.6, 0], ['sohvapoyta', -5.8, 3.9, 0], ['tv', -8.6, 2.6, 1], ['hylly', -3.2, 0.36, 0], ['hylly', -2.2, 6.2, 2], ['nojatuoli', -3.6, 4.2, 3], ['lamppu', -8.6, 6, 0], ['kukka', -8.5, 0.6, 0], ['kukka', 0.4, 5.9, 0],
  ['poyta', 5.2, 3.6, 0], ['tuoli', 4.7, 4.4, 2], ['tuoli', 5.7, 4.4, 2], ['tuoli', 4.7, 2.8, 0], ['tuoli', 5.7, 2.8, 0], ['kaapisto', 6.6, 6.1, 2], ['hella', 5.05, 6.1, 2], ['jaakaappi', 8.5, 6.05, 2], ['roskis', 8.6, 5.2, 0], ['kaapisto', 8.6, 2, 3], ['jakkara', 2, 6, 0], ['laatikko', 1.6, 0.6, 0],
  ['lastensanky', -8.3, -5.4, 0], ['leikkimatto', -5.6, -3, 0], ['lelulaatikko', -4, -6.1, 0], ['lelulaatikko', -8.6, -1.6, 1], ['nalle', -5.8, -6.1, 0], ['pallo', -4.8, -2.4, 0], ['yopoyta', -7.3, -6.15, 0], ['kaappi', -3.95, -0.45, 2], ['jakkara', -7.2, -2.6, 0],
  ['amme', -1.9, -6, 0], ['pontto', 0.3, -6.05, 0], ['lavuaari', 1.66, -4.6, 3], ['pesukone', 1.55, -5.95, 0], ['pesukone', 1.55, -0.45, 2], ['kori', 0.8, -0.45, 0], ['kori', -2.6, -2.6, 0],
  ['sanky', 5.6, -5.3, 0], ['yopoyta', 4.3, -6.15, 0], ['yopoyta', 6.9, -6.15, 0], ['kaappi', 8.6, -3.2, 3], ['nojatuoli', 8.2, -0.65, 2], ['lamppu', 8.6, -6.1, 0], ['kukka', 2.5, -6, 0], ['laatikko', 2.5, -0.5, 0], ['matto', 5.6, -2.6, 0],
]);

const BLUE_FLOOR = ['checks', '#dfe6e4', '#b9c9cc', 0.5], GYM = ['planks', '#dba35f', '#b98042', 0.2, '#d39a55'];
addMap('koulu', 'Koulu', '🏫', [
  { name: 'Luokka', at: [-9, -6.5, -3, 0.6], wall: ['half', '#79b98a', '#f3eed8', 0.3, '#cfe6cf', '#3f7f55'], floor: ['planks', '#cfa46a', '#a97f49', 0.2, '#c59a60'] },
  { name: 'Kuvisluokka', at: [-3, -6.5, 3, 0.6], wall: ['dots', '#f4c95d', '#e8664f', 0.5], floor: BLUE_FLOOR },
  { name: 'Ruokala', at: [3, -6.5, 9, -0.6], wall: ['checks', '#f6e7c1', '#9ccf8f', 0.45], floor: ['tiles', '#e9d5b5', '#bf9f74', 0.5] },
  { name: 'Käytävä', at: [-9, 0.6, 3, 3.8], wall: ['stripes', '#6fb3c7', '#e8f1ee', 0.5], floor: BLUE_FLOOR },
  { name: 'Opettajainhuone', at: [-9, 3.8, -3, 6.5], wall: ['stripes', '#b8574a', '#cf7463', 0.2], floor: ['planks', '#8a5a3b', '#6b432a', 0.2, '#7f5133'] },
  { name: 'Vessa', at: [-3, 3.8, 3, 6.5], wall: ['tiles', '#a9d6e8', '#f7fbfc', 0.25], floor: ['checks', '#f2f2ee', '#6f8fa3', 0.3] },
  { name: 'Liikuntasali', at: [3, -0.6, 9, 6.5], wall: ['planks', '#d8a765', '#a87a3f', 0.3, '#cd9a57'], floor: GYM },
], [[-6, 0.6, 'x', 1.4], [0, 0.6, 'x', 1.4], [-6, 3.8, 'x', 1.4], [0, 3.8, 'x', 1.4], [-3, 5.2, 'z', 1.3], [-3, -5, 'z', 1.3], [3, -3.5, 'z', 1.3], [3, 2.2, 'z', 1.6], [6, -0.6, 'x', 1.5]], [
  ['liitutaulu', -5.8, -6.3, 0], ['poyta', -7.6, -5, 0], ['karttapallo', -8.55, -6.1, 0], ['hylly', -8.72, -1.6, 1], ['kukka', -8.6, 0.2, 0], ['reppu', -3.35, -2.7, 3], ['reppu', -4.8, 0.25, 2],
  ...[-7.5, -5.9, -4.3].flatMap(x => [-3.3, -1.7].flatMap(z => [['pulpetti', x, z, 0], ['koulutuoli', x, z + 0.5, 2]])),
  ['kaapisto', 0.2, -6.08, 0], ['maalausteline', -1.7, -4.2, 0], ['maalausteline', 0.1, -4.3, 0], ['maalausteline', 1.8, -5, 3], ['poyta', 0, -2, 0], ['jakkara', -0.5, -1.25, 0], ['jakkara', 0.5, -1.25, 0], ['jakkara', -0.5, -2.75, 0], ['jakkara', 0.5, -2.75, 0], ['hylly', 2.72, -1.6, 3], ['lavuaari', -2.66, -2.4, 1], ['roskis', 2.6, 0.2, 0], ['laatikko', -2.55, 0.15, 0],
  ['tarjoilu', 6.4, -6.03, 0], ['jaakaappi', 8.5, -6.05, 0], ['ruokapoyta', 5.4, -3.3, 1], ['penkki', 4.8, -3.3, 1], ['penkki', 6, -3.3, 1], ['ruokapoyta', 7.6, -3.3, 1], ['penkki', 7, -3.3, 1], ['roskis', 8.6, -1, 0], ['kukka', 3.45, -1.05, 0], ['laatikko', 3.5, -6, 0],
  ['lokerot', -7.9, 0.92, 0], ['lokerot', -4.2, 0.92, 0], ['lokerot', -2.35, 0.92, 0], ['penkki', -3.6, 3.48, 2], ['reppu', -8, 3.45, 2], ['reppu', -4.85, 3.48, 2], ['koripallo', -8.6, 2.4, 0], ['roskis', 1.3, 0.95, 0], ['kukka', 2.55, 3.4, 0],
  ['sohva', -7.2, 5.92, 2], ['hylly', -4.2, 6.2, 2], ['lamppu', -8.62, 6.1, 0], ['kukka', -5.4, 6.1, 0], ['nojatuoli', -4.1, 4.4, 0],
  ['pontto', -1.6, 6.04, 2], ['koppi', -0.8, 5.72, 0], ['pontto', 0, 6.04, 2], ['koppi', 0.8, 5.72, 0], ['pontto', 1.6, 6.04, 2], ['lavuaari', 1.4, 4.15, 0], ['lavuaari', 2.35, 4.15, 0], ['roskis', -2.7, 4.2, 0],
  ['koriteline', 6, 5.85, 2], ['pukki', 6.9, 2.4, 1], ['patja', 8.5, 4.6, 1], ['patja', 7.9, 6, 0], ['puolapuut', 8.8, 1.2, 3], ['puolapuut', 8.8, 3.1, 3], ['penkki', 3.32, 5.1, 1], ['koripallo', 4.2, 6, 0], ['koripallo', 5.4, 3.6, 0], ['kartio', 4.6, 1, 0], ['kartio', 5.6, 1.9, 0], ['kartio', 4.6, 2.9, 0], ['kartio', 8.5, -0.2, 0],
]);

const SHOP = ['tiles', '#ece7da', '#c9c2b0', 0.6];
addMap('kauppa', 'Kauppa', '🛒', [
  { name: 'Hedelmäosasto', at: [-9, -6.5, -2.5, -0.5], wall: ['stripes', '#7dbb52', '#a5d37a', 0.35], floor: ['planks', '#c99b62', '#a2763f', 0.2, '#be8f56'] },
  { name: 'Kylmiö', at: [-2.5, -6.5, 2.5, -0.5], wall: ['tiles', '#bfe0ee', '#6fa9c4', 0.35], floor: ['checks', '#e6f1f5', '#c3dbe5', 0.5] },
  { name: 'Varasto', at: [2.5, -6.5, 9, -0.5], wall: ['bricks', '#a9b0b5', '#d6dadc', 0.2], floor: ['speckle', '#8f979c', '#868e93', 0.12, '#989fa4'] },
  { name: 'Hyllyt', at: [-9, -0.5, 3, 6.5], wall: ['half', '#e8664f', '#fbeed2', 0.4, '#f0856f', '#b83f2c'], floor: SHOP },
  { name: 'Kassat', at: [3, -0.5, 9, 6.5], wall: ['checks', '#f6cf57', '#f9e39a', 0.5], floor: SHOP },
], [[-6, -0.5, 'x', 2], [0, -0.5, 'x', 1.3], [6, -0.5, 'x', 1.4], [-2.5, -3.5, 'z', 1.3], [2.5, -3.5, 'z', 1.3], [3, 3, 'z', 2.6]], [
  ['hedelmatiski', -7.2, -3.6, 0], ['hedelmatiski', -4.5, -3.6, 0], ['hedelmalaatikko', -8.4, -6.1, 0], ['hedelmalaatikko', -7.6, -6.1, 0], ['hedelmalaatikko', -5.9, -6.1, 0], ['meloni', -5, -6.1, 0], ['meloni', -4.35, -6.1, 0], ['meloni', -8.6, -5.3, 0], ['kukka', -2.95, -6.1, 0], ['sakki', -8.5, -0.95, 2], ['sakki', -3.1, -0.95, 2], ['ostoskori', -4.2, -0.9, 2],
  ['kylmakaappi', -1.6, -6.08, 0], ['kylmakaappi', 0, -6.08, 0], ['kylmakaappi', 1.6, -6.08, 0], ['pakastin', 0, -3.6, 0], ['maitolaatikko', -2.1, -1, 1], ['maitolaatikko', 2.1, -0.9, 0], ['maitolaatikko', 2.1, -1.5, 0], ['pullo', -2.15, -5.2, 0], ['laatikko', -1.3, -0.95, 0],
  ['kuormalava', 3.7, -5.75, 0], ['kuormalava', 5.4, -5.75, 0], ['tavarahylly', 7.6, -6.05, 0], ['kuormalava', 8.3, -1.6, 1], ['tynnyri', 3.05, -1, 0], ['tynnyri', 3.75, -1, 0], ['laatikko', 5.6, -3.4, 0], ['laatikko', 6.25, -3.4, 0], ['laatikko', 6.25, -2.75, 0], ['sakki', 8.6, -4.3, 3], ['karry', 7.2, -1.1, 1],
  ...[-7.1, -5.1, -3.1].flatMap(x => [2, 4.4].map(z => ['tavarahylly', x, z, 1])), ['tolkkipino', 1.6, 5.3, 0], ['tolkkipino', 1.7, 0.9, 0], ['pullo', -0.9, 6.1, 0], ['pullo', -0.35, 6.1, 0], ['karry', 0.6, 5.85, 0], ['ostoskori', 2.6, 0, 3], ['hedelmalaatikko', -8.6, 0.3, 1], ['roskis', -8.7, 6.1, 0],
  ['kassa', 5, 2.6, 1], ['kassa', 6.8, 2.6, 1], ['kassa', 8.5, 2.6, 1], ['karry', 8.5, 5.85, 2], ['karry', 7.8, 5.85, 2], ['karry', 7.1, 5.85, 2], ['ostoskori', 3.45, 0, 1], ['ostoskori', 5.6, 6.1, 2], ['kukka', 8.5, 0, 0], ['roskis', 4.5, -0.15, 0], ['tolkkipino', 3.6, 5.9, 0],
]);

const HEDGE = ['speckle', '#3f8f45', '#357c3c', 0.09, '#4a9a4e'], BARN = ['stripes', '#a8382f', '#982f28', 0.18], FENCE = ['planks', '#c08a52', '#7d532c', 0.32, '#b57f48'], GRASS = ['speckle', '#7fb858', '#76ae50', 0.12, '#8ac163'];
addMap('maatila', 'Maatila', '🚜', [
  { name: 'Lato', at: [-9, -6.5, -2.5, -0.5], wall: BARN, floor: ['speckle', '#d2b268', '#c6a558', 0.1, '#dcbf7a'] },
  { name: 'Talli', at: [-2.5, -6.5, 3, -0.5], wall: ['planks', '#a87445', '#6e4826', 0.25, '#9c693c'], floor: ['bricks', '#a59a8c', '#7f7568', 0.25] },
  { name: 'Kasvimaa', at: [3, -6.5, 9, -0.5], wall: HEDGE, floor: ['speckle', '#8a6442', '#7e5a3a', 0.12, '#94704c'], h: 1.7 },
  { name: 'Piha', at: [-9, -0.5, 3, 6.5], wall: FENCE, floor: GRASS, h: 1.3, sides: { n: [BARN, WALL_H] } },
  { name: 'Laidun', at: [3, -0.5, 9, 6.5], wall: FENCE, floor: ['speckle', '#8fc468', '#86bb5f', 0.12, '#9acb74'], h: 1.3, sides: { n: [HEDGE, 1.7] } },
], [[-6, -0.5, 'x', 2], [0.2, -0.5, 'x', 1.4], [6, -0.5, 'x', 1.4], [-2.5, -3.5, 'z', 1.3], [3, -3.5, 'z', 1.3], [3, 3, 'z', 2]], [
  ['heinakasa', -7.7, -5.7, 0], ['paali', -5.7, -6.05, 0], ['paali', -4.6, -6.05, 0], ['paali', -8.55, -2.6, 1], ['tonkka', -3, -6.1, 0], ['tonkka', -3, -5.6, 0], ['sakki', -8.5, -0.95, 2], ['kottikarry', -5.6, -3.4, 1], ['tynnyri', -3.05, -1.05, 0], ['laatikko', -4.2, -0.95, 0],
  ['pilttuu', -0.7, -5.37, 0], ['pilttuu', 1.1, -5.37, 0], ['kaukalo', -1.6, -6.1, 0], ['kaukalo', 0.2, -6.1, 0], ['kaukalo', 2.05, -6.1, 0], ['lammas', 0.2, -5, 2], ['paali', -1.85, -0.95, 0], ['sanko', -1.6, -5.5, 0], ['sanko', 2.5, -0.95, 0], ['tynnyri', 1.7, -1.1, 0], ['sakki', 2, -5.3, 0],
  ...[5.1, 7.3].flatMap(x => [-4.7, -3.2].map(z => ['kasvipenkki', x, z, 0])), ['linnunpelatin', 6.3, -6, 0], ['kurpitsa', 3.5, -0.95, 0], ['kurpitsa', 8.5, -0.95, 0], ['kurpitsa', 8.5, -6.05, 0], ['kottikarry', 8.4, -2, 0], ['sanko', 4.3, -0.9, 0],
  ['traktori', -7.6, 3, 0], ['kaivo', -4.6, 3.6, 0], ['sanko', -3.75, 3.6, 0], ['puu', 1.4, 5.2, 0], ['puu', -3, 5.4, 0], ['pensas', -8.4, 5.9, 0], ['pensas', -5.6, 5.9, 0], ['pensas', 2.4, 0.15, 0], ['paali', -3.1, 0, 0], ['tonkka', -2.1, -0.1, 0], ['kanto', -0.6, 5.7, 0], ['tynnyri', -8.5, 0.05, 0],
  ['lammas', 5.2, 1.8, 0], ['lammas', 6.8, 4, 1], ['lammas', 5.6, 5.6, 3], ['puu', 7.9, 1.2, 0], ['kaukalo', 8.6, 5.3, 3], ['pensas', 3.6, 5.8, 0], ['pensas', 3.65, 0.1, 0], ['kanto', 4.9, 3.9, 0], ['paali', 8.5, 2.9, 1], ['kurpitsa', 8.5, 0, 0],
]);

// ---- Outdoors, with heights (#971) ----
// The land beyond the edge: one wide ground, and steps of hills: [x, z, w, d, how high].
const land = (pat, hills, hill) => [[0, -0.7, 0, 90, 0.55, 90, pat, 'tausta'], ...hills.map(([x, z, w, d, h]) => [x, -0.2, z, w, h + 0.2, d, hill, 'tausta'])];
const EARTH = ['planks', '#b5835a', '#85593a', 0.34, '#a5744c'], RED_ROCK = ['planks', '#c0714a', '#8f4c30', 0.4, '#b06541'], GREY_ROCK = ['speckle', '#8b8d8a', '#7b7e7c', 0.16, '#989a96'];
const MOSS = ['speckle', '#6f9a4a', '#668f43', 0.12, '#7ba654'], SAND = ['speckle', '#d9bd85', '#cfb179', 0.12, '#e2c892'], STEPS = ['bricks', '#a08a72', '#75624e', 0.25], LOGS = ['planks', '#a8764a', '#6e4826', 0.24, '#9c6b41'];
addMap('rotko', 'Rotko', '🏞️', [
  { name: 'Länsireuna', at: [-9, -6.5, -4, 1.5], y: 2, rock: RED_ROCK, wall: HEDGE, floor: MOSS, h: 1.2, sides: { e: 0, s: 0 } },
  { name: 'Leiri', at: [-9, 1.5, -4, 6.5], y: 1, rock: EARTH, wall: LOGS, floor: GRASS, h: 1.2, sides: { n: 0, e: 0 } },
  { name: 'Rotkon pohja', at: [-4, -6.5, 4, 0], wall: RED_ROCK, floor: SAND, h: 3.2, sides: { s: 0, w: 0, e: 0 } },
  { name: 'Puronvarsi', at: [-4, 0, 4, 6.5], wall: EARTH, floor: SAND, h: 1.5, sides: { n: 0, w: 0, e: 0 } },
  { name: 'Itäreuna', at: [4, -6.5, 9, 0.5], y: 2, rock: RED_ROCK, wall: HEDGE, floor: MOSS, h: 1.2, sides: { w: 0, s: 0 } },
  { name: 'Niitty', at: [4, 0.5, 9, 6.5], y: 1, rock: EARTH, wall: LOGS, floor: GRASS, h: 1.2, sides: { n: 0, w: 0 } },
], [[-4, -5.8, 'z', 1.2], [-1.4, -5.8, 'z', 1.2], [-4, 4, 'z', 1.2], [-2.8, 4, 'z', 1.2], [-8, 1.5, 'x', 1.2], [-8, 2.7, 'x', 1.2], [4, -0.9, 'z', 1.2], [1.4, -0.9, 'z', 1.2], [4, 4, 'z', 1.2], [2.8, 4, 'z', 1.2], [8, 0.5, 'x', 1.2], [8, 1.7, 'x', 1.2]], [
  ['kuusi', -8.2, -5.6, 0], ['pikkukuusi', -6.4, -6, 0], ['kivi', -8.3, -3.2, 1], ['halkopino', -8.6, -1, 1], ['sieni', -5.9, -1.4, 0], ['pensas', -4.9, 0.7, 0], ['kanto', -6.7, -3.6, 0],
  ['teltta', -7.7, 5.2, 1], ['nuotio', -5.5, 5, 0], ['rinkka', -6.2, 6.15, 2], ['halkopino', -4.9, 6.1, 2], ['kanto', -6.1, 3.9, 0], ['sieni', -4.6, 2, 0],
  ['kivi', -0.6, -6, 0], ['kivi', 3.4, -4.4, 1], ['pikkukuusi', 3.4, -5.9, 0], ['pensas', -3.4, -1, 0], ['sieni', -3.5, -4.6, 0], ['kanto', 1.9, -6, 0],
  ['pensas', -3.4, 1, 0], ['kivi', -2.4, 5.95, 0], ['rinkka', 3.6, 5.9, 2], ['sieni', 2.3, 5.9, 0], ['halkopino', 3.6, 1.4, 3], ['pikkukuusi', -0.5, 5.9, 0],
  ['kuusi', 7.9, -5.4, 0], ['pikkukuusi', 5, -5.9, 0], ['kivi', 8.3, -3.2, 1], ['sieni', 6, -1.9, 0], ['pensas', 8.3, -1.4, 0], ['kanto', 6.2, -4, 0], ['halkopino', 5.4, 0.1, 2],
  ['kivi', 8.3, 5.8, 0], ['pikkukuusi', 5, 5.9, 0], ['nuotio', 6.5, 4, 0], ['rinkka', 8.6, 3.8, 3], ['sieni', 5, 1.2, 0], ['kuusi', 6.7, 5.9, 0],
], [
  ...stairs(-4, -6.4, -1.55, -5.2, 'w', 0, 2, STEPS), ...stairs(-4, 3.4, -2.95, 4.6, 'w', 0, 1, STEPS), ...stairs(-8.6, 1.5, -7.4, 2.55, 'n', 1, 2, STEPS),
  ...stairs(1.55, -1.5, 4, -0.3, 'e', 0, 2, STEPS), ...stairs(2.95, 3.4, 4, 4.6, 'e', 0, 1, STEPS), ...stairs(7.4, 0.5, 8.6, 1.55, 'n', 1, 2, STEPS),
  [0.8, 0, 0, 1, 0.02, 13, ['speckle', '#4f9fc0', '#4593b5', 0.16, '#62b0ce'], 'vesi'],
  [0, 1.88, -3.2, 8, 0.12, 1.3, ['stripes', '#a8764a', '#7d532c', 0.2], 'silta'], ...[-3.82, -2.58].map(z => [0, 2, z, 8, 0.1, 0.06, '#7d532c', 'silta']),
  ...land(MOSS, [[-15, -4, 11, 26, 2], [-19, -8, 12, 20, 4], [15, -4, 11, 26, 2], [20, -6, 12, 22, 4.5], [-10, -17, 15, 12, 4.5], [10, -18, 14, 14, 5.5], [0, -28, 60, 8, 8]], RED_ROCK),
], [['kuusi', -11, -8, 0, 2], ['kuusi', -10.6, 0, 0, 2], ['kuusi', 11, -7.6, 0, 2], ['kuusi', 10.8, 1.6, 0, 2], ['kuusi', -11, 5, 0, 2], ['kuusi', 11.4, 6, 0, 2], ['kuusi', -4, 10, 0, 0], ['kuusi', 5, 9, 0, 0]]);

const CASTLE = ['bricks', '#9a9488', '#6f6a60', 0.3], TOWER = ['bricks', '#857f86', '#5f5a62', 0.26], HALL = ['bricks', '#a8705a', '#74493a', 0.2], PAVING = ['tiles', '#b0a894', '#8d8574', 0.6];
// The teeth of a castle's wall just outside the edge: along x (axis 0) or z (axis 1) at `at`, from a to b, from the ground up to y.
const teeth = (axis, at, a, b, y, pat) => Array.from({ length: Math.round((b - a) / 1.1) + 1 }, (_, i, n = Math.round((b - a) / 1.1) + 1) => [a + (i + 0.5) * (b - a) / n, i]).flatMap(([p, i]) => { const w = (b - a) / (Math.round((b - a) / 1.1) + 1), h = i % 2 ? y : y + 0.55; return [axis ? [at, -0.1, p, 0.5, h + 0.1, w, pat, 'tausta'] : [p, -0.1, at, w, h + 0.1, 0.5, pat, 'tausta']]; });
addMap('linna', 'Linna', '🏰', [
  { name: 'Linnanpiha', at: [-5, -1.5, 4, 6.5], wall: CASTLE, floor: PAVING, h: 2.1, sides: { w: 0, e: 0 } },
  { name: 'Länsivalli', at: [-9, -1.5, -5, 6.5], y: 2, rock: CASTLE, wall: CASTLE, floor: GRASS, h: 1.1, sides: { n: 0, e: 0 } },
  { name: 'Yrttitarha', at: [4, -1.5, 9, 6.5], y: 1, rock: EARTH, wall: HEDGE, floor: MOSS, h: 1.6, sides: { n: 0, w: 0 } },
  { name: 'Vahtitorni', at: [-9, -6.5, -5, -1.5], y: 2.5, rock: TOWER, wall: TOWER, floor: ['checks', '#8d8574', '#7c7565', 0.5], h: 1.1, sides: { s: 0, e: 0 } },
  { name: 'Raunioitunut sali', at: [-5, -6.5, 4, -1.5], y: 0.5, rock: CASTLE, wall: HALL, floor: ['checks', '#a0584a', '#c9b08a', 0.5], h: 2.6, sides: { w: 0, e: 0, s: [HALL, 1.6] } },
  { name: 'Päätorni', at: [4, -6.5, 9, -1.5], y: 3, rock: TOWER, wall: TOWER, floor: ['checks', '#8d8574', '#7c7565', 0.5], h: 1.1, sides: { s: 0, w: 0 } },
], [[-0.5, -1.5, 'x', 1.6], [-5, 5.8, 'z', 1.2], [-2.4, 5.8, 'z', 1.2], [4, 1.6, 'z', 1.2], [2.8, 1.6, 'z', 1.2], [-7, -1.5, 'x', 1.2], [-5, -5.8, 'z', 1.2], [-2.4, -5.8, 'z', 1.2], [4, -5.8, 'z', 1.2], [0.7, -5.8, 'z', 1.2], [8.2, -1.5, 'x', 1.2], [8.2, 1.1, 'x', 1.2]], [
  ['kaivo', 1.8, 4.2, 0], ['tynnyri', 3.5, 6, 0], ['tynnyri', 2.7, 6, 0], ['kanuuna', -4.2, 1.1, 1], ['soihtu', -2.2, -1.1, 0], ['soihtu', 1.2, -1.1, 0], ['arkku', 3.5, -0.6, 3], ['sakki', 0.5, 6.05, 0], ['haarniska', -4.65, 3.2, 1], ['katapultti', 2, 0.9, 0],
  ['kanuuna', -8.1, 1, 3], ['kanuuna', -8.1, 4, 3], ['lippu', -8.5, 6, 2], ['tynnyri', -5.7, 2.6, 0], ['soihtu', -8.6, -0.9, 0], ['arkku', -6.9, 6.1, 2],
  ['lippu', -8.5, -6.1, 0], ['haarniska', -6.9, -6.1, 0], ['arkku', -8.6, -3.8, 1], ['kanuuna', -7, -4.2, 2], ['soihtu', -5.5, -2.2, 0],
  ['valtaistuin', -0.9, -6, 0], ['haarniska', -1.95, -4.5, 0], ['poyta', -0.9, -3.4, 0], ['soihtu', -4.6, -2, 0], ['tynnyri', 3.5, -2.1, 0], ['arkku', -4.6, -3.6, 1], ['sakki', 2.7, -2, 0], ['haarniska', 3.65, -4, 3],
  ['lippu', 8.4, -6.1, 0], ['arkku', 6, -6.1, 0], ['kanuuna', 7, -4, 2], ['soihtu', 4.6, -2, 0], ['tynnyri', 8.5, -4.6, 0], ['valtaistuin', 5.6, -2.5, 2],
  ['kasvipenkki', 5.8, 3.6, 0], ['kasvipenkki', 5.8, 5, 0], ['pensas', 8.3, 5.8, 0], ['pensas', 4.8, -0.8, 0], ['sakki', 8.5, 3, 0], ['lippu', 4.6, 6.1, 2], ['pensas', 6.4, 0.6, 0],
], [
  ...stairs(-5, 5.2, -2.55, 6.4, 'w', 0, 2, STEPS), ...stairs(2.95, 1, 4, 2.2, 'e', 0, 1, STEPS), ...stairs(-1.3, -1.5, 0.3, -1.15, 'n', 0, 0.5, STEPS), ...stairs(-7.6, -1.5, -6.4, -1.15, 'n', 2, 2.5, STEPS),
  ...stairs(-5, -6.4, -2.55, -5.2, 'w', 0.5, 2.5, STEPS), ...stairs(0.85, -6.4, 4, -5.2, 'e', 0.5, 3, STEPS), ...stairs(7.6, -1.5, 8.8, 0.95, 'n', 1, 3, STEPS),
  ...teeth(1, -9.25, -6.5, -1.5, 3.6, TOWER), ...teeth(1, -9.25, -1.5, 6.5, 3.1, CASTLE), ...teeth(0, -6.75, -9.5, -5, 3.6, TOWER), ...teeth(0, -6.75, 4, 9.5, 4.1, TOWER), ...teeth(1, 9.25, -6.5, -1.5, 4.1, TOWER), ...teeth(0, 6.75, -9.5, -5, 3.1, CASTLE), ...teeth(0, 6.75, -5, 4, 2.1, CASTLE),
  [0, -0.15, 0, 27, 0.1, 22, ['speckle', '#4f8fae', '#4785a4', 0.3, '#5c9cba'], 'tausta'],
  ...land(GRASS, [[-22, -4, 10, 30, 1.6], [-26, -10, 10, 24, 3.4], [22, -4, 9, 30, 1.6], [4, -24, 40, 9, 2], [-8, -29, 34, 8, 4.4], [2, 24, 44, 8, 1.4]], MOSS),
], [['puu', -16, -9, 0, -0.15], ['puu', -15.5, 3, 0, -0.15], ['kuusi', -17, 8, 0, -0.15], ['puu', 15.6, -6, 0, -0.15], ['kuusi', 16.5, 1, 0, -0.15], ['puu', 15.4, 7, 0, -0.15], ['kuusi', -6, -14, 0, -0.15], ['puu', 1, -13, 0, -0.15], ['kuusi', 8, -14, 0, -0.15]]);

const SEA = ['speckle', '#3f87ad', '#397ea3', 0.35, '#4a93b8'], RAIL = ['planks', '#7f98a5', '#4c6470', 0.3, '#758e9b'], REDWOOD = ['planks', '#a8442f', '#74291c', 0.24, '#9c3d2a'], BLUEWOOD = ['planks', '#4b7fa0', '#2f5875', 0.24, '#457695'], YELLOWWOOD = ['planks', '#d9a441', '#a5742a', 0.24, '#cf993a'];
addMap('satama', 'Satama', '⚓', [
  { name: 'Laituri', at: [-5, 0.5, 4, 6.5], wall: RAIL, floor: LOGS, h: 1.1, sides: { n: 0, w: 0, e: 0 } },
  { name: 'Ranta', at: [4, 0.5, 9, 6.5], wall: GREY_ROCK, floor: SAND, h: 1.1, sides: { n: 0, w: 0 } },
  { name: 'Kalatori', at: [-9, 0.5, -5, 6.5], y: 1, rock: GREY_ROCK, wall: BLUEWOOD, floor: PAVING, h: 2.2, sides: { n: 0, e: 0, s: [RAIL, 1.1] } },
  { name: 'Kylänraitti', at: [-9, -6.5, -3, 0.5], y: 2, rock: GREY_ROCK, wall: YELLOWWOOD, floor: ['bricks', '#a59a8c', '#7f7568', 0.25], h: 2.4, sides: { e: 0, s: 0 } },
  { name: 'Veneveistämö', at: [-3, -6.5, 3, 0.5], y: 1, rock: GREY_ROCK, wall: REDWOOD, floor: ['speckle', '#a08c70', '#948166', 0.12, '#ab977b'], h: 2.6, sides: { w: 0, e: 0, s: 0 } },
  { name: 'Majakkakallio', at: [3, -6.5, 9, 0.5], y: 3, rock: GREY_ROCK, wall: RAIL, floor: MOSS, h: 1.1, sides: { w: 0, s: 0 } },
], [[-5, 3.1, 'z', 1.2], [-3.8, 3.1, 'z', 1.2], [-7, 0.5, 'x', 1.2], [-7, 1.7, 'x', 1.2], [-3, -5, 'z', 1.2], [-1.8, -5, 'z', 1.2], [2, 0.5, 'x', 1.2], [2, 1.7, 'x', 1.2], [3, -1.8, 'z', 1.2], [0.4, -1.8, 'z', 1.2], [8.2, 0.5, 'x', 1.2], [8.2, 4.5, 'x', 1.2]], [
  ['kontti', -2.7, 5.75, 0], ['poiju', 1.1, 6, 0], ['poiju', 3.5, 1, 0], ['koysi', 0, 6, 0], ['katiska', -4.4, 5.9, 0], ['kalalaatikko', -4.4, 0.95, 0], ['kalalaatikko', -3.3, 0.95, 0], ['ankkuri', 2.6, 6.1, 2],
  ['soutuvene', 5.8, 3.4, 0], ['lokki', 6.9, 5.8, 0], ['poiju', 8.4, 5.9, 0], ['koysi', 4.8, 1.1, 0], ['ankkuri', 4.7, 6.1, 2], ['katiska', 6.6, 0.95, 0],
  ['kalalaatikko', -8.6, 2.6, 1], ['kalalaatikko', -8.6, 4.2, 1], ['tynnyri', -8.5, 6, 0], ['katiska', -7.2, 6.05, 2], ['poiju', -5.5, 6, 0], ['lokki', -5.5, 1.1, 0], ['koysi', -6.6, 4.1, 0],
  ['penkki', -6.2, -6.15, 0], ['kukka', -8.5, -6.1, 0], ['kukka', -4.4, -6.1, 0], ['tynnyri', -8.5, -1, 0], ['ankkuri', -8.7, -3.4, 1], ['kalalaatikko', -4.2, 0.1, 2], ['lokki', -5.4, -2.6, 1],
  ['soutuvene', 1.3, -5, 1], ['koysi', -2.5, -6.05, 0], ['poiju', -2.5, -1.8, 0], ['katiska', -1, -0.1, 2], ['tynnyri', 2.5, -3.4, 0], ['kalalaatikko', -0.9, -6.1, 0],
  ['majakka', 7, -4.5, 0], ['pensas', 4.4, -5.9, 0], ['lokki', 5.2, -0.2, 2], ['koysi', 8.5, -2, 0], ['ankkuri', 3.8, -4, 1], ['tynnyri', 8.5, -6, 0], ['pensas', 6.2, -1.6, 0],
], [
  ...stairs(-5, 2.5, -3.95, 3.7, 'w', 0, 1, STEPS), ...stairs(-7.6, 0.5, -6.4, 1.55, 'n', 1, 2, STEPS), ...stairs(-3, -5.6, -1.95, -4.4, 'w', 1, 2, STEPS),
  ...stairs(1.4, 0.5, 2.6, 1.55, 'n', 0, 1, STEPS), ...stairs(0.55, -2.4, 3, -1.2, 'e', 1, 3, STEPS), ...stairs(7.6, 0.5, 8.8, 4.35, 'n', 0, 3, STEPS),
  [6.5, 0, 5.75, 4.8, 0.02, 1.3, ['speckle', '#5fa9c6', '#549dbb', 0.16, '#72b8d2'], 'vesi'],
  ...land(SEA, [[-15, -8, 11.8, 14, 2], [-4, -14, 26, 14.8, 2], [-6, -22, 26, 8, 4.5], [12, -11, 8, 9, 1], [24, 10, 9, 6, 1.2], [-20, 20, 10, 6, 1.5]], GREY_ROCK),
], [['kuusi', -11, -9, 0, 2], ['kuusi', -6, -9.5, 0, 2], ['kuusi', 0, -10, 0, 2], ['kuusi', -11.5, -4, 0, 2], ['kuusi', 4, -9, 0, 2], ['kontti', -12, 2, 0, -0.15], ['soutuvene', 3, 9.5, 1, -0.3], ['soutuvene', -7, 10, 1, -0.3], ['poiju', 8, 12, 0, -0.3], ['poiju', -1, 13, 0, -0.3]]);
