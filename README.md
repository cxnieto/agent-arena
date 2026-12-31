# agent-arena

Five game AI techniques and a language model play the same tactics game, under the same rules. A viewer in the browser shows each match and **what every agent was thinking**: the state, the branch, the plan or the numbers behind each move.

**[Watch a match](https://cxnieto.github.io/agent-arena/)**

![Viewer](docs/viewer.png)

It puts the techniques of a game AI course side by side, and next to an LLM, with numbers instead of opinions.

## The game

Two units on a 9x9 grid, one action per turn: move, shoot or guard. Shots travel along rows and columns and cost ammo. There are medkits and ammo boxes, and after turn 60 every action costs health, so games always end. Maps are symmetrical and every pair plays each map from both sides.

## Agents

| Agent | How it decides | Shown in the viewer |
|---|---|---|
| [`fsm`](src/agents/fsm.ts) | State machine: hunt, attack, heal, rearm, hide | The change of state |
| [`behavior-tree`](src/agents/behavior-tree.ts) | Selectors and conditions, in order of priority | The branch it took |
| [`utility`](src/agents/utility.ts) | Scores every option and takes the best | The top three scores |
| [`goap`](src/agents/goap.ts) | Searches for the cheapest plan to reach a goal | The whole plan |
| [`mcts`](src/agents/mcts.ts) | Plays 400 short games in its head on each turn | Win chance of each move |
| [`llm`](src/agents/llm.ts) | Reads the board as text and picks from a list | What it replied |
| `random` | Any legal move | |

The hand-made agents share the same [senses](src/agents/senses.ts), so the difference is in how they decide and not in what they know.

## Results

100 maps per pair, both sides: 200 games each. The language model played 20 per pair.

| Agent | Rating | Win rate | 95% interval | Time per move |
|---|---|---|---|---|
| mcts | 1352 | 83% | 80% to 85% | 1.03 ms |
| behavior-tree | 1171 | 60% | 57% to 63% | 0.02 ms |
| goap | 1147 | 56% | 53% to 59% | 0.02 ms |
| utility | 1120 | 53% | 50% to 56% | 0.02 ms |
| fsm | 1101 | 50% | 47% to 53% | 0.02 ms |
| random | 562 | 4% | 3% to 5% | 0.00 ms |
| llm (Qwen2.5 7B) | 546 | 8% | 5% to 15% | 5047 ms |

- **Looking ahead beats rules written by hand.** MCTS has no strategy in it, only the rules of the game, and it won between 74% and 85% of its games against each of the other techniques.
- **The four classic techniques are close.** They know the same things, and the order between them depends on how I tuned each one, not only on the technique.
- **Following the rules is not the same as playing well.** Qwen2.5 7B gave a legal move in all of its 2,896 turns, but won 10 of 120 games: 8 of 20 against `random`, 2 of 20 against MCTS and none against the other four. In four games that I replayed to save every move, it could shoot in 26 turns and never did.
- **A bigger model didn't clearly win more.** SmolLM2 135M won 14 of 120 with a legal move in only 11% of its turns (a random one was played in the rest). The two intervals overlap, so neither can be called better.
- **This is one model with one prompt, not a verdict on LLMs.** It gets one call per turn and answers with a number, with no room to reason. It ran on a CPU (Q4_K_M, llama.cpp, temperature 0), which is why each move takes 5 seconds.

Ratings are Bradley-Terry strengths on the Elo scale, so the order of the games doesn't matter. Raw results are in [`results/latest.json`](results/latest.json), and those of SmolLM2 in [`results/smollm2-135m.json`](results/smollm2-135m.json).

## Run it

Requires Node 22.18 or later, which runs TypeScript directly. No runtime dependencies.

```powershell
git clone https://github.com/cxnieto/agent-arena
cd agent-arena
npm install
npm run dev
npm run tournament -- --maps 100
npm run tournament -- --maps 100 --llm qwen2.5 --llm-maps 10 --out results/latest.json
```

`--llm` uses Ollama by default. For another server with the OpenAI chat format, add `--llm-url` and set `LLM_KEY`.

## Add an agent

An agent is an object with a name and a `decide` function that gets a copy of the state:

```ts
export const pacifist: AgentFactory = () => ({
  name: "pacifist",
  decide: () => ({ action: GUARD, why: "peace" }),
});
```

Add it to [`src/agents/index.ts`](src/agents/index.ts) and it shows up in the tournament and in the viewer. An illegal move stops the match with the name of the agent, because it is a bug.

## Limitations

- Both sides see everything. There is no fog of war, which favors planning.
- MCTS gets a perfect simulator of the game. In a real game that is rarely available.
- The model gets one call per turn, with no memory of the previous ones.

## Development

```powershell
npm run check
npm test
npm run build
```

Matches can be replayed from the map number, so a strange move can always be looked at again. The `pages` workflow publishes the viewer on each push to `main`.

## License

MIT
