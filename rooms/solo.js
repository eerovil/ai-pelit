import declarations from './solo.json' with {type:'json'};

// The first two clients did not include the pair in their watch requests.
export function soloSupport(game, version) {
  return declarations[game + '/' + version];
}
