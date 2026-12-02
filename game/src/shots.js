// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh board for a fixed stretch, steered by a simple autopilot (find
// the best word on the board, spell it, repeat), so the frame is what a short game
// really looks like and the same seed always gives the same frame.
import { ROUND_SECONDS, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 32;
const END_LIMIT_SECONDS = 120;
/** How often, in game seconds, the autopilot spells a word. */
const AUTOPILOT_EVERY = 0.5;

/** Spell the best word on the board right now, if there is one. */
function playOneWord(board) {
  const path = board.findWord();
  if (path === null) return false;
  for (const cell of path) board.selectTile(cell.col, cell.row);
  board.submitWord();
  return true;
}

/** Advance the board `seconds` of game time, spelling a word every AUTOPILOT_EVERY seconds. */
function autopilotFor(board, seconds) {
  let sinceWord = AUTOPILOT_EVERY;
  const steps = Math.round(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    if (board.state.over) break;
    board.step(STEP);
    if (board.state.over) break;
    sinceWord += STEP;
    if (sinceWord >= AUTOPILOT_EVERY) {
      sinceWord = 0;
      playOneWord(board);
    }
  }
}

/**
 * Set `board` to the named scene (start, play or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, board) {
  board.reset();
  if (name !== 'play' && name !== 'end') {
    // A few seconds of rain behind the title panel, so the title is not a still life.
    // The timer is wound back to full: the round has not started yet.
    for (let index = 0; index < Math.round(START_SECONDS / STEP); index += 1) board.step(STEP);
    board.state.timeLeft = ROUND_SECONDS;
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    autopilotFor(board, PLAY_SECONDS);
    // Leave a word half-spelled on the board: the play shot shows a word being
    // formed. If the cleared board holds no word right now, let a little more
    // rain in and look again, rather than showing an empty word tray.
    let path = board.findWord();
    let waited = 0;
    while (path === null && waited < 10 && !board.state.over) {
      for (let index = 0; index < Math.round(1 / STEP); index += 1) board.step(STEP);
      waited += 1;
      path = board.findWord();
    }
    if (board.state.over) return { screen: SCREEN_OVER, best: board.state.score };
    if (path !== null) {
      for (const cell of path) board.selectTile(cell.col, cell.row);
    }
    return { screen: SCREEN_PLAY, best: board.state.score };
  }
  autopilotFor(board, END_LIMIT_SECONDS);
  return { screen: SCREEN_OVER, best: board.state.score };
}
