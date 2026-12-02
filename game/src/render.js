// Drawing only: the board's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the
// backdrop colour. Flat colours, rounded tiles and canvas text for the HUD and the
// panels. Text that holds a number is rebuilt only when the number changes, so a
// frame allocates nothing.
import { BOARD, FIELD, FONT, PALETTE, ROUND_SECONDS } from './config.js';
import { OVER_FULL, OVER_TIME } from './board.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** The Spell button's field rectangle, so the loop can tell a tap on it apart. */
export const SPELL_BUTTON = { x: 754, y: 212, width: 462, height: 54 };

const SIDE = { x: 730, y: 92, width: 510, height: 586 };
const TRAY = { x: 754, y: 132, width: 462, height: 60 };
const POP_SECONDS = 0.22;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function formatTime(seconds) {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/**
 * The field point under a pointer event, using the same fit-to-window transform
 * the renderer uses. The input layer imports this so its hit tests match the paint.
 */
export function canvasToField(canvas, clientX, clientY) {
  const ratio = window.devicePixelRatio || 1;
  const width = Math.round(window.innerWidth * ratio);
  const height = Math.round(window.innerHeight * ratio);
  const scale = Math.min(width / FIELD.width, height / FIELD.height);
  const offsetX = (width - FIELD.width * scale) / 2;
  const offsetY = (height - FIELD.height * scale) / 2;
  return {
    x: (clientX * ratio - offsetX) / scale,
    y: (clientY * ratio - offsetY) / scale,
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const bestLabel = cachedLabel('BEST ');
  const levelLabel = cachedLabel('LEVEL ');
  const comboLabel = cachedLabel('COMBO ×');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight ?? ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ?? ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function roundRect(x, y, width, height, radius) {
    context.beginPath();
    context.moveTo(x + radius, y);
    context.arcTo(x + width, y, x + width, y + height, radius);
    context.arcTo(x + width, y + height, x, y + height, radius);
    context.arcTo(x, y + height, x, y, radius);
    context.arcTo(x, y, x + width, y, radius);
    context.closePath();
  }

  function tileCentre(col, row) {
    return {
      x: BOARD.x + col * (BOARD.tile + BOARD.gap) + BOARD.tile / 2,
      y: BOARD.y + row * (BOARD.tile + BOARD.gap) + BOARD.tile / 2,
    };
  }

  function tileTopLeft(col, rowFloat) {
    return {
      x: BOARD.x + col * (BOARD.tile + BOARD.gap),
      y: BOARD.y + rowFloat * (BOARD.tile + BOARD.gap),
    };
  }

  function drawTileFace(x, y, size, letter, wild, selected, hinted) {
    context.fillStyle = 'rgba(0,0,0,0.25)';
    roundRect(x + 2, y + 4, size, size, 10);
    context.fill();
    context.fillStyle = wild ? PALETTE.wildTile : selected ? PALETTE.selected : PALETTE.tile;
    roundRect(x, y, size, size, 10);
    context.fill();
    if (hinted) {
      context.strokeStyle = PALETTE.hint;
      context.lineWidth = 4;
      roundRect(x + 2, y + 2, size - 4, size - 4, 8);
      context.stroke();
    }
    context.fillStyle = wild ? PALETTE.wildLetter : selected ? PALETTE.selectedLetter : PALETTE.tileLetter;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = `bold ${Math.round(size * 0.5)}px ${FONT}`;
    context.fillText(letter, x + size / 2, y + size / 2 + 1);
    context.textBaseline = 'alphabetic';
  }

  function drawBoard(state, popping, hintPath) {
    context.fillStyle = PALETTE.board;
    roundRect(BOARD.x - 16, BOARD.y - 16, BOARD.cols * (BOARD.tile + BOARD.gap) - BOARD.gap + 32, BOARD.rows * (BOARD.tile + BOARD.gap) - BOARD.gap + 32, 16);
    context.fill();
    context.strokeStyle = PALETTE.boardEdge;
    context.lineWidth = 2;
    roundRect(BOARD.x - 16, BOARD.y - 16, BOARD.cols * (BOARD.tile + BOARD.gap) - BOARD.gap + 32, BOARD.rows * (BOARD.tile + BOARD.gap) - BOARD.gap + 32, 16);
    context.stroke();

    // Empty wells: faint slots so the board reads as a grid even where it is empty.
    for (let row = 0; row < BOARD.rows; row += 1) {
      for (let col = 0; col < BOARD.cols; col += 1) {
        if (state.grid[row][col] !== null) continue;
        const at = tileTopLeft(col, row);
        context.fillStyle = 'rgba(255,255,255,0.04)';
        roundRect(at.x, at.y, BOARD.tile, BOARD.tile, 10);
        context.fill();
      }
    }

    const selected = new Set(state.selection.map(({ col, row }) => `${col},${row}`));
    const hinted = new Set((hintPath ?? []).map(({ col, row }) => `${col},${row}`));

    // The path of the word being spelled, drawn under the tiles.
    if (state.selection.length > 1) {
      context.strokeStyle = 'rgba(255,107,94,0.75)';
      context.lineWidth = 8;
      context.lineJoin = 'round';
      context.lineCap = 'round';
      context.beginPath();
      state.selection.forEach(({ col, row }, index) => {
        const centre = tileCentre(col, row);
        if (index === 0) context.moveTo(centre.x, centre.y);
        else context.lineTo(centre.x, centre.y);
      });
      context.stroke();
    }

    // Tiles fall from above the board, so clip them to the board's panel.
    context.save();
    context.beginPath();
    context.rect(BOARD.x - 16, BOARD.y - 16, BOARD.cols * (BOARD.tile + BOARD.gap) - BOARD.gap + 32, BOARD.rows * (BOARD.tile + BOARD.gap) - BOARD.gap + 32);
    context.clip();
    for (let row = 0; row < BOARD.rows; row += 1) {
      for (let col = 0; col < BOARD.cols; col += 1) {
        const tile = state.grid[row][col];
        if (tile === null) continue;
        const at = tileTopLeft(col, tile.y);
        drawTileFace(at.x, at.y, BOARD.tile, tile.letter, tile.wild, selected.has(`${col},${row}`), hinted.has(`${col},${row}`));
      }
    }
    // Cleared tiles pop where they were.
    for (const popped of popping) {
      const scale = Math.max(0.01, popped.timer / POP_SECONDS);
      const size = BOARD.tile * scale;
      const at = tileTopLeft(popped.col, popped.row);
      const offset = (BOARD.tile - size) / 2;
      context.globalAlpha = scale;
      drawTileFace(at.x + offset, at.y + offset, size, popped.letter, popped.wild, true, false);
      context.globalAlpha = 1;
    }
    context.restore();
  }

  function drawHud(state, best) {
    context.textBaseline = 'top';
    text('LETTER CASCADE', 56, 18, 17, PALETTE.muted, 'left', 'bold ');
    text(scoreLabel(state.score), 56, 38, 36, PALETTE.text, 'left', 'bold ');
    const timeLeft = formatTime(state.timeLeft);
    const urgent = state.timeLeft <= 15 && !state.over;
    text(timeLeft, FIELD.width / 2, 30, 44, urgent ? PALETTE.danger : PALETTE.text, 'center', 'bold ');
    text('TIME LEFT', FIELD.width / 2, 14, 14, PALETTE.muted, 'center', 'bold ');
    const barWidth = 220;
    context.fillStyle = PALETTE.boardEdge;
    roundRect(FIELD.width / 2 - barWidth / 2, 78, barWidth, 6, 3);
    context.fill();
    context.fillStyle = urgent ? PALETTE.danger : PALETTE.teal;
    roundRect(FIELD.width / 2 - barWidth / 2, 78, barWidth * Math.max(0, state.timeLeft / ROUND_SECONDS), 6, 3);
    context.fill();
    text(levelLabel(state.level), FIELD.width - 56, 38, 36, PALETTE.text, 'right', 'bold ');
    text(bestLabel(Math.max(best, state.score)), FIELD.width - 56, 18, 17, PALETTE.muted, 'right', 'bold ');
    if (state.combo >= 2) {
      text(comboLabel(state.combo), FIELD.width / 2 + 170, 38, 26, PALETTE.gold, 'left', 'bold ');
    }
  }

  function drawWordTray(board, state) {
    context.textBaseline = 'top';
    text('YOUR WORD', SIDE.x + 24, SIDE.y + 16, 15, PALETTE.muted, 'left', 'bold ');
    context.fillStyle = PALETTE.board;
    roundRect(TRAY.x, TRAY.y, TRAY.width, TRAY.height, 12);
    context.fill();
    const letters = board.selectedLetters();
    if (letters.length === 0) {
      text('Tap touching tiles to spell a word…', TRAY.x + TRAY.width / 2, TRAY.y + 22, 19, PALETTE.muted, 'center');
    } else {
      const size = 40;
      const pitch = size + 5;
      const total = letters.length * pitch - 5;
      let x = TRAY.x + (TRAY.width - total) / 2;
      const wild = letters.includes('★');
      letters.forEach((letter) => {
        drawTileFace(x, TRAY.y + 10, size, letter, letter === '★', true, false);
        x += pitch;
      });
      const points = board.selectedPoints();
      const note = points > 0
        ? `worth ${points} points — press Enter or tap SPELL IT`
        : wild ? '★ is wild — it can be any letter' : 'not a word yet — keep going or pick another path';
      text(note, TRAY.x + TRAY.width / 2, TRAY.y + TRAY.height + 10, 16, points > 0 ? PALETTE.good : PALETTE.muted, 'center');
    }

    const valid = board.selectedPoints() > 0;
    context.fillStyle = valid ? PALETTE.coral : PALETTE.boardEdge;
    roundRect(SPELL_BUTTON.x, SPELL_BUTTON.y, SPELL_BUTTON.width, SPELL_BUTTON.height, 12);
    context.fill();
    text(
      valid ? `SPELL IT!  ·  ${board.selectedPoints()} PTS` : 'SPELL IT!',
      SPELL_BUTTON.x + SPELL_BUTTON.width / 2,
      SPELL_BUTTON.y + 17,
      22,
      valid ? '#ffffff' : PALETTE.muted,
      'center',
      'bold ',
    );

    if (state.messageTimer > 0 && state.message) {
      text(state.message, SIDE.x + SIDE.width / 2, SPELL_BUTTON.y + SPELL_BUTTON.height + 14, 17, PALETTE.gold, 'center');
    }
  }

  function drawSidePanel(board, state) {
    context.fillStyle = PALETTE.panel;
    roundRect(SIDE.x, SIDE.y, SIDE.width, SIDE.height, 16);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(SIDE.x, SIDE.y, SIDE.width, SIDE.height, 16);
    context.stroke();

    drawWordTray(board, state);

    const listTop = 348;
    text('WORDS FOUND', SIDE.x + 24, listTop, 15, PALETTE.muted, 'left', 'bold ');
    text(`${state.validWords} words  ·  ${state.tilesCleared} tiles cleared`, SIDE.x + SIDE.width - 24, listTop, 15, PALETTE.muted, 'right');
    context.textBaseline = 'top';
    if (state.found.length === 0) {
      text('No words yet — your first word starts the combo.', SIDE.x + 24, listTop + 28, 16, PALETTE.muted, 'left');
    } else {
      state.found.forEach((entry, index) => {
        const y = listTop + 28 + index * 26;
        text(entry.word, SIDE.x + 24, y, 18, PALETTE.text, 'left', 'bold ');
        text(`+${entry.points}`, SIDE.x + SIDE.width - 24, y, 18, PALETTE.gold, 'right');
      });
    }
    if (state.bestWord) {
      text(`Best word: ${state.bestWord} (+${state.bestPoints})`, SIDE.x + 24, listTop + 28 + 6 * 26, 16, PALETTE.teal, 'left');
    }

    const howTop = 556;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(SIDE.x + 24, howTop - 14);
    context.lineTo(SIDE.x + SIDE.width - 24, howTop - 14);
    context.stroke();
    text('HOW TO PLAY', SIDE.x + 24, howTop, 15, PALETTE.muted, 'left', 'bold ');
    const rules = [
      'Tiles rain in — spell words before the well fills.',
      'Longer words and rare letters (J Q X Z) score more.',
      'Quick words in a row build a combo, up to ×5.',
    ];
    rules.forEach((rule, index) => {
      text(rule, SIDE.x + 24, howTop + 26 + index * 22, 15, PALETTE.text, 'left');
    });
    text('Arrows move · Space pick · Enter spell · Backspace undo · H hint · P pause', SIDE.x + SIDE.width / 2, SIDE.y + SIDE.height - 24, 14, PALETTE.muted, 'center');
  }

  function drawCursor(cursor, screen) {
    if (screen !== SCREEN_PLAY || !cursor) return;
    const at = tileTopLeft(cursor.col, cursor.row);
    context.strokeStyle = 'rgba(127,209,192,0.9)';
    context.lineWidth = 3;
    context.setLineDash([8, 6]);
    roundRect(at.x - 3, at.y - 3, BOARD.tile + 6, BOARD.tile + 6, 12);
    context.stroke();
    context.setLineDash([]);
  }

  function drawPanel(title, lines, prompt, accent, centerX, width) {
    const panelWidth = width ?? 680;
    const panelCentre = centerX ?? FIELD.width / 2;
    const lineHeight = 30;
    const height = 150 + lines.length * lineHeight + 74;
    const x = panelCentre - panelWidth / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(7,14,20,0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, panelWidth, height, 18);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(x, y, panelWidth, height, 18);
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, panelCentre, y + 72, 46, accent ?? PALETTE.text, 'center', 'bold ');
    lines.forEach((line, index) => {
      text(line.text, panelCentre, y + 128 + index * lineHeight, line.size ?? 20, line.color ?? PALETTE.muted, 'center', line.bold ? 'bold ' : '');
    });
    text(prompt, panelCentre, y + height - 34, 22, PALETTE.gold, 'center');
  }

  const TITLE_LINES = [
    { text: 'Letter tiles rain into the well. Spell words before it fills up!', size: 19, color: PALETTE.text },
    { text: 'Click or drag touching tiles — any direction — to spell a word.', size: 19, color: PALETTE.text },
    { text: 'Enter spells it. Longer words and rare letters score more.', size: 19 },
    { text: '★ is wild: it stands for any letter. Quick words build a combo up to ×5.', size: 19 },
    { text: '90 seconds a round. Clear words to keep the well from filling.', size: 19 },
    { text: 'Mouse: click / drag tiles  ·  Keyboard: arrows + Space, Enter to spell, H hint, P pause', size: 16, color: PALETTE.teal },
  ];

  /** The board's centre, so the title panel sits over the board and leaves the side panel showing. */
  const BOARD_CENTRE_X = BOARD.x + (BOARD.cols * (BOARD.tile + BOARD.gap) - BOARD.gap) / 2;

  function drawTitle(best) {
    const lines = best > 0
      ? [...TITLE_LINES, { text: `Best score so far: ${best}`, size: 19, color: PALETTE.gold, bold: true }]
      : TITLE_LINES;
    drawPanel('LETTER CASCADE', lines, 'Press Space or click to start', PALETTE.gold, BOARD_CENTRE_X, 640);
  }

  function drawOver(state, best) {
    const filled = state.overReason === OVER_FULL;
    const lines = [
      { text: `Score  ${state.score}     Best  ${Math.max(best, state.score)}`, size: 24, color: PALETTE.text, bold: true },
      { text: `Words spelled: ${state.validWords}   ·   Tiles cleared: ${state.tilesCleared}   ·   Level reached: ${state.level}`, size: 19 },
      { text: state.bestWord ? `Best word: ${state.bestWord}  (+${state.bestPoints})` : 'No words spelled this round — the letters were waiting.', size: 19 },
      { text: state.longestWord ? `Longest word: ${state.longestWord}` : '', size: 19 },
      { text: filled ? 'The well filled up — spell faster next time!' : 'Time ran out — the well was still yours to clear.', size: 19, color: PALETTE.teal },
    ];
    drawPanel(filled ? 'THE WELL FILLED UP!' : "TIME'S UP!", lines, 'Press Space or click to play again', filled ? PALETTE.coral : PALETTE.gold, BOARD_CENTRE_X, 640);
  }

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(board, screen, best, cursor, hintPath) {
    const state = board.state;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawBoard(state, board.popping, hintPath);
    drawHud(state, best);
    if (screen === SCREEN_TITLE) {
      drawSidePanel(board, state);
      drawTitle(best);
      return;
    }
    drawSidePanel(board, state);
    drawCursor(cursor, screen);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', [{ text: 'The rain waits for you.', size: 20 }], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      drawOver(state, best);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
