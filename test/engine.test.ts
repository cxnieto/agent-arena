import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AMMO, apply, canSee, CELLS, clone, createState, distances, GUARD, legalActions, MED, mulberry32, NONE, SHOOT, sideToMove,
  STORM, winner, type State,
} from "../src/engine.ts";

const open = (a: number, b: number): State => ({
  walls: new Array(CELLS).fill(false),
  items: new Array(CELLS).fill(NONE),
  units: [
    { pos: a, hp: 10, ammo: 2, guard: false },
    { pos: b, hp: 10, ammo: 2, guard: false },
  ],
  ply: 0,
});

test("maps are fair: the same seen from both corners, and every cell can be reached", () => {
  for (let seed = 0; seed < 200; seed++) {
    const s = createState(seed);
    for (let c = 0; c < CELLS; c++) {
      assert.equal(s.walls[c], s.walls[CELLS - 1 - c]);
      assert.equal(s.items[c], s.items[CELLS - 1 - c]);
    }
    assert.equal(s.units[0].pos, CELLS - 1 - s.units[1].pos);
    assert.ok(distances(s.walls, s.units[0].pos).every((d, c) => s.walls[c] || d >= 0));
  }
});

test("the same seed gives the same map", () => {
  assert.deepEqual(createState(42), createState(42));
  assert.notDeepEqual(createState(42).walls, createState(43).walls);
});

test("sight follows rows and columns, up to five cells, and stops at walls", () => {
  const walls = new Array<boolean>(CELLS).fill(false);
  assert.ok(canSee(walls, 0, 5));
  assert.ok(!canSee(walls, 0, 6));
  assert.ok(canSee(walls, 0, 45));
  assert.ok(!canSee(walls, 0, 10));
  assert.ok(!canSee(walls, 8, 9), "the end of a row is not next to the start of the next one");
  walls[2] = true;
  assert.ok(!canSee(walls, 0, 5) && !canSee(walls, 5, 0));
});

test("shots cost ammo, and a guard only lasts until the next own turn", () => {
  const s = open(0, 3);
  apply(s, SHOOT);
  assert.deepEqual([s.units[1].hp, s.units[0].ammo], [7, 1]);
  apply(s, GUARD);
  apply(s, SHOOT);
  assert.equal(s.units[1].hp, 6);
  assert.ok(!legalActions(open(0, 40)).includes(SHOOT));
  apply(s, 2);
  assert.equal(s.units[1].guard, false);
  assert.ok(!legalActions({ ...s, units: [s.units[0], { ...s.units[1], pos: 3 }] }).includes(SHOOT), "no ammo left");
});

test("items are used once and respect the limits", () => {
  const s = open(0, 80);
  s.items[1] = MED;
  s.items[2] = AMMO;
  s.units[0].hp = 8;
  apply(s, 1);
  assert.equal(s.units[0].hp, 10);
  apply(s, GUARD);
  apply(s, 1);
  assert.equal(s.units[0].ammo, 4);
  assert.deepEqual([s.items[1], s.items[2]], [NONE, NONE]);
});

test("the storm ends every game", () => {
  const s = createState(1);
  while (winner(s) === null) apply(s, GUARD);
  assert.ok(s.ply <= STORM + 20);
});

test("clone does not share anything that changes", () => {
  const s = open(0, 3);
  const c = clone(s);
  apply(c, SHOOT);
  assert.deepEqual(s, open(0, 3));
});

test("random play never leaves the rules", () => {
  const rng = mulberry32(5);
  for (let seed = 0; seed < 100; seed++) {
    const s = createState(seed);
    while (winner(s) === null) {
      const actions = legalActions(s);
      apply(s, actions[Math.floor(rng() * actions.length)]);
      assert.notEqual(s.units[0].pos, s.units[1].pos);
      assert.ok(s.units.every((u) => !s.walls[u.pos] && u.ammo >= 0 && u.hp <= 10));
    }
    assert.ok(sideToMove(s) === 0 || sideToMove(s) === 1);
  }
});
