// Trains the character model on the training split, picks the n-gram order on the
// development split (lowest bits per character), and writes the model for the browser.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { CharLM } from "../src/engine/lm.ts";
import { SYMBOLS } from "../src/engine/text.ts";

const read = (p: string) => readFileSync(p, "utf8").split("\n").filter(Boolean);
const train = read("data/train.txt");
const dev = read("data/dev.txt");

const orders = (process.env.ORDERS ?? "3,4,5,6,7,8").split(",").map(Number);
let best: { order: number; bpc: number; lm: CharLM } | null = null;
const tried: { order: number; devBpc: number }[] = [];
for (const order of orders) {
  const lm = CharLM.train(train, order);
  const bpc = lm.bitsPerChar(dev);
  tried.push({ order, devBpc: +bpc.toFixed(4) });
  console.log(`order ${order}: dev ${bpc.toFixed(3)} bits/char, ${lm.size().contexts} contexts`);
  if (!best || bpc < best.bpc) best = { order, bpc, lm };
}
const lm = best!.lm;

// Symbol frequencies in the training text, for the frequency-ordered baseline board.
const freq = new Map<string, number>();
for (const m of train) for (const ch of m) freq.set(ch, (freq.get(ch) ?? 0) + 1);
const freqOrder = SYMBOLS.filter((s) => s !== "\n").sort((a, b) => (freq.get(b) ?? 0) - (freq.get(a) ?? 0));

lm.meta = {
  trainedOn: "AAC communications corpus, training split (Vertanen and Kristensson 2011), CC BY 4.0",
  trainMessages: train.length,
  trainChars: train.reduce((n, m) => n + m.length + 1, 0),
  chosenBy: "lowest bits per character on the development split",
  ordersTried: tried,
  freqOrder: freqOrder.join(""),
  trainedAt: new Date().toISOString(),
};

mkdirSync("public/model", { recursive: true });
const json = JSON.stringify(lm.serialize());
writeFileSync("public/model/charlm.json", json);
copyFileSync("data/vocab.txt", "public/model/vocab.txt");
copyFileSync("data/test.txt", "public/model/test.txt");
console.log(`chose order ${best!.order}; wrote public/model/charlm.json (${(json.length / 1024).toFixed(0)} KB)`);
