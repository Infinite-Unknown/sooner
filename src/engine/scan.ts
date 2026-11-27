// Row-column switch scanning. One switch: the highlight steps through rows; a press
// picks the row, then the highlight steps through that row's items; a press picks the item.
// Cost is counted in scan steps: picking row r (0-based) then item c costs (r + 1) + (c + 1).
// The same code drives the evaluation script, the Race view and the live keyboard.

export const DEL = "\u0008";
export const SPEAK = "\u0007";

export type Item =
  | { kind: "char"; ch: string }
  | { kind: "word"; word: string }
  | { kind: "letter"; ch: string }
  | { kind: "del" }
  | { kind: "speak" };

export type Row = { id: string; items: Item[] };

/** Fixed alphabetical grid. Space first, then a-z and apostrophe, then delete and speak. */
export const ALPHA_GRID: string[][] = [
  [" ", "a", "b", "c", "d", "e"],
  ["f", "g", "h", "i", "j", "k"],
  ["l", "m", "n", "o", "p", "q"],
  ["r", "s", "t", "u", "v", "w"],
  ["x", "y", "z", "'", DEL, SPEAK],
];

/** Frequency-ordered grid: most frequent symbols on the cheapest cells (low r + c). */
export function frequencyGrid(order: string[], rows = 5, cols = 6): string[][] {
  const cells: [number, number][] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push([r, c]);
  cells.sort((a, b) => a[0] + a[1] - (b[0] + b[1]) || a[0] - b[0]);
  const grid = Array.from({ length: rows }, () => new Array<string>(cols).fill(""));
  const syms = [...order.filter((s) => s !== DEL && s !== SPEAK), DEL, SPEAK];
  syms.forEach((s, i) => {
    const [r, c] = cells[i];
    grid[r][c] = s;
  });
  return grid;
}

export function gridRows(grid: string[][]): Row[] {
  return grid.map((row, r) => ({
    id: `g${r}`,
    items: row
      .filter((s) => s !== "")
      .map((s): Item => (s === DEL ? { kind: "del" } : s === SPEAK ? { kind: "speak" } : { kind: "char", ch: s })),
  }));
}

export interface Predictor {
  words(text: string, k: number): string[];
  letters(text: string, k: number): string[];
}

export interface BoardConfig {
  name: string;
  grid: string[][];
  /** Word slots in the first row (0 = no word row). */
  wordSlots: number;
  /** Letter slots in the prediction row (0 = no letter row). */
  letterSlots: number;
}

/** The rows shown for the current text. Empty prediction rows are left out (not scanned). */
export function boardRows(cfg: BoardConfig, text: string, pred: Predictor | null): Row[] {
  const rows: Row[] = [];
  if (pred && cfg.wordSlots > 0) {
    const ws = pred.words(text, cfg.wordSlots);
    if (ws.length) rows.push({ id: "words", items: ws.map((word) => ({ kind: "word", word })) });
  }
  if (pred && cfg.letterSlots > 0) {
    const ls = pred.letters(text, cfg.letterSlots);
    if (ls.length) rows.push({ id: "letters", items: ls.map((ch) => ({ kind: "letter", ch })) });
  }
  return rows.concat(gridRows(cfg.grid));
}

/** Text after choosing an item. Choosing a word replaces the partial word and adds a space. */
export function apply(text: string, item: Item): string {
  switch (item.kind) {
    case "char":
    case "letter":
      return item.ch === " " && (text === "" || text.endsWith(" ")) ? text : text + item.ch;
    case "word": {
      const cut = text.lastIndexOf(" ") + 1;
      return text.slice(0, cut) + item.word + " ";
    }
    case "del":
      return text.slice(0, -1);
    case "speak":
      return text;
  }
}

export interface Selection {
  row: number;
  col: number;
  rowId: string;
  item: Item;
  steps: number;
  textAfter: string;
}

export interface SimResult {
  target: string;
  steps: number;
  selections: number;
  wordPicks: number;
  trace: Selection[];
}

/**
 * Simulated error-free user who wants to type `target`. At each turn it picks, in order:
 * the target word if it is offered, else the next character from the letter row, else from the grid.
 */
export function simulate(target: string, cfg: BoardConfig, pred: Predictor | null): SimResult {
  let text = "";
  let steps = 0;
  let wordPicks = 0;
  const trace: Selection[] = [];
  let guard = 0;
  while (text.trimEnd() !== target) {
    if (++guard > target.length * 4 + 10) throw new Error(`Simulation stuck on "${target}" at "${text}"`);
    const rows = boardRows(cfg, text, pred);
    const pick = choose(rows, text, target);
    if (!pick) throw new Error(`No way to type "${target[text.length]}" in board ${cfg.name}`);
    const [r, c] = pick;
    const item = rows[r].items[c];
    const cost = r + 1 + (c + 1);
    steps += cost;
    if (item.kind === "word") wordPicks++;
    text = apply(text, item);
    trace.push({ row: r, col: c, rowId: rows[r].id, item, steps: cost, textAfter: text });
  }
  return { target, steps, selections: trace.length, wordPicks, trace };
}

function choose(rows: Row[], text: string, target: string): [number, number] | null {
  const cut = text.lastIndexOf(" ") + 1;
  const wordStart = cut;
  let wordEnd = target.indexOf(" ", wordStart);
  if (wordEnd < 0) wordEnd = target.length;
  const want = target.slice(wordStart, wordEnd);
  const next = target[text.length];
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    if (row.id === "words") {
      const c = row.items.findIndex((it) => it.kind === "word" && it.word === want);
      if (c >= 0 && text.length < wordEnd) return [r, c];
    }
  }
  // Otherwise the cheapest place the next character appears (letter row or grid).
  let best: [number, number] | null = null;
  let bestCost = Infinity;
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    if (row.id === "words") continue;
    const c = row.items.findIndex((it) => (it.kind === "char" || it.kind === "letter") && it.ch === next);
    if (c >= 0 && r + c + 2 < bestCost) {
      best = [r, c];
      bestCost = r + c + 2;
    }
  }
  return best;
}
