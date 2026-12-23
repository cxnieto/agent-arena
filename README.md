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
| mcts | 1344 | 83% | 80% to 85% | 0.99 ms |
| behavior-tree | 1162 | 60% | 57% to 63% | 0.02 ms |
| goap | 1137 | 56% | 53% to 59% | 0.03 ms |
| utility | 1111 | 53% | 50% to 56% | 0.02 ms |
| fsm | 1091 | 50% | 47% to 53% | 0.02 ms |
| llm (SmolLM2 135M) | 611 | 12% | 7% to 19% | 384 ms |
| random | 543 | 3% | 2% to 5% | 0.00 ms |

- **Looking ahead beats rules written by hand.** MCTS has no strategy in it, only the rules of the game, and it won between 74% and 85% of its games against each of the other techniques.
- **The four classic techniques are close.** They know the same things, and the order between them depends on how I tuned each one, not only on the technique.
- **The model is a tiny one, so this is a floor and not a verdict on LLMs.** SmolLM2 135M was what I could run on a CPU. In 89% of its turns it didn't give a legal move and a random one was played, which is why it ends up near `random`. Illegal replies are counted and shown, not hidden.

Ratings are Bradley-Terry strengths on the Elo scale, so the order of the games doesn't matter. Raw results are in [`results/latest.json`](results/latest.json).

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
