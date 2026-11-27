// Picks the number of word and letter slots on the development split only.
import { readFileSync } from "node:fs";
import { CharLM } from "../src/engine/lm.ts";
import { scoreBoard } from "../src/engine/metrics.ts";
import { makePredictor } from "../src/engine/predictor.ts";
import { ALPHA_GRID } from "../src/engine/scan.ts";
import { WordList } from "../src/engine/words.ts";

const read = (p: string) => readFileSync(p, "utf8").split("\n").filter(Boolean);
const lm = CharLM.load(JSON.parse(readFileSync("public/model/charlm.json", "utf8")));
const words = new WordList(read("public/model/vocab.txt"));
const pred = makePredictor(lm, words);
const dev = read("data/dev.txt");
const rows: string[] = [];
for (const w of [3, 4, 5, 6])
  for (const l of [0, 3, 4, 5, 6]) {
    const t = Date.now();
    const s = scoreBoard({ name: `w${w}l${l}`, grid: ALPHA_GRID, wordSlots: w, letterSlots: l }, dev, pred);
    rows.push(`words ${w} letters ${l}: ${s.stepsPerChar.toFixed(3)} steps/char (${Date.now() - t} ms)`);
    console.log(rows.at(-1));
  }
