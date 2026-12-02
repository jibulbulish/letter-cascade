// The game's rules and state, with no drawing and no browser in it: the well of
// letter tiles, the rain that fills it, the word the player is spelling, scoring,
// combos, levels and the round timer. step() advances one fixed step and returns
// what happened as bit flags, so the caller can react without the board knowing
// about screens or sound. Nothing here allocates after createBoard returns.
import { BOARD, COMBO, LEVEL, LETTER_FREQUENCY, LETTER_VALUES, LONG_WORD, RAIN, ROUND_SECONDS, STEP, WILD, WORD } from './config.js';
import { pickWeighted } from './random.js';
import { canSpellWord, isWord, isWordPrefix } from './words.js';

export const EVENT_WORD = 1;
export const EVENT_INVALID = 2;
export const EVENT_LEVEL = 4;
export const EVENT_OVER = 8;
export const EVENT_RAIN = 16;

export const OVER_TIME = 'time';
export const OVER_FULL = 'full';

/** How fast a falling tile closes on its cell, in rows per second. */
const FALL_SPEED = 14;
/** How long a cleared tile pops before it is gone, in seconds. */
const POP_SECONDS = 0.22;
/** How long a message stays on screen, in seconds. */
const MESSAGE_SECONDS = 1.6;

const DIRECTIONS = [
  [-1, -1], [0, -1], [1, -1],
  [-1, 0], [1, 0],
  [-1, 1], [0, 1], [1, 1],
];

function makeTile(letter, wild, col, row) {
  return { letter, wild, col, row, y: row, id: 0 };
}

function keyOf(col, row) {
  return `${col},${row}`;
}

export function createBoard(random) {
  const grid = [];
  for (let row = 0; row < BOARD.rows; row += 1) grid.push(new Array(BOARD.cols).fill(null));
  const popping = [];
  let nextId = 1;
  const state = {
    grid,
    score: 0,
    combo: 0,
    comboTimer: 0,
    level: 1,
    wordsCleared: 0,
    timeLeft: ROUND_SECONDS,
    over: false,
    overReason: null,
    message: '',
    messageTimer: 0,
    selection: [],
    found: [],
    bestWord: '',
    bestPoints: 0,
    longestWord: '',
    tilesCleared: 0,
    attempts: 0,
    validWords: 0,
    rainTimer: RAIN.firstInterval,
  };

  function rainInterval() {
    return Math.max(RAIN.minInterval, RAIN.firstInterval - RAIN.perLevel * (state.level - 1));
  }

  function dealLetter() {
    if (random() < WILD.chance) return { letter: WILD.letter, wild: true };
    return { letter: pickWeighted(random, LETTER_FREQUENCY), wild: false };
  }

  function spawnTile(col, row, fromAbove) {
    const dealt = dealLetter();
    const tile = makeTile(dealt.letter, dealt.wild, col, row);
    tile.id = nextId;
    nextId += 1;
    tile.y = fromAbove ? -1.5 : row;
    grid[row][col] = tile;
    return tile;
  }

  function reset() {
    for (let row = 0; row < BOARD.rows; row += 1) {
      for (let col = 0; col < BOARD.cols; col += 1) grid[row][col] = null;
    }
    popping.length = 0;
    state.score = 0;
    state.combo = 0;
    state.comboTimer = 0;
    state.level = 1;
    state.wordsCleared = 0;
    state.timeLeft = ROUND_SECONDS;
    state.over = false;
    state.overReason = null;
    state.message = '';
    state.messageTimer = 0;
    state.selection = [];
    state.found = [];
    state.bestWord = '';
    state.bestPoints = 0;
    state.longestWord = '';
    state.tilesCleared = 0;
    state.attempts = 0;
    state.validWords = 0;
    state.rainTimer = RAIN.firstInterval;
    // The well starts a few rows deep, so there is something to spell at once.
    for (let row = BOARD.rows - RAIN.startRows; row < BOARD.rows; row += 1) {
      for (let col = 0; col < BOARD.cols; col += 1) spawnTile(col, row, false);
    }
  }

  /** The letters of the word currently selected, wild tiles shown as ★. */
  function selectedLetters() {
    return state.selection.map(({ col, row }) => grid[row][col].letter);
  }

  /** The points the selected word would score right now (0 when it is not a word). */
  function selectedPoints() {
    const letters = selectedLetters();
    if (!canSpellWord(letters)) return 0;
    return wordPoints(letters, nextCombo());
  }

  /** The points a word of `letters` scores at the given combo multiplier. */
  function wordPoints(letters, combo) {
    let points = 0;
    for (const letter of letters) points += LETTER_VALUES[letter] ?? 0;
    if (letters.length >= LONG_WORD.length) points += LONG_WORD.bonus;
    return points * Math.max(1, combo);
  }

  /** The combo the next word would play at: one more than now, while the window lasts. */
  function nextCombo() {
    return state.comboTimer > 0 ? Math.min(state.combo + 1, COMBO.max) : 1;
  }

  function setMessage(text) {
    state.message = text;
    state.messageTimer = MESSAGE_SECONDS;
  }

  function lowestEmptyRow(col) {
    for (let row = BOARD.rows - 1; row >= 0; row -= 1) {
      if (grid[row][col] === null) return row;
    }
    return -1;
  }

  function rainOneTile() {
    const open = [];
    for (let col = 0; col < BOARD.cols; col += 1) {
      if (lowestEmptyRow(col) >= 0) open.push(col);
    }
    if (open.length === 0) {
      state.over = true;
      state.overReason = OVER_FULL;
      return EVENT_OVER;
    }
    const col = open[Math.floor(random() * open.length)];
    spawnTile(col, lowestEmptyRow(col), true);
    return EVENT_RAIN;
  }

  /** Drop every tile onto the tile (or the floor) below it, after a word clears. */
  function settleColumns() {
    for (let col = 0; col < BOARD.cols; col += 1) {
      let target = BOARD.rows - 1;
      for (let row = BOARD.rows - 1; row >= 0; row -= 1) {
        const tile = grid[row][col];
        if (tile === null) continue;
        if (tile.row !== target) {
          grid[row][col] = null;
          tile.row = target;
          grid[target][col] = tile;
        }
        target -= 1;
      }
    }
  }

  function isAdjacent(col, row) {
    if (state.selection.length === 0) return true;
    const last = state.selection[state.selection.length - 1];
    return Math.abs(col - last.col) <= 1 && Math.abs(row - last.row) <= 1;
  }

  function isSelected(col, row) {
    for (const cell of state.selection) if (cell.col === col && cell.row === row) return true;
    return false;
  }

  /**
   * Tap a tile: start a word, extend it to a neighbouring tile, or tap the last tile
   * again to take it back. Returns true when the tap changed the selection.
   */
  function selectTile(col, row) {
    if (state.over || col < 0 || col >= BOARD.cols || row < 0 || row >= BOARD.rows) return false;
    if (grid[row][col] === null) return false;
    const last = state.selection[state.selection.length - 1];
    if (last && last.col === col && last.row === row) {
      state.selection.pop();
      return true;
    }
    if (isSelected(col, row)) return false;
    if (!isAdjacent(col, row)) return false;
    if (state.selection.length >= WORD.maxLength) return false;
    state.selection.push({ col, row });
    return true;
  }

  function clearSelection() {
    state.selection = [];
  }

  /** Spell the selected word. A real word pops its tiles and scores; anything else shakes. */
  function submitWord() {
    if (state.over || state.selection.length === 0) return 0;
    state.attempts += 1;
    const letters = selectedLetters();
    const spelled = letters.join('');
    if (letters.length < WORD.minLength) {
      setMessage(`"${spelled}" is too short — words need ${WORD.minLength} letters`);
      return EVENT_INVALID;
    }
    if (!canSpellWord(letters)) {
      setMessage(`"${spelled}" is not a word — try another path`);
      return EVENT_INVALID;
    }
    const comboNow = nextCombo();
    state.combo = comboNow;
    state.comboTimer = COMBO.windowSeconds;
    const points = wordPoints(letters, comboNow);
    state.score += points;
    state.validWords += 1;
    state.tilesCleared += letters.length;
    if (points > state.bestPoints) {
      state.bestPoints = points;
      state.bestWord = spelled;
    }
    if (letters.length > state.longestWord.length) state.longestWord = spelled;
    state.found.unshift({ word: spelled, points });
    if (state.found.length > 6) state.found.pop();
    for (const { col, row } of state.selection) {
      const tile = grid[row][col];
      popping.push({ letter: tile.letter, wild: tile.wild, col, row, timer: POP_SECONDS });
      grid[row][col] = null;
    }
    clearSelection();
    settleColumns();
    state.wordsCleared += 1;
    const level = Math.min(LEVEL.max, 1 + Math.floor(state.wordsCleared / LEVEL.wordsPerLevel));
    if (level > state.level) {
      state.level = level;
      state.score += LEVEL.bonus;
      setMessage(`Level ${level}! The rain falls faster — +${LEVEL.bonus} points`);
      return EVENT_WORD | EVENT_LEVEL;
    }
    return EVENT_WORD;
  }

  /**
   * Find the best word on the board right now: the highest-scoring path of touching
   * tiles, searched depth-first and pruned by word prefixes. Used by the Hint key
   * and by the screenshot autopilot.
   */
  function findWord() {
    let best = null;
    let bestPoints = 0;
    const visited = new Set();
    const path = [];
    function wordValue(letters) {
      let points = 0;
      for (const letter of letters) points += LETTER_VALUES[letter] ?? 0;
      if (letters.length >= LONG_WORD.length) points += LONG_WORD.bonus;
      return points;
    }
    function search(col, row) {
      const tile = grid[row][col];
      if (tile === null || visited.has(keyOf(col, row))) return;
      path.push({ col, row });
      visited.add(keyOf(col, row));
      const letters = path.map(({ col: c, row: r }) => grid[r][c].letter);
      const spelled = letters.join('');
      if (letters.length >= WORD.minLength && isWord(spelled)) {
        const points = wordValue(letters);
        if (points > bestPoints) {
          bestPoints = points;
          best = path.slice();
        }
      }
      if (path.length < 7 && (letters.length < WORD.minLength || isWordPrefix(letters))) {
        for (const [dc, dr] of DIRECTIONS) {
          const nextCol = col + dc;
          const nextRow = row + dr;
          if (nextCol >= 0 && nextCol < BOARD.cols && nextRow >= 0 && nextRow < BOARD.rows) {
            search(nextCol, nextRow);
          }
        }
      }
      path.pop();
      visited.delete(keyOf(col, row));
    }
    for (let row = 0; row < BOARD.rows; row += 1) {
      for (let col = 0; col < BOARD.cols; col += 1) search(col, row);
    }
    return best;
  }

  /** One fixed step: the timer, the combo window, the rain, falling tiles, pops. */
  function step(dt) {
    if (state.over) return 0;
    let events = 0;
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      state.over = true;
      state.overReason = OVER_TIME;
      clearSelection();
      return EVENT_OVER;
    }
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 0;
    }
    if (state.messageTimer > 0) state.messageTimer -= dt;
    state.rainTimer -= dt;
    if (state.rainTimer <= 0) {
      events |= rainOneTile();
      state.rainTimer += rainInterval();
      if (state.over) return events | EVENT_OVER;
    }
    for (let row = 0; row < BOARD.rows; row += 1) {
      for (let col = 0; col < BOARD.cols; col += 1) {
        const tile = grid[row][col];
        if (tile === null) continue;
        const gap = tile.row - tile.y;
        if (gap > 0) tile.y = Math.min(tile.row, tile.y + FALL_SPEED * dt);
      }
    }
    for (let index = popping.length - 1; index >= 0; index -= 1) {
      popping[index].timer -= dt;
      if (popping[index].timer <= 0) popping.splice(index, 1);
    }
    return events;
  }

  reset();
  return {
    state,
    popping,
    reset,
    step,
    selectTile,
    clearSelection,
    submitWord,
    findWord,
    selectedLetters,
    selectedPoints,
    rainInterval,
  };
}
