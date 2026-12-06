// Loads test fixtures (see test/fixtures/README.md).

import { readFileSync } from 'node:fs';

const FIXTURES = new URL('./fixtures/', import.meta.url);

export const BEN = 3348;

export function readJson(path) {
  return JSON.parse(readFileSync(new URL(path, FIXTURES), 'utf8'));
}

export const loadGame = (id) => readJson(`games/${id}.json`);
export const loadPlan = (name) => readJson(`plans/${name}.json`);
export const loadMap = (id) => readJson(`maps/${id}.json`);

export const GAME_IDS = [
  44773, 145114, 151045, 151104, 150844, 151317, 151410, 152362, 56294, 56261, 56270,
  56202, 56254, 56528, 56410, 67429, 56470, 56555, 56439, 56333, 56177, 56138, 56461, 56482,
];
