// Reports every metric for the baselines and the model on dev, the held-out test split and COMM2.
// Writes public/model/results.json, which the Evidence screen shows next to its own live run.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { CharLM } from "../src/engine/lm.ts";
import { boards, nextLetterHits, scoreBoard } from "../src/engine/metrics.ts";
import { makePredictor } from "../src/engine/predictor.ts";
import { simulate } from "../src/engine/scan.ts";
import { WordList } from "../src/engine/words.ts";

const read = (p: string) => readFileSync(p, "utf8").split("\n").filter(Boolean);
const lm = CharLM.load(JSON.parse(readFileSync("public/model/charlm.json", "utf8")));
const words = new WordList(read("public/model/vocab.txt"));
const pred = makePredictor(lm, words);
const freqOrder = String(lm.meta.freqOrder).split("");

const sets: Record<string, string[]> = { dev: read("data/dev.txt"), test: read("data/test.txt") };
if (existsSync("data/comm2.txt")) sets.comm2 = read("data/comm2.txt");

const results: Record<string, unknown> = {
  model: { order: lm.order, ...lm.size(), meta: lm.meta, wordList: words.count },
  sets: {},
};
for (const [name, msgs] of Object.entries(sets)) {
  const bpc = lm.bitsPerChar(msgs);
  const hits = nextLetterHits(lm, msgs);
  const scores = boards(freqOrder).map((b) => scoreBoard(b, msgs, b.wordSlots || b.letterSlots ? pred : null));
  const cfgs = boards(freqOrder);
  const notBetter = msgs.filter((m) => simulate(m, cfgs[3], pred).steps >= simulate(m, cfgs[0], null).steps);
  (results.sets as Record<string, unknown>)[name] = {
    messages: msgs.length,
    bitsPerChar: bpc,
    nextLetter: hits,
    boards: scores,
    soonerNotBetter: notBetter.length,
  };
  console.log(`\n## ${name} (${msgs.length} messages, ${scores[0].chars} characters)`);
  console.log(`bits/char ${bpc.toFixed(3)}  next letter top-1 ${(hits.top1 * 100).toFixed(1)}%  top-3 ${(hits.top3 * 100).toFixed(1)}%`);
  console.log("| board | scan steps / char | selections / char | word picks |");
  console.log("|---|---|---|---|");
  for (const s of scores)
    console.log(`| ${s.name} | ${s.stepsPerChar.toFixed(2)} | ${s.selectionsPerChar.toFixed(3)} | ${s.wordPicks} |`);
  const [alpha, freq, , sooner] = scores;
  console.log(
    `not better on ${notBetter.length} messages; sooner vs alphabet: ${((1 - sooner.steps / alpha.steps) * 100).toFixed(1)}% fewer steps; vs frequency: ${((1 - sooner.steps / freq.steps) * 100).toFixed(1)}% fewer`,
  );
}
writeFileSync("public/model/results.json", JSON.stringify(results, null, 1));
