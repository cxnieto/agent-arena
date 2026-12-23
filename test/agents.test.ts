import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { agents } from "../src/agents/index.ts";
import { describe, llm, parseReply } from "../src/agents/llm.ts";
import { apply, CELLS, createState, GUARD, NONE, SHOOT, type Action, type State } from "../src/engine.ts";
import { play } from "../src/match.ts";
import { ratings, wilson } from "../src/rating.ts";

const duel = (me: Partial<State["units"][0]>, foe: Partial<State["units"][0]>): State => ({
  walls: new Array(CELLS).fill(false),
  items: new Array(CELLS).fill(NONE),
  units: [
    { pos: 36, hp: 10, ammo: 2, guard: false, ...me },
    { pos: 40, hp: 10, ammo: 2, guard: false, ...foe },
  ],
  ply: 0,
});

for (const [name, make] of Object.entries(agents)) {
  test(`${name} finishes games on both sides and explains itself`, async () => {
    for (let seed = 1; seed <= 6; seed++) {
      await play(seed, [make(), agents.random()], (t) => assert.ok(t.decision.why.length > 0));
      await play(seed, [agents.random(), make()]);
    }
  });

  if (name !== "random")
    test(`${name} takes the winning shot`, async () => {
      const decision = await make().decide(duel({ hp: 2 }, { hp: 3 }), () => 0.5);
      assert.equal(decision.action, SHOOT);
    });
}

test("games can be replayed from the seed", async () => {
  const record = async (): Promise<Action[]> => {
    const moves: Action[] = [];
    await play(9, [agents.mcts(), agents.goap()], (t) => moves.push(t.decision.action));
    return moves;
  };
  assert.deepEqual(await record(), await record());
});

test("an illegal move stops the match", async () => {
  const cheat = { name: "cheat", decide: () => ({ action: SHOOT, why: "" }) };
  await assert.rejects(play(1, [cheat, agents.random()]), /cheat tried an illegal move/);
});

test("model replies: numbers, names and noise", () => {
  const legal: Action[] = [1, 2, SHOOT, GUARD];
  assert.equal(parseReply("3", legal), SHOOT);
  assert.equal(parseReply("I pick 4.", legal), GUARD);
  assert.equal(parseReply("Shoot!", legal), SHOOT);
  assert.equal(parseReply("9", legal), null);
  assert.equal(parseReply("0", legal), null);
  assert.equal(parseReply("north", legal), null);
  assert.equal(parseReply("east or south", legal), null);
  assert.equal(parseReply("", legal), null);
});

test("the prompt shows the board from the side that moves", () => {
  const state = duel({}, { hp: 4 });
  assert.match(describe(state), /Y \. \. \. E/);
  assert.match(describe(state), /Enemy: 4 health/);
  apply(state, GUARD);
  assert.match(describe(state), /E \. \. \. Y/);
});

test("the model agent plays over HTTP, and nonsense is counted, not hidden", async () => {
  let n = 0;
  const server = createServer((_, res) => {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ choices: [{ message: { content: n++ % 2 ? "banana" : "1" } }] }));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  try {
    const stats = { calls: 0, invalid: 0 };
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
    await play(3, [llm({ model: "stub", url }, stats), agents.fsm()]);
    assert.ok(stats.calls > 2);
    assert.equal(stats.invalid, Math.floor(stats.calls / 2));
  } finally {
    server.close();
  }
  await assert.rejects(async () => llm({ model: "x", url: "http://127.0.0.1:9/v1" }).decide(createState(1), () => 0));
});

test("a dropped connection is retried once", async () => {
  let n = 0;
  const server = createServer((req, res) => {
    if (n++ === 0) return void req.socket.destroy();
    res.end(JSON.stringify({ choices: [{ message: { content: "1" } }] }));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  try {
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
    const decision = await llm({ model: "stub", url }).decide(createState(1), () => 0);
    assert.equal(decision.why, 'said "1"');
    assert.equal(n, 2);
  } finally {
    server.close();
  }
});

test("ratings follow results", () => {
  const r = ratings(["a", "b", "c"], { a: { b: 30, c: 40 }, b: { a: 10, c: 25 }, c: { b: 15 } });
  assert.ok(r.a > r.b && r.b > r.c);
  assert.ok(Number.isFinite(r.a));
  const even = ratings(["a", "b"], { a: { b: 10 }, b: { a: 10 } });
  assert.deepEqual(even, { a: 1000, b: 1000 });
});

test("wilson interval", () => {
  const [low, high] = wilson(50, 100);
  assert.ok(Math.abs(low - 0.404) < 0.001 && Math.abs(high - 0.596) < 0.001);
  assert.deepEqual(wilson(0, 0), [0, 1]);
});
