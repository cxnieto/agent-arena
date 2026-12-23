import type { Agent, Decision } from "./agents/agent.ts";
import { apply, clone, createState, legalActions, mulberry32, sideToMove, winner, type Side, type State } from "./engine.ts";

export interface Turn {
  before: State;
  side: Side;
  decision: Decision;
  ms: number;
}

/** One turn. An illegal move is a bug in the agent, so it stops the match instead of being fixed quietly. */
export async function takeTurn(state: State, agent: Agent, rng: () => number): Promise<Turn> {
  const before = clone(state);
  const start = performance.now();
  const decision = await agent.decide(clone(state), rng);
  const ms = performance.now() - start;
  if (!legalActions(state).includes(decision.action)) throw new Error(`${agent.name} tried an illegal move`);
  const side = sideToMove(state);
  apply(state, decision.action);
  return { before, side, decision, ms };
}

export async function play(seed: number, players: [Agent, Agent], onTurn?: (turn: Turn) => void): Promise<Side> {
  const state = createState(seed);
  const rng = mulberry32(seed ^ 0x9e3779b9);
  for (;;) {
    const won = winner(state);
    if (won !== null) return won;
    const turn = await takeTurn(state, players[sideToMove(state)], rng);
    onTurn?.(turn);
  }
}
