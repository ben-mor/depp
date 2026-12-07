// Draws one game on a canvas (manifest: render). Drawing only, no logic.

import { fieldAt, checkpointOf } from './map.js';
import { isCrashEntry } from './crash.js';

const CHECKPOINT_COLORS = {
  1: '#0066ff', 2: '#0064c8', 3: '#00ff66', 4: '#00c800', 5: '#ffff00',
  6: '#c8c800', 7: '#ff0000', 8: '#c80000', 9: '#ff00ff',
};
const START_COLORS = ['#646464', '#c8c8c8'];
const FINISH_COLORS = ['#000000', '#ffffff'];
const ERROR_COLOR = '#ff0000';

function checkpointColors(number) {
  return [CHECKPOINT_COLORS[number], Number(number) % 2 === 1 ? '#000000' : '#ffffff'];
}

function cellColors(map, x, y, colors) {
  const field = fieldAt(map, x, y);
  if (field === 'checkpoint') return checkpointColors(checkpointOf(map, x, y));
  if (field === 'start') return START_COLORS;
  if (field === 'finish') return FINISH_COLORS;
  const plain = { wall: colors.wall, floor: colors.floor, dark: colors.dark }[field];
  return [plain, plain];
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

function drawMap(ctx, map, size, colors) {
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) drawCell(ctx, x, y, size, cellColors(map, x, y, colors));
  }
}

function drawGrid(ctx, map, size, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= map.width; x++) {
    ctx.moveTo(x * size + 0.5, 0);
    ctx.lineTo(x * size + 0.5, map.height * size);
  }
  for (let y = 0; y <= map.height; y++) {
    ctx.moveTo(0, y * size + 0.5);
    ctx.lineTo(map.width * size, y * size + 0.5);
  }
  ctx.stroke();
}

const centre = (entry, size) => [entry.x * size + size / 2, entry.y * size + size / 2];
const onMap = (map, entry) => entry.x >= 0 && entry.y >= 0 && entry.x < map.width && entry.y < map.height;

// Segments between consecutive entries, without the jump into a crash entry.
function segments(map, entries) {
  const result = [];
  for (let i = 1; i < entries.length; i++) {
    const [from, to] = [entries[i - 1], entries[i]];
    const jumps = isCrashEntry(to) || (to.xv === 0 && to.yv === 0);
    if (!jumps && onMap(map, from) && onMap(map, to)) result.push([from, to]);
  }
  return result;
}

function drawSegments(ctx, list, size, color, dashed) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1, size / 6);
  ctx.setLineDash(dashed ? [size / 2, size / 3] : []);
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

function drawPlayer(ctx, map, player, size, showFull) {
  const all = segments(map, player.moves || []);
  const shown = showFull ? all : all.slice(-1);
  drawSegments(ctx, shown, size, `#${player.color}`, false);
}

function drawPlan(ctx, map, plan, result, size, color) {
  if (!plan || plan.length < 2) return;
  const badStep = result && result.valid === false ? result.step : null;
  const steps = plan.map((entry, index) => ({ ...entry, step: index + 1 }));
  const good = segments(map, steps).filter(([, to]) => badStep === null || to.step < badStep);
  drawSegments(ctx, good, size, color, true);
  if (!badStep) return;
  const bad = steps[badStep - 1];
  const before = steps[badStep - 2];
  if (before && onMap(map, before) && onMap(map, bad)) drawSegments(ctx, [[before, bad]], size, ERROR_COLOR, true);
  if (onMap(map, bad)) {
    ctx.fillStyle = ERROR_COLOR;
    ctx.font = `bold ${Math.max(10, size * 1.5)}px sans-serif`;
    ctx.fillText(String(badStep), ...centre(bad, size));
  }
}

// Red ring around the correct reentry point after a wrong crash restart.
function drawResetPoint(ctx, map, result, size) {
  const point = result && result.kind === 'crash' ? result.resetPoint : null;
  if (!point || !onMap(map, point)) return;
  const radius = Math.max(12, size * 2.5);
  const width = Math.max(3, size / 2);
  for (const [color, lineWidth] of [['#ffffff', width + 4], [ERROR_COLOR, width]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.arc(...centre(point, size), radius, 0, 2 * Math.PI);
    ctx.stroke();
  }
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
export function drawGame(canvas, { map, layers, plan, planResult, myColor, colors, cellSize, pixelRatio = 1 }) {
  const width = map.width * cellSize;
  const height = map.height * cellSize;
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const ctx = canvas.getContext('2d');
  ctx.scale(pixelRatio, pixelRatio);
  drawMap(ctx, map, cellSize, colors);
  if (cellSize >= 3) drawGrid(ctx, map, cellSize, colors.grid);
  for (const { player, showFull } of layers) drawPlayer(ctx, map, player, cellSize, showFull);
  drawPlan(ctx, map, plan, planResult, cellSize, `#${myColor}`);
  drawPositions(ctx, map, layers.map((layer) => layer.player), cellSize);
  drawResetPoint(ctx, map, planResult, cellSize);
}
