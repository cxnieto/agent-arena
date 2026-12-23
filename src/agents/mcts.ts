import { ACTION_NAMES, apply, clone, legalActions, MAX_HP, SHOOT, sideToMove, winner, type Action, type Rng, type State } from "../engine.ts";
import type { AgentFactory } from "./agent.ts";

interface Node {
  action: Action | null;
  parent: Node | null;
  children: Node[];
  untried: Action[];
  visits: number;
  /** Total value for the side that chose the action leading here. */
  value: number;
}

const EXPLORE = 1.2;
const HORIZON = 24;

const node = (state: State, action: Action | null, parent: Node | null): Node => ({
  action,
  parent,
  children: [],
  untried: winner(state) === null ? legalActions(state) : [],
  visits: 0,
  value: 0,
});

/** Random play that takes most of the shots it gets, cut short and judged by health and ammo. Value for side 0. */
function rollout(state: State, rng: Rng): number {
  for (let i = 0; i < HORIZON && winner(state) === null; i++) {
    const actions = legalActions(state);
    apply(state, actions.includes(SHOOT) && rng() < 0.8 ? SHOOT : actions[Math.floor(rng() * actions.length)]);
  }
  const won = winner(state);
  if (won !== null) return won === 0 ? 1 : 0;
  const [a, b] = state.units;
  return Math.min(0.95, Math.max(0.05, 0.5 + (a.hp - b.hp) / (2 * MAX_HP) + (a.ammo - b.ammo) * 0.02));
}

export function mcts(iterations = 400): AgentFactory {
  return () => ({
    name: "mcts",
    decide(root, rng) {
      const top = node(root, null, null);
      for (let i = 0; i < iterations; i++) {
        const state = clone(root);
        let at = top;
        while (at.untried.length === 0 && at.children.length > 0) {
          const log = Math.log(at.visits);
          let best = -Infinity;
          let pick = at.children[0];
          for (const child of at.children) {
            const score = child.value / child.visits + EXPLORE * Math.sqrt(log / child.visits);
            if (score > best) [best, pick] = [score, child];
          }
          at = pick;
          apply(state, at.action!);
        }
        if (at.untried.length > 0) {
          const [action] = at.untried.splice(Math.floor(rng() * at.untried.length), 1);
          apply(state, action);
          const child = node(state, action, at);
          at.children.push(child);
          at = child;
        }
        let mover = 1 - sideToMove(state);
        const value = rollout(state, rng);
        for (let up: Node | null = at; up; up = up.parent, mover = 1 - mover) {
          up.visits++;
          up.value += mover === 0 ? value : 1 - value;
        }
      }
      const ranked = top.children.sort((a, b) => b.visits - a.visits);
      const why = ranked
        .slice(0, 3)
        .map((c) => `${ACTION_NAMES[c.action!]} ${Math.round((100 * c.value) / c.visits)}%`)
        .join(", ");
      return { action: ranked[0].action!, why };
    },
  });
}
