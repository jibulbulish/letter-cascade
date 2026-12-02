// Boot and the one loop: input is read every frame, the board advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the rain of letters. ?shot=start|play|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for
// a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createBoard, EVENT_LEVEL, EVENT_OVER, EVENT_WORD } from './board.js';
import {
  ACTION_BACK,
  ACTION_CLEAR,
  ACTION_CONFIRM,
  ACTION_HINT,
  ACTION_PAUSE,
  ACTION_SUBMIT,
  createInput,
} from './input.js';
import {
  SPELL_BUTTON,
  SCREEN_OVER,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_TITLE,
  createRenderer,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
/** How long a hinted word stays outlined on the board, in seconds. */
const HINT_SECONDS = 3;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const board = createBoard(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, board);
  let painted = 0;
  function paint() {
    renderer.draw(board, scene.screen, scene.best, null, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, board);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let hintPath = null;
  let hintTimer = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each word.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    board.reset();
    hintPath = null;
    hintTimer = 0;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Spell words from touching tiles before the well fills up.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (board.state.score > best) {
      best = board.state.score;
      saveBest(best);
    }
    announce(`Game over. Score ${board.state.score}. Best ${best}.`);
  }

  function submitCurrentWord() {
    const events = board.submitWord();
    if (events & EVENT_WORD) {
      const found = board.state.found[0];
      if (found) announce(`Spelled ${found.word} for ${found.points} points. Score ${board.state.score}.`);
    }
    if (events & EVENT_LEVEL) announce(`Level ${board.state.level}. The rain falls faster.`);
  }

  function pointOnSpellButton(point) {
    return (
      point.x >= SPELL_BUTTON.x &&
      point.x <= SPELL_BUTTON.x + SPELL_BUTTON.width &&
      point.y >= SPELL_BUTTON.y &&
      point.y <= SPELL_BUTTON.y + SPELL_BUTTON.height
    );
  }

  function handleActions() {
    const actions = input.takeActions();
    for (const point of input.takePointerUps()) {
      if (screen === SCREEN_PLAY && pointOnSpellButton(point)) {
        submitCurrentWord();
      } else if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
        startGame();
      }
    }
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
      else if (screen === SCREEN_PLAY) board.selectTile(input.cursor.col, input.cursor.row);
    }
    if (actions & ACTION_SUBMIT) {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
      else if (screen === SCREEN_PLAY) submitCurrentWord();
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions & ACTION_HINT && screen === SCREEN_PLAY) {
      const path = board.findWord();
      if (path !== null) {
        hintPath = path;
        hintTimer = HINT_SECONDS;
        announce('Hint: a word is outlined on the board.');
      } else {
        announce('No word on the board right now — wait for the rain.');
      }
    }
    if (actions & ACTION_BACK && screen === SCREEN_PLAY) board.state.selection.pop();
    if (actions & ACTION_CLEAR && screen === SCREEN_PLAY) board.clearSelection();
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The title's backdrop rains gently: the board is alive behind the panel.
      board.step(STEP);
      if (board.state.over) board.reset();
      return;
    }
    const events = board.step(STEP);
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += dt;
    handleActions();
    if (hintTimer > 0) {
      hintTimer -= dt;
      if (hintTimer <= 0) hintPath = null;
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(board, screen, best, input.cursor, hintPath);
  }

  // Leaving the tab pauses a running game rather than letting the well fill unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Letter Cascade. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
