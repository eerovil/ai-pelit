'use strict';
// Practice can undo even mate. Keep that board live until the host chooses
// replay or exits. Order pictures by stream sequence, never by move count.
function installChessFriends() {
  let position = null, terminal = false;
  function capture() {
    return {
      ...snapshot(), mine:game.mine, level:game.level, practice:!!game.practice,
      phase:terminal ? 'done' : 'board',
      thinking, selected, inspect, promotion:!!pendingPromo, why, endHidden,
      held:drag?.moved ? {from:drag.from, x:(drag.x-view.x)/view.cell, y:(drag.y-view.y)/view.cell} : null
    };
  }
  const square = n => Number.isInteger(n) && n >= -1 && n < 64;
  const side = p => p && typeof p.name === 'string';
  function valid(s) {
    if (!Array.isArray(s.moves) || !side(s.white) || !side(s.black) ||
        !['w','b'].includes(s.mine) || !Number.isInteger(s.level) || !LEVELS[s.level] ||
        !('result' in s) || !('why' in s) ||
        !square(s.selected) || !square(s.inspect) ||
        ![s.practice, s.thinking, s.promotion, s.endHidden].every(b => typeof b === 'boolean') ||
        (s.phase !== 'board' && !(s.phase === 'done' && s.result && !s.practice)) ||
        (s.held !== null && (!s.held || !square(s.held.from) || s.held.from < 0 ||
          !Number.isFinite(s.held.x) || !Number.isFinite(s.held.y))) ||
        (s.why !== null && (!s.why || !Array.isArray(s.why.shake) || !s.why.shake.every(square) ||
          !square(s.why.king) || typeof s.why.text !== 'string'))) return false;
    if (!position || position.uci.length !== s.moves.length ||
        position.uci.some((u,i) => u !== s.moves[i])) position = playGame(s.moves);
    if (!position) return false;
    const outcome = gameStatus(position);
    if (s.result !== null && s.result?.over !== true) return false;
    if (s.result?.why === 'luovutus') return !s.practice && !outcome.over && s.result.winner === other(s.mine);
    return outcome.over ? s.result?.why === outcome.why && s.result.winner === outcome.winner : !s.result;
  }
  function drawPicture(s) {
    game = s;
    derived = position;
    result = s.result;
    thinking = s.thinking;
    selected = s.selected;
    inspect = s.inspect;
    why = s.why && {...s.why, t0:performance.now()};
    showPlay();
    drag = s.held && {from:s.held.from, moved:true,
      x:view.x+s.held.x*view.cell, y:view.y+s.held.y*view.cell};
    $('toMenu').classList.add('hidden');
  }
  const friends = installTurnFriends({
    capture, valid, draw:drawPicture,
    buttons:['again','endUndo','undo','endMenu','peek','toMenu','play','practice','resume','resumePractice','friends'],
    playing:() => !!game && !result,
    release:() => { drag = null; askDraw(); }
  });
  friends.outcome = () => {
    friends.flush();
    if (game.practice) return;
    terminal = true;
    friends.finish(watchedOutcome());
    terminal = false;
  };
  return friends;
}

function watchedOutcome() {
  if (!result.winner) return 'Tasapeli · ' + resultText(result, game.mine).sub;
  const winner = result.winner === 'w' ? 'Valkea' : 'Musta';
  return winner + ' voitti · ' + (result.why === 'matti' ? 'Shakkimatti' : 'Luovutus');
}
