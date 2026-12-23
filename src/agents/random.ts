import { legalActions } from "../engine.ts";
import type { AgentFactory } from "./agent.ts";

export const random: AgentFactory = () => ({
  name: "random",
  decide(state, rng) {
    const actions = legalActions(state);
    return { action: actions[Math.floor(rng() * actions.length)], why: `one of ${actions.length} legal moves` };
  },
});
