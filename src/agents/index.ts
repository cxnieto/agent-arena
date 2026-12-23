import type { AgentFactory } from "./agent.ts";
import { behaviorTree } from "./behavior-tree.ts";
import { fsm } from "./fsm.ts";
import { goap } from "./goap.ts";
import { mcts } from "./mcts.ts";
import { random } from "./random.ts";
import { utility } from "./utility.ts";

export const agents: Record<string, AgentFactory> = {
  random,
  fsm,
  "behavior-tree": behaviorTree,
  utility,
  goap,
  mcts: mcts(400),
};
