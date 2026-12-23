import type { Action, Rng, State } from "../engine.ts";

export interface Decision {
  action: Action;
  /** Shown in the viewer: the state, branch, plan or numbers behind the move. */
  why: string;
}

export interface Agent {
  name: string;
  decide(state: State, rng: Rng): Decision | Promise<Decision>;
}

export type AgentFactory = () => Agent;
