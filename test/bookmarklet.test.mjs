import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cssColorToHex, fieldColor } from '../src/colors.js';
import { gameIdFromPath, pageColors, withColors, creditLine } from '../src/pageData.js';
import { bookmark } from '../scripts/build.mjs';
import { parseMap } from '../src/map.js';
import { cellColors, cellEdge } from '../src/render.js';

test('the footer line "Präsentiert von:" is found', () => {
  const div = (text) => ({ firstChild: { textContent: text } });
  const credit = div('Präsentiert von:\n    ');
  const doc = { querySelectorAll: () => [div(''), div('Letzter Satz im '), credit] };
  assert.equal(creditLine(doc), credit);
  assert.equal(creditLine({ querySelectorAll: () => [div('Letzter Satz im ')] }), null);
});

test('page colours are read as the API writes them', () => {
  assert.equal(cssColorToHex('rgb(153, 204, 254)'), '99ccfe');
  assert.equal(cssColorToHex('#FFCCFF'), 'ffccff');
  assert.equal(cssColorToHex('#fcf'), 'ffccff');
  assert.equal(cssColorToHex('rgba(0, 0, 0, 0)'), null);
  assert.equal(cssColorToHex(''), null);
});

test('game id from the page path', () => {
  assert.equal(gameIdFromPath('/spiele/151379'), 151379);
  assert.equal(gameIdFromPath('/spiele/151379/'), 151379);
  assert.equal(gameIdFromPath('/spielliste'), null);
});

test('player colours come from the Farben cells of the player table', () => {
  const row = (color, name) => ({ cells: [{ style: { backgroundColor: color } }, { textContent: `\n  ${name} ` }] });
  const doc = { querySelectorAll: () => [row('rgb(153, 204, 254)', 'Yashem'), row('', 'Ben Mor')] };
  const colors = pageColors(doc);
  assert.deepEqual(colors, { Yashem: '99ccfe' });
  const game = { players: [{ name: 'Yashem', color: '000000' }, { name: 'Ben Mor', color: '123456' }] };
  assert.deepEqual(withColors(game, colors).players.map((p) => p.color), ['99ccfe', '123456']);
});

test('map colours are Karopapier\'s, per letter', () => {
  const map = parseMap('XOYZ\nS1F.\nTQPO');
  assert.deepEqual(cellColors(map, 0, 0), ['#00c800', '#00c800']);
  assert.deepEqual(cellColors(map, 1, 0), ['#808080', '#808080']);
  assert.deepEqual(cellColors(map, 2, 0), ['#e6e673', '#e6e673']);
  assert.deepEqual(cellColors(map, 0, 1), ['#646464', '#c8c8c8']);
  assert.deepEqual(cellColors(map, 3, 1), ['#404040', '#404040']);
  assert.deepEqual(cellColors(map, 1, 2), [fieldColor('X'), fieldColor('X')]);
  assert.equal(cellEdge(map, 0, 0), '#00b400');
  assert.equal(cellEdge(map, 2, 0), '#c8c864');
  assert.equal(cellEdge(map, 1, 0), '#646464');
  assert.equal(cellEdge(map, 1, 1), '#646464');
});

test('simplified map: every wall is green, the rest stays', () => {
  const map = parseMap('XOYZ\nS1F.\nTQPO\nLNVW');
  const green = ['#00c800', '#00c800'];
  for (const [x, y] of [[0, 0], [2, 0], [3, 0], [0, 2], [1, 2], [2, 2], [0, 3], [1, 3], [2, 3], [3, 3]]) {
    assert.deepEqual(cellColors(map, x, y, new Set(), true), green, `${x},${y}`);
    assert.equal(cellEdge(map, x, y, true), '#00b400', `${x},${y}`);
  }
  assert.deepEqual(cellColors(map, 1, 0, new Set(), true), ['#808080', '#808080']);
  assert.deepEqual(cellColors(map, 0, 1, new Set(), true), ['#646464', '#c8c8c8']);
  assert.deepEqual(cellColors(map, 3, 1, new Set(), true), ['#404040', '#404040']);
  assert.notDeepEqual(cellColors(map, 1, 1, new Set(), true), green);
  assert.equal(cellEdge(map, 1, 0, true), '#646464');
});

test('the bookmark loads the script once, the pinned one checks the hash', () => {
  const normal = bookmark('https://example.org/depp.js');
  assert.match(normal, /^javascript:/);
  assert.match(normal, /if\(window\.depp\)return window\.depp\.toggle\(\)/);
  assert.match(normal, /depp\.js\?h='\+Math\.floor\(Date\.now\(\)\/36e5\)/);
  const pinned = bookmark('https://example.org/depp-1.js', 'sha384-abc');
  assert.match(pinned, /s\.integrity='sha384-abc';s\.crossOrigin='anonymous';/);
  assert.doesNotMatch(pinned, /\?h=/);
});

test('the autopilot runs on /spiele/ (any query) and /dran/', async () => {
  const { isListPage } = await import('../src/pageData.js');
  assert.ok(isListPage('/spiele/'));
  assert.ok(isListPage('/spiele'));
  assert.ok(isListPage('/dran/'));
  assert.ok(!isListPage('/spiele/151379'));
  assert.ok(!isListPage('/spielliste'));
});
