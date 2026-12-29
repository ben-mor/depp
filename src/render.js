// Draws one game on a canvas (manifest: render). Drawing only, no logic.

import { fieldAt, charAt } from './map.js';
import { fieldColor, edgeColor, DARK_COLOR, EDGE_COLOR, ERROR_COLOR, ORDER_COLOR, NEXT_COLORS, NEXT_ALPHA, STOP_POINT_COLOR, STOP_POINT_ALPHA } from './colors.js';
import { isCrashEntry } from './crash.js';
import { isRestart } from './entries.js';
import { historyNumbers } from './planRepair.js';
import { targetAt, FINISH } from './targets.js';

const CHECKPOINT_COLORS = {
  1: '#0066ff', 2: '#0064c8', 3: '#00ff66', 4: '#00c800', 5: '#ffff00',
  6: '#c8c800', 7: '#ff0000', 8: '#c80000', 9: '#ff00ff',
};
const START_COLORS = ['#646464', '#c8c8c8'];
const FINISH_COLORS = ['#000000', '#ffffff'];

const DULL_SHARE = 0.1;

const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const mix = (base, color, share) => toHex(toRgb(base).map((v, i) => v + (toRgb(color)[i] - v) * share));

// The two checkerboard colours of a checkpoint ('1'–'9') or the finish ('F').
export function targetColors(id) {
  if (id === FINISH) return FINISH_COLORS;
  return [CHECKPOINT_COLORS[id], Number(id) % 2 === 1 ? '#000000' : '#ffffff'];
}

const FLOOR_COLOR = fieldColor('O');

// Hidden targets: floor colour with 10 % of the target's colours.
export function dullColors(id) {
  return targetColors(id).map((color) => mix(FLOOR_COLOR, color, DULL_SHARE));
}

const shownColors = (id, hidden) => (hidden.has(id) ? dullColors(id) : targetColors(id));

// Fill colours of one cell: Karopapier's colour of its letter (manifest: map).
// simple: "Vereinfachte Kartendarstellung", every wall is drawn like X.
export function cellColors(map, x, y, hidden = new Set(), simple = false) {
  const target = targetAt(map, x, y);
  if (target) return shownColors(target, hidden);
  const field = fieldAt(map, x, y);
  if (field === 'start') return START_COLORS;
  if (simple && field === 'wall') return [fieldColor('X'), fieldColor('X')];
  const plain = field === 'dark' ? DARK_COLOR : fieldColor(charAt(map, x, y));
  return [plain, plain];
}

// Colour of the 1 px edge on the right and bottom of a cell, as in the server image.
export function cellEdge(map, x, y, simple = false) {
  if (simple && fieldAt(map, x, y) === 'wall') return edgeColor('X');
  return ['wall', 'floor'].includes(fieldAt(map, x, y)) ? edgeColor(charAt(map, x, y)) : EDGE_COLOR;
}

function drawCell(ctx, x, y, size, [a, b]) {
  const half = size / 2;
  ctx.fillStyle = a;
  ctx.fillRect(x * size, y * size, size, size);
  if (a === b) return;
  ctx.fillStyle = b;
  ctx.fillRect(x * size + half, y * size, half, half);
  ctx.fillRect(x * size, y * size + half, half, half);
}

function drawMap(ctx, map, size, hidden, simple) {
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) drawCell(ctx, x, y, size, cellColors(map, x, y, hidden, simple));
  }
}

// Border of one row / column per target on each side; target i lies at
// distance i + 1 from the map. A cell is filled where the target has a cell in
// that column (top, bottom) or row (left, right). Labels sit in the corners.
function drawBorder(ctx, map, size, targets, hidden) {
  const right = map.width;
  const bottom = map.height;
  ctx.font = `bold ${size}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  targets.forEach((target, i) => {
    const cell = shownColors(target.id, hidden);
    const [near, far] = [-1 - i, i];
    for (const x of target.columns) {
      drawCell(ctx, x, near, size, cell);
      drawCell(ctx, x, bottom + far, size, cell);
    }
    for (const y of target.rows) {
      drawCell(ctx, near, y, size, cell);
      drawCell(ctx, right + far, y, size, cell);
    }
    ctx.fillStyle = EDGE_COLOR;
    for (const [x, y] of [[near, near], [right + far, near], [near, bottom + far], [right + far, bottom + far]]) {
      ctx.fillText(target.id === FINISH ? 'Z' : target.id, x * size + size / 2, y * size + size / 2 + 1);
    }
  });
  ctx.textAlign = 'start';
  ctx.textBaseline = 'alphabetic';
}

// The grid: every cell gets a 1 px edge right and bottom in its own edge colour.
function drawGrid(ctx, map, size, simple) {
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      ctx.fillStyle = cellEdge(map, x, y, simple);
      ctx.fillRect((x + 1) * size - 1, y * size, 1, size);
      ctx.fillRect(x * size, (y + 1) * size - 1, size, 1);
    }
  }
}

const centre = (entry, size) => [entry.x * size + size / 2, entry.y * size + size / 2];
const onMap = (map, entry) => entry.x >= 0 && entry.y >= 0 && entry.x < map.width && entry.y < map.height;

// Segments between consecutive entries, without the jump into a crash entry.
function segments(map, entries) {
  const result = [];
  for (let i = 1; i < entries.length; i++) {
    const [from, to] = [entries[i - 1], entries[i]];
    const jumps = isCrashEntry(to) || isRestart(to);
    if (!jumps && onMap(map, from) && onMap(map, to)) result.push([from, to]);
  }
  return result;
}

// dashed: true (plan), 'dotted' (moves put back by plan-repair) or false.
function drawSegments(ctx, list, size, color, dashed) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1, size / 6);
  ctx.setLineDash(dashed === 'dotted' ? [size / 8, size / 4] : dashed ? [size / 2, size / 3] : []);
  for (const [from, to] of list) {
    ctx.beginPath();
    ctx.moveTo(...centre(from, size));
    ctx.lineTo(...centre(to, size));
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(...centre(to, size), Math.max(1, size / 6), 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.setLineDash([]);
}

// Small numbers next to the nodes: the move number as in the app (start = 1,
// crash entries none; historyNumbers) or the plan step. Their font size (CSS pixels) is a setting, 3 by default (about a
// third of a tile, so only readable when zoomed in).
// Moves are labelled above right of the node, plan steps below right, so both
// stay readable where the plan starts at the current position.
function labelsOf(list, color, below = false) {
  return list
    .flatMap(([from, to]) => [from, to])
    .filter((entry) => entry.number != null)
    .map((entry) => ({ entry, text: String(entry.number), color, below }));
}

function drawLabels(ctx, map, labels, size, fontSize) {
  ctx.font = `${fontSize}px sans-serif`;
  ctx.textAlign = 'left';
  ctx.lineWidth = fontSize * 0.2;
  ctx.strokeStyle = '#ffffff';
  const done = new Set();
  for (const { entry, text, color, below } of labels) {
    const key = `${entry.x},${entry.y},${text},${below}`;
    if (done.has(key) || !onMap(map, entry)) continue;
    done.add(key);
    const [cx, cy] = centre(entry, size);
    const [x, y] = [cx + size * 0.15, below ? cy + size * 0.1 : cy - size * 0.1];
    ctx.textBaseline = below ? 'top' : 'bottom';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }
  ctx.textAlign = 'start';
  ctx.textBaseline = 'alphabetic';
}

function drawPlayer(ctx, map, player, size, showFull, labels) {
  const moves = player.moves || [];
  const numbers = historyNumbers(moves);
  const numbered = moves.map((entry, index) => ({ ...entry, number: numbers[index] }));
  const all = segments(map, numbered);
  const shown = showFull ? all : all.slice(-1);
  drawSegments(ctx, shown, size, `#${player.color}`, false);
  labels.push(...labelsOf(shown, `#${player.color}`));
}

// Plan entries may carry `number` (the stored plan step, null for moves put
// back by plan-repair) and `putBack`; without them the number is the index + 1.
// result.step is a stored plan step.
function drawPlan(ctx, map, plan, result, size, color, labels) {
  if (!plan || plan.length < 2) return;
  const badStep = result && result.valid === false ? result.step : null;
  const steps = plan.map((entry, index) => ({ ...entry, step: index + 1, number: entry.number === undefined ? index + 1 : entry.number }));
  // result.index: the entry (1-based) of the checked plan; result.step is the app's move number.
  const badIndex = badStep === null ? -1 : result.index != null ? result.index - 1 : steps.findIndex((entry) => entry.number === badStep);
  // Everything but the wrong move in the plan's colour, also after it: the
  // planner goes on there (Ben); the wrong move in red.
  const good = segments(map, steps).filter(([, to]) => badIndex < 0 || to.step !== badIndex + 1);
  drawSegments(ctx, good.filter(([, to]) => !to.putBack), size, color, true);
  drawSegments(ctx, good.filter(([, to]) => to.putBack), size, color, 'dotted');
  labels.push(...labelsOf(good, color, true).filter(({ entry }) => badIndex < 0 || entry.step !== badIndex + 1));
  if (badIndex < 0) return;
  const bad = steps[badIndex];
  const before = steps[badIndex - 1];
  if (before && onMap(map, before) && onMap(map, bad)) drawSegments(ctx, [[before, bad]], size, ERROR_COLOR, true);
  if (onMap(map, bad)) {
    ctx.fillStyle = ERROR_COLOR;
    ctx.font = `bold ${Math.max(10, size * 1.5)}px sans-serif`;
    if (bad.number != null) ctx.fillText(String(bad.number), ...centre(bad, size));
  }
}

// Ring around a field: red for the correct reentry point after a wrong crash
// restart, orange for the autopilot's last move.
function drawRing(ctx, map, point, size, ringColor) {
  if (!point || !onMap(map, point)) return;
  const radius = Math.max(12, size * 2.5);
  const width = Math.max(3, size / 2);
  for (const [color, lineWidth] of [['#ffffff', width + 4], [ringColor, width]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.arc(...centre(point, size), radius, 0, 2 * Math.PI);
    ctx.stroke();
  }
}

// The planner's next fields: a square with a black edge, in the colour of its
// kind, 20 % transparent; hidden ones are not drawn.
function drawNextFields(ctx, map, fields, size) {
  const side = Math.max(4, size * 0.7);
  ctx.save();
  ctx.globalAlpha = NEXT_ALPHA;
  for (const field of fields) {
    const color = NEXT_COLORS[field.kind];
    if (!color || !onMap(map, field)) continue;
    const [cx, cy] = centre(field, size);
    ctx.fillStyle = color;
    ctx.fillRect(cx - side / 2, cy - side / 2, side, side);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - side / 2, cy - side / 2, side, side);
  }
  ctx.restore();
}

// Where braking from the plan's end on would stop: a diamond over the field.
function drawStopPoint(ctx, map, point, size) {
  if (!point || !onMap(map, point)) return;
  const [cx, cy] = centre(point, size);
  const r = Math.max(4, size * 0.75);
  ctx.save();
  ctx.globalAlpha = STOP_POINT_ALPHA;
  ctx.fillStyle = STOP_POINT_COLOR;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPositions(ctx, map, players, size) {
  for (const player of players) {
    const moves = player.moves || [];
    const last = moves[moves.length - 1];
    if (!last || !onMap(map, last)) continue;
    ctx.fillStyle = `#${player.color}`;
    ctx.beginPath();
    ctx.arc(...centre(last, size), Math.max(2, size / 2.5), 0, 2 * Math.PI);
    ctx.fill();
  }
}

// layers: players in drawing order (bottom first), each { player, showFull }.
// cellSize is in CSS pixels. pixelRatio (window.devicePixelRatio) makes the
// canvas as fine as the screen, so it stays sharp at any browser zoom.
// targets: from targetStatus(), drawn in the border; hidden ones are dull.
// simpleMap: all walls green (setting "Vereinfachte Kartendarstellung").
// orderTarget: the field of the autopilot's last move (orange ring), or null.
// numberSize: font size of the move numbers in CSS pixels.
// nextFields: the planner's next fields ([{ x, y, kind }]); stopPoint: where
// braking from the plan's end on would stop ({ x, y } or null).
// Returns the geometry, so a click can be turned into a field (fieldAtPoint).
export function drawGame(canvas, options) {
  const { map, layers, plan, planResult, myColor, cellSize, pixelRatio = 1, targets = [], simpleMap = false, orderTarget = null, numberSize = 3, nextFields = [], stopPoint = null } = options;
  const margin = targets.length;
  const hidden = new Set(targets.filter((t) => t.hidden).map((t) => t.id));
  const width = (map.width + 2 * margin) * cellSize;
  const height = (map.height + 2 * margin) * cellSize;
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const ctx = canvas.getContext('2d');
  ctx.scale(pixelRatio, pixelRatio);
  ctx.translate(margin * cellSize, margin * cellSize);
  drawBorder(ctx, map, cellSize, targets, hidden);
  drawMap(ctx, map, cellSize, hidden, simpleMap);
  if (cellSize >= 3) drawGrid(ctx, map, cellSize, simpleMap);
  const labels = [];
  for (const { player, showFull } of layers) drawPlayer(ctx, map, player, cellSize, showFull, labels);
  drawPlan(ctx, map, plan, planResult, cellSize, `#${myColor}`, labels);
  drawPositions(ctx, map, layers.map((layer) => layer.player), cellSize);
  drawNextFields(ctx, map, nextFields, cellSize);
  drawStopPoint(ctx, map, stopPoint, cellSize);
  drawLabels(ctx, map, labels, cellSize, numberSize);
  drawRing(ctx, map, planResult && planResult.kind === 'crash' ? planResult.resetPoint : null, cellSize, ERROR_COLOR);
  drawRing(ctx, map, orderTarget, cellSize, ORDER_COLOR);
  return { margin, cellSize };
}

// The map field under a point of the canvas (CSS pixels from its top left).
export function fieldAtPoint({ margin, cellSize }, px, py) {
  return { x: Math.floor(px / cellSize) - margin, y: Math.floor(py / cellSize) - margin };
}
