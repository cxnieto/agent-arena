import { ACTION_NAMES, AMMO, legalActions, MED, other, SIZE, sideToMove, STORM, type Action, type State } from "../engine.ts";
import type { Agent, Decision } from "./agent.ts";
import { sense } from "./senses.ts";

export interface LlmOptions {
  model: string;
  url?: string;
  key?: string;
  timeoutMs?: number;
}

export interface LlmStats {
  calls: number;
  invalid: number;
}

const RULES = `You play a two-player tactics game on a ${SIZE}x${SIZE} grid. Each turn you take one action.
Shots cost 1 ammo, travel along your row or column, reach 5 cells and do 3 damage, or 1 if the target is guarding.
A medkit gives 4 health and an ammo box gives 2 shots. After turn ${STORM} every action costs 1 health. The last one standing wins.
Reply with the number of one legal action and nothing else.`;

export function describe(state: State): string {
  const side = sideToMove(state);
  const s = sense(state);
  const rows = Array.from({ length: SIZE }, (_, y) =>
    Array.from({ length: SIZE }, (_, x) => {
      const cell = y * SIZE + x;
      if (cell === state.units[side].pos) return "Y";
      if (cell === state.units[other(side)].pos) return "E";
      if (state.walls[cell]) return "#";
      return state.items[cell] === MED ? "+" : state.items[cell] === AMMO ? "a" : ".";
    }).join(" "),
  );
  const hint = (name: string, step: Action | null): string => (step === null ? "" : `\nThe way to the ${name} starts ${ACTION_NAMES[step]}.`);
  return `Y is you, E is the enemy, # is a wall, + is a medkit, a is ammo.
${rows.join("\n")}
You: ${s.me.hp} health, ${s.me.ammo} ammo. Enemy: ${s.foe.hp} health, ${s.foe.ammo} ammo. Turn ${state.ply}.
${s.foeCanShoot ? "The enemy can shoot you now." : "The enemy cannot shoot you now."}${hint("enemy", s.toFoe)}${hint("medkit", s.toMed)}${hint("ammo", s.toAmmo)}
Legal actions:
${legalActions(state)
  .map((a, i) => `${i + 1}. ${ACTION_NAMES[a]}`)
  .join("\n")}`;
}

/** Accepts the number or the name of an action. Anything else is not a move. */
export function parseReply(reply: string, legal: Action[]): Action | null {
  const digits = reply.match(/\d+/);
  if (digits) return legal[Number(digits[0]) - 1] ?? null;
  const named = legal.filter((a) => new RegExp(`\\b${ACTION_NAMES[a]}\\b`, "i").test(reply));
  return named.length === 1 ? named[0] : null;
}

export function llm(options: LlmOptions, stats: LlmStats = { calls: 0, invalid: 0 }): Agent {
  const url = `${(options.url ?? "http://localhost:11434/v1").replace(/\/$/, "")}/chat/completions`;
  return {
    name: `llm:${options.model}`,
    async decide(state, rng): Promise<Decision> {
      const legal = legalActions(state);
      const request = (): Promise<Response> =>
        fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(options.key && { Authorization: `Bearer ${options.key}` }) },
          body: JSON.stringify({
            model: options.model,
            temperature: 0,
            max_tokens: 8,
            messages: [
              { role: "system", content: RULES },
              { role: "user", content: describe(state) },
            ],
          }),
          signal: AbortSignal.timeout(options.timeoutMs ?? 60_000),
        });
      // Between matches the server may close the idle connection, and the next request finds out by failing.
      const response = await request().catch((error: Error) => {
        if (error.name === "TimeoutError") throw error;
        return request();
      });
      if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
      const data = (await response.json()) as { choices: { message: { content: string | null } }[] };
      const reply = data.choices[0].message.content ?? "";
      const action = parseReply(reply, legal);
      stats.calls++;
      if (action !== null) return { action, why: `said ${JSON.stringify(reply.trim())}` };
      stats.invalid++;
      return { action: legal[Math.floor(rng() * legal.length)], why: `said ${JSON.stringify(reply.trim())}, not a legal move` };
    },
  };
}
