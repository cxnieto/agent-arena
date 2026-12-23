import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import type { Agent } from "./agents/agent.ts";
import { agents } from "./agents/index.ts";
import { llm, type LlmStats } from "./agents/llm.ts";
import { play } from "./match.ts";
import { ratings, wilson } from "./rating.ts";

const { values } = parseArgs({
  options: {
    maps: { type: "string", default: "100" },
    llm: { type: "string" },
    "llm-url": { type: "string" },
    "llm-maps": { type: "string", default: "10" },
    out: { type: "string" },
  },
});

const maps = Number(values.maps);
const llmMaps = Number(values["llm-maps"]);
const stats: LlmStats = { calls: 0, invalid: 0 };
const roster: Record<string, () => Agent> = { ...agents };
if (values.llm) {
  const options = { model: values.llm, url: values["llm-url"], key: process.env.LLM_KEY };
  roster[`llm:${values.llm}`] = () => llm(options, stats);
}

const names = Object.keys(roster);
const wins: Record<string, Record<string, number>> = Object.fromEntries(names.map((n) => [n, {}]));
const time = Object.fromEntries(names.map((n) => [n, { ms: 0, turns: 0 }]));

for (const [i, a] of names.entries()) {
  for (const b of names.slice(i + 1)) {
    const seeds = `${a}${b}`.includes("llm:") ? llmMaps : maps;
    for (let seed = 1; seed <= seeds; seed++) {
      for (const pair of [[a, b], [b, a]] as const) {
        const won = await play(seed, [roster[pair[0]](), roster[pair[1]]()], (turn) => {
          time[pair[turn.side]].ms += turn.ms;
          time[pair[turn.side]].turns++;
        });
        const lost = pair[1 - won];
        wins[pair[won]][lost] = (wins[pair[won]][lost] ?? 0) + 1;
      }
    }
    console.error(`${a} ${wins[a][b] ?? 0} - ${wins[b][a] ?? 0} ${b}`);
  }
}

const rating = ratings(names, wins);
const table = names
  .map((name) => {
    const won = names.reduce((sum, b) => sum + (wins[name][b] ?? 0), 0);
    const games = won + names.reduce((sum, b) => sum + (wins[b][name] ?? 0), 0);
    return { name, rating: rating[name], won, games, interval: wilson(won, games), ms: time[name].ms / time[name].turns };
  })
  .sort((a, b) => b.rating - a.rating);

const percent = (v: number): string => `${Math.round(v * 100)}%`;
console.log("| Agent | Rating | Win rate | 95% interval | Games | Time per move |\n|---|---|---|---|---|---|");
for (const r of table) {
  const [low, high] = r.interval;
  console.log(
    `| ${r.name} | ${r.rating} | ${percent(r.won / r.games)} | ${percent(low)} to ${percent(high)} | ${r.games} | ${r.ms.toFixed(2)} ms |`,
  );
}
if (stats.calls) console.log(`\nThe model answered with a move that was not legal in ${stats.invalid} of ${stats.calls} turns.`);
if (values.out) writeFileSync(values.out, `${JSON.stringify({ maps, llmMaps, table, wins, llm: stats }, null, 1)}\n`);
