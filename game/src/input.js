// Keyboard and pointer input. Clicking or dragging across touching tiles spells a
// word; the keyboard moves a cursor over the board (arrows), picks its tile (Space),
// spells the word (Enter), takes back the last letter (Backspace) or clears the word
// (Escape). One-shot presses are queued as bit flags and taken once by the loop, so
// a press between two frames is never lost and never counted twice.
import { BOARD } from './config.js';
import { canvasToField } from './render.js';

export const ACTION_CONFIRM = 1;
export const ACTION_SUBMIT = 2;
export const ACTION_PAUSE = 4;
export const ACTION_HINT = 8;
export const ACTION_BACK = 16;
export const ACTION_CLEAR = 32;

const CONFIRM_KEYS = new Set(['Space']);
const SUBMIT_KEYS = new Set(['Enter']);
const PAUSE_KEYS = new Set(['KeyP']);
const HINT_KEYS = new Set(['KeyH']);
const BACK_KEYS = new Set(['Backspace']);
const CLEAR_KEYS = new Set(['Escape']);
const CURSOR_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

/** The board cell under a canvas point, or null when the point is on no tile. */
export function cellAtPoint(fieldX, fieldY) {
  const col = Math.floor((fieldX - BOARD.x) / (BOARD.tile + BOARD.gap));
  const row = Math.floor((fieldY - BOARD.y) / (BOARD.tile + BOARD.gap));
  if (col < 0 || col >= BOARD.cols || row < 0 || row >= BOARD.rows) return null;
  const insideX = fieldX - BOARD.x - col * (BOARD.tile + BOARD.gap);
  const insideY = fieldY - BOARD.y - row * (BOARD.tile + BOARD.gap);
  if (insideX > BOARD.tile || insideY > BOARD.tile) return null;
  return { col, row };
}

export function createInput(canvas, board) {
  let actions = 0;
  let dragging = false;
  let lastDragCell = null;
  const cursor = { col: 3, row: 5 };
  const pointerUps = [];

  function moveCursor(dx, dy) {
    cursor.col = Math.min(BOARD.cols - 1, Math.max(0, cursor.col + dx));
    cursor.row = Math.min(BOARD.rows - 1, Math.max(0, cursor.row + dy));
  }

  window.addEventListener('keydown', (event) => {
    if (CURSOR_KEYS.has(event.code)) {
      if (event.code === 'ArrowLeft') moveCursor(-1, 0);
      else if (event.code === 'ArrowRight') moveCursor(1, 0);
      else if (event.code === 'ArrowUp') moveCursor(0, -1);
      else moveCursor(0, 1);
    } else if (CONFIRM_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (SUBMIT_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SUBMIT;
    } else if (PAUSE_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (HINT_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_HINT;
    } else if (BACK_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_BACK;
    } else if (CLEAR_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CLEAR;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('blur', () => {
    dragging = false;
    lastDragCell = null;
  });

  function fieldPoint(event) {
    return canvasToField(canvas, event.clientX, event.clientY);
  }

  canvas.addEventListener('pointerdown', (event) => {
    const point = fieldPoint(event);
    const cell = cellAtPoint(point.x, point.y);
    if (cell === null) {
      board.clearSelection();
      return;
    }
    // A tap on a tile next to the word's tail extends it; a tap anywhere else
    // starts a fresh word (the board's selectTile takes back the tail on a re-tap).
    const selection = board.state.selection;
    const last = selection[selection.length - 1];
    const already = selection.some((picked) => picked.col === cell.col && picked.row === cell.row);
    if (last && !already && (Math.abs(cell.col - last.col) > 1 || Math.abs(cell.row - last.row) > 1)) {
      board.clearSelection();
    }
    board.selectTile(cell.col, cell.row);
    dragging = true;
    lastDragCell = cell;
    canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const point = fieldPoint(event);
    const cell = cellAtPoint(point.x, point.y);
    if (cell === null) return;
    if (lastDragCell !== null && lastDragCell.col === cell.col && lastDragCell.row === cell.row) return;
    lastDragCell = cell;
    board.selectTile(cell.col, cell.row);
  });

  canvas.addEventListener('pointerup', (event) => {
    dragging = false;
    lastDragCell = null;
    pointerUps.push(fieldPoint(event));
  });

  return {
    cursor,
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Canvas points where the pointer was lifted since the last call (for buttons). */
    takePointerUps() {
      const taken = pointerUps.slice();
      pointerUps.length = 0;
      return taken;
    },
  };
}
