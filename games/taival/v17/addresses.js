'use strict';

// Thumb callbacks include the low mode bit. Only the two verified cartridges use these tables.
// The code of the English cartridge.
const taivalCode = {
  // Tasks that wait for a menu, a list, an amount or a press.
  menus: [
    0x0809cc99, 0x0809ac11, 0x0808c39d, 0x080bf561, 0x08109be5, 0x0813dda1,
    0x08132569, 0x0810e359, 0x08122c5d, 0x081256c1, 0x0811fea5, 0x08123931,
    0x08123e8d, 0x08123f81, 0x08124829, 0x08125dbd, 0x08126171, 0x08127269,
    0x080ec325, 0x080ec15d, 0x080eb81d, 0x080ebab9,
  ],
  lists: [
    0x08108f0d, 0x0809bbc1, 0x0810dea1, 0x081322d5, 0x0813da69, 0x080cbb29,
    0x080ebf41,
  ],
  amounts: [
    0x08109ded, 0x0810a85d, 0x0810ab89, 0x0810e6d9, 0x0813e011, 0x0813e691,
    0x08132bc9,
  ],
  presses: [
    0x08109f45, 0x0810a1d1, 0x0810aaf5, 0x0810e4f5, 0x0810e549, 0x0810e849,
    0x0813e165, 0x0813e291, 0x0813e8d5, 0x08132759, 0x08132e0d, 0x0809bf69,
    0x080a1f49, 0x081264c9, 0x08126529,
    0x0812492d, 0x08125d2d, 0x081265f9,
  ],
  multi: 0x0809cc99,
  push: 0x0805cd0d,
  startTask: 0x0806f1f1,
  startMenu: 0x0806f281,
  saveTask: 0x0806f6d5,
  saving: [0x0806f7f9, 0x0806f8dd],
  buy: 0x0809ade5,
  buyAmount: 0x0809bd8d,
  tmCase: 0x08131865,
  berries: 0x0813ce01,
  using: 0x0811c6fd, // an item used on a creature, and the step where each of its tasks waits for a press
  used: [[0x0811c835, 12], [0x0811cbe5, 8]],
  moveScreen: 0x08137ee9,
  forget: 0x081393d5,
  listData: 0x08106ecd,
  pcOn: 0x080a0b0d,
  itemPc: 0x0810d471,
  bag: 0x08107ee1,
  party: 0x0811eba1,
  partyInput: 0x0811fb29,
  intro: 0x080ec9d5,
  title: 0x08078b9d,
  field: 0x080565b5,
  story: 0x0812eb11,
  name: 0x0809fb71,
  battle: 0x08011101,
  guide: 0x0812f0b1,
  prologue: 0x0812f4a9,
  gender: 0x0812ffa5,
  confirm: 0x08130555,
  rival: 0x08130325,
  yes: 0x0809ce55,
  picture: 0x0809d289,
  wait: 0x0806b899,
  actions: [0x0802e439, 0x080e763d],
  safari: 0x080dd5a5,
  moves: [0x0802ea11, 0x080e7989],
  target: 0x0802e675,
  grass: 0x080db3ed,
  tracks: 0x080dbafd,
  impact: 0x080dcce1,
  ripple: 0x080dcd1d,
  doors: [0x0807dfbd, 0x0807ec35], // first and last of the door and stair tasks
  stairsIn: 0x080847c1,
  stairsOut: 0x08084a25,
  // Tasks that wait for a choice or a quick press the phone has no buttons for.
  waits: [0x0809cfdd, 0x0805d305, 0x08106be9, 0x080469fd],
  transitions: [
    0,
    0x0810d4a1, 0x08107ecd, 0x081279e1,
    0x08030aed, 0x08077765, 0x08030add, 0x080777e9, 0x08107f11, 0x0811ebd1, 0x080cc145, 0x08128185,
    0x080ec821, 0x080ec5b9, 0x080ec871, 0x08078915, 0x0800c301,
    0x0800c2d5, 0x0809d9e1, 0x08130c65, 0x08056645, 0x080565a9,
    0x0805671d, 0x0805674d, 0x080c9bd1, 0x080c9bfd, 0x0800fd9d,
    0x0800fe25, 0x08010509, 0x080804ad, 0x080567dd, 0x08056809,
    0x08107eb9, 0x08126eb1, 0x0809ae15, 0x08131895, 0x0813ce31,
    0x08135c35, 0x08124d91, 0x08124da1, 0x08124db1, 0x08123731,
    0x080568c5, 0x080568e1, 0x080566a5,
  ],
};

// The Finnish cartridge has the same code, but every address in it past this one is 16 bytes further on.
// Smaller numbers in the table, such as the steps of a task, stay as they are.
// The shift is known up to 0x08084a25 and from 0x0808c39d on: check an address between them in both games.
const taivalFinnish = value => Array.isArray(value) ? value.map(taivalFinnish) : value > 0x08084a25 ? value+16 : value;

// Texts, pictures and sounds have places of their own in each.
const taivalAddresses = {
  en: {
    ...taivalCode,
    things: 0x083db028,
    places: 0x083f1cac,
    font: 0x081ff300,
    front: 0x082350ac,
    palette: 0x0823730c,
    attacks: 0x08247094,
    rivals: 0x08463124,
    letters: 0x083e22d0,
    frame: 0x08470d6c,
    frameColors: 0x0847190c,
    songs: 0x084a32cc,
    maps: 0x083526a8,
  },
  fi: {
    ...Object.fromEntries(Object.entries(taivalCode).map(([name,value]) => [name,taivalFinnish(value)])),
    things: 0x083d8fa4,
    places: 0x083efc28,
    font: 0x081fd7a8,
    front: 0x08233554,
    palette: 0x082357b4,
    attacks: 0x0824553c,
    rivals: 0x08461ab4,
    letters: 0x083e024c,
    frame: 0x0846f6fc,
    frameColors: 0x0847029c,
    songs: 0x084a12a8,
    maps: 0x08350bb8,
  },
};
