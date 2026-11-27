// Benchmark: simulate the ideal one-switch user on a set of messages for each board.
import type { CharLM } from "./lm.ts";
import { ALPHA_GRID, frequencyGrid, simulate, type BoardConfig, type Predictor } from "./scan.ts";

export interface BoardScore {
  name: string;
  messages: number;
  chars: number;
  steps: number;
  selections: number;
  wordPicks: number;
  stepsPerChar: number;
  selectionsPerChar: number;
}

export function boards(freqOrder: string[], wordSlots = 5, letterSlots = 5): BoardConfig[] {
  return [
    { name: "alphabet", grid: ALPHA_GRID, wordSlots: 0, letterSlots: 0 },
    { name: "frequency", grid: frequencyGrid(freqOrder), wordSlots: 0, letterSlots: 0 },
    { name: "sooner-letters", grid: ALPHA_GRID, wordSlots: 0, letterSlots },
    { name: "sooner", grid: ALPHA_GRID, wordSlots, letterSlots },
  ];
}

export function scoreBoard(
  cfg: BoardConfig,
  messages: string[],
  pred: Predictor | null,
  onProgress?: (done: number) => void,
): BoardScore {
  let chars = 0, steps = 0, selections = 0, wordPicks = 0;
  messages.forEach((m, i) => {
    const r = simulate(m, cfg, pred);
    chars += m.length;
    steps += r.steps;
    selections += r.selections;
    wordPicks += r.wordPicks;
    onProgress?.(i + 1);
  });
  return {
    name: cfg.name,
    messages: messages.length,
    chars,
    steps,
    selections,
    wordPicks,
    stepsPerChar: steps / chars,
    selectionsPerChar: selections / chars,
  };
}

/** Share of next characters that are the model's first guess, and in its top 3. */
export function nextLetterHits(lm: CharLM, messages: string[]): { top1: number; top3: number } {
  let n = 0, h1 = 0, h3 = 0;
  for (const m of messages)
    for (let i = 0; i < m.length; i++) {
      const top = lm.topSymbols(m.slice(0, i), 3);
      n++;
      if (top[0] === m[i]) h1++;
      if (top.includes(m[i])) h3++;
    }
  return { top1: h1 / n, top3: h3 / n };
}
