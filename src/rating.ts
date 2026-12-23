/** 95% Wilson interval for a win rate. */
export function wilson(wins: number, games: number): [number, number] {
  if (games === 0) return [0, 1];
  const z = 1.96;
  const p = wins / games;
  const center = p + (z * z) / (2 * games);
  const spread = z * Math.sqrt((p * (1 - p)) / games + (z * z) / (4 * games * games));
  const scale = 1 + (z * z) / games;
  return [Math.max(0, (center - spread) / scale), Math.min(1, (center + spread) / scale)];
}

/**
 * Bradley-Terry strengths on the Elo scale, with the average at 1000. Unlike Elo updates, the order of games does not
 * matter. Half a win is added to each pairing so that an agent that never lost still gets a finite rating.
 */
export function ratings(names: string[], wins: Record<string, Record<string, number>>): Record<string, number> {
  const w = (a: string, b: string): number => (wins[a]?.[b] ?? 0) + 0.5;
  const played = (a: string, b: string): boolean => (wins[a]?.[b] ?? 0) + (wins[b]?.[a] ?? 0) > 0;
  let strength = Object.fromEntries(names.map((n) => [n, 1]));
  for (let round = 0; round < 500; round++) {
    const next: Record<string, number> = {};
    for (const a of names) {
      const rivals = names.filter((b) => b !== a && played(a, b));
      const won = rivals.reduce((sum, b) => sum + w(a, b), 0);
      const expected = rivals.reduce((sum, b) => sum + (w(a, b) + w(b, a)) / (strength[a] + strength[b]), 0);
      next[a] = expected > 0 ? won / expected : 1;
    }
    const mean = Math.exp(names.reduce((sum, n) => sum + Math.log(next[n]), 0) / names.length);
    strength = Object.fromEntries(names.map((n) => [n, next[n] / mean]));
  }
  return Object.fromEntries(names.map((n) => [n, Math.round(1000 + 400 * Math.log10(strength[n]))]));
}
