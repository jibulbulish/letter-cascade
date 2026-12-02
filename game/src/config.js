// Every tuning number, colour and letter value in one place. The board is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below
// depends on the screen size.
//
// LETTER CASCADE: letter tiles rain into an 8x7 well. Spell a word from tiles that
// touch (any of the 8 neighbours) before the well fills up. Clearing a word drops the
// tiles above it down — the cascade — and the next word is worth more if it comes fast.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One round lasts this long; the board filling up ends it sooner. */
export const ROUND_SECONDS = 90;

/** The well: columns across, rows down. A tile lands on the lowest empty cell. */
export const BOARD = { cols: 8, rows: 7, tile: 74, gap: 6, x: 56, y: 108 };

/** The fewest letters a word may have, and the longest the board can spell. */
export const WORD = { minLength: 3, maxLength: 12 };

/** How often a fresh tile rains in, and how much faster each level makes it. */
export const RAIN = { firstInterval: 2.4, perLevel: 0.22, minInterval: 0.85, startRows: 3 };

/** How many words clear before the level rises (and the rain falls faster). */
export const LEVEL = { wordsPerLevel: 4, max: 10, bonus: 50 };

/** The combo window: a word inside this many seconds of the last one raises the combo. */
export const COMBO = { windowSeconds: 8, max: 5 };

/** Bonus points for a long word, on top of its letter values. */
export const LONG_WORD = { length: 5, bonus: 25 };

/** A star tile is wild: it stands for any letter, and is worth no letter points. */
export const WILD = { letter: '★', chance: 0.03 };

/** Scrabble-style letter values: rare letters are worth more. */
export const LETTER_VALUES = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 5, L: 1, M: 3,
  N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1, U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10,
};

/** How often each letter rains in, roughly by how often English uses it. */
export const LETTER_FREQUENCY = {
  E: 12, A: 9, I: 9, O: 8, N: 6, R: 6, T: 6, L: 4, S: 4, U: 4, D: 4, G: 3,
  B: 2, C: 2, M: 2, P: 2, F: 2, H: 2, V: 2, W: 2, Y: 2, K: 1, J: 1, X: 1, Q: 1, Z: 1,
};

export const PALETTE = {
  backdrop: '#0e1b26',
  board: '#13293b',
  boardEdge: '#1d3d55',
  tile: '#f4ead8',
  tileEdge: '#d9c9a8',
  tileLetter: '#22303c',
  wildTile: '#ffd166',
  wildLetter: '#5b3a00',
  selected: '#ff6b5e',
  selectedLetter: '#ffffff',
  hint: '#7fd1c0',
  text: '#f2ede3',
  muted: '#8fa8b8',
  gold: '#ffd166',
  coral: '#ff6b5e',
  teal: '#7fd1c0',
  panel: '#16303f',
  panelEdge: '#2a4d63',
  danger: '#ff5252',
  good: '#8be28b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'letter-cascade.best';
