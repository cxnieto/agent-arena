import { GUARD, SHOOT, type Action } from "../engine.ts";
import type { AgentFactory } from "./agent.ts";
import { sense, type Senses } from "./senses.ts";

/** A node returns the action to take, or null when it fails and its parent must try something else. */
type Node = (s: Senses, path: string[]) => Action | null;

const selector =
  (name: string, ...children: Node[]): Node =>
  (s, path) => {
    for (const child of children) {
      const mark = path.length;
      path.push(name);
      const action = child(s, path);
      if (action !== null) return action;
      path.length = mark;
    }
    return null;
  };

const when =
  (name: string, test: (s: Senses) => boolean, then: Node): Node =>
  (s, path) => {
    if (!test(s)) return null;
    path.push(name);
    return then(s, path);
  };

const act =
  (pick: (s: Senses) => Action | null): Node =>
  (s) =>
    pick(s);

const shoot = act((s) => (s.canShoot ? SHOOT : null));

const tree: Node = selector(
  "root",
  when("can finish", (s) => s.canShoot && s.foe.hp <= (s.foe.guard ? 1 : 3), shoot),
  when(
    "in danger",
    (s) => s.me.hp <= 4,
    selector(
      "survive",
      act((s) => (s.medSteps <= 6 ? s.toMed : null)),
      when("exposed", (s) => s.foeCanShoot && !s.canShoot, act((s) => s.toCover)),
    ),
  ),
  shoot,
  when("low ammo", (s) => s.me.ammo <= 1, act((s) => s.toAmmo)),
  when("exposed", (s) => s.foeCanShoot && s.me.ammo === 0, act((s) => s.toCover)),
  when("armed", (s) => s.me.ammo > 0, act((s) => s.toFoe)),
  act(() => GUARD),
);

export const behaviorTree: AgentFactory = () => ({
  name: "behavior-tree",
  decide(state) {
    const path: string[] = [];
    const action = tree(sense(state), path) ?? GUARD;
    return { action, why: path.join(" > ") };
  },
});
