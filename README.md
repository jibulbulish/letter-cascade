[![make.fun](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/jibulbulish/letter-cascade/rank.svg)](https://make.fun)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/jibulbulish/letter-cascade/reward.svg)](https://make.fun)

# Letter Cascade

A small, complete, original word game for the browser. Letter tiles rain into a
well; spell words from touching tiles before the well fills up.

## The twist

Most word games give you a still board and all the time in the world. Letter
Cascade does the opposite: **the board is weather**. Tiles rain in every couple
of seconds, the well slowly fills, and every word you spell is a race against
the next drop. Clearing a word drops the tiles above it down — the cascade —
and spelling quickly builds a combo multiplier, so the best play is to keep
finding the next word while the last one is still popping. A gold ★ tile is
wild: it stands for any letter, which turns a dead board into a word again.

## Rules

- The well is 8 columns by 7 rows. A round lasts 90 seconds, or until the well
  fills up — whichever comes first.
- Pick tiles that touch, in any of the 8 directions, to spell a word of 3 or
  more letters from the game's word list (about 2,089 common English words).
- Spelling a word pops its tiles, scores points, and drops the tiles above
  down. Longer words and rarer letters (J, Q, X, Z) score more; a word of 5+
  letters earns a +25 bonus.
- Spell another word within 8 seconds and the combo rises (up to ×5).
- Every 4 words the level rises: the rain falls faster and you earn +50.
- ★ tiles are wild and worth no letter points — they stand for any letter.

## Controls

- **Mouse:** click a tile, then click (or drag across) touching tiles to build
  the word. Click the last tile again to take it back. Click **SPELL IT!** (or
  press Enter) to spell the word.
- **Keyboard:** arrow keys move the cursor, **Space** picks the cursor's tile,
  **Enter** spells the word, **Backspace** takes back the last letter,
  **Escape** clears the word, **H** hints a word on the board, **P** pauses.
- **Space** or click starts the game and restarts after game over.

## Scoring

Each letter is worth its Scrabble-style value (E, A, I, O… 1 point; J, X 8;
Q, Z 10). A word's points are its letters' values, plus the long-word bonus,
times the combo multiplier. The best score is kept in the browser.

## How to run

No build step, no network, no install. Serve `game/` with any static server
(`node serve.ts`, then open http://localhost:8080) and play in desktop Chrome.

Deterministic screenshot scenes: `?shot=start|play|end&seed=1` stages the
title screen, a mid-game board with a word being formed, and the game-over
screen, played forward by an autopilot that follows the real rules.

## Files

- `game/index.html` — the page, one canvas and the module entry point.
- `game/src/config.js` — tuning, palette, letter values and rain frequencies.
- `game/src/random.js` — the seeded random generator behind the rain.
- `game/src/words.js` — the word list and the word/prefix checks.
- `game/src/board.js` — the rules: the well, the rain, spelling, scoring.
- `game/src/input.js` — keyboard and pointer input.
- `game/src/render.js` — all canvas drawing: board, tiles, HUD, panels.
- `game/src/shots.js` — the autopilot that stages the screenshot scenes.
- `game/src/main.js` — boot, the fixed-step loop and the four screens.

## License

MIT — see `LICENSE`.
