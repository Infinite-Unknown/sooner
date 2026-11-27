import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CharLM } from "../src/engine/lm.ts";
import { makePredictor } from "../src/engine/predictor.ts";
import { ALPHA_GRID, apply, boardRows, frequencyGrid, simulate, type BoardConfig } from "../src/engine/scan.ts";
import { normalize, SYMBOLS } from "../src/engine/text.ts";
import { WordList } from "../src/engine/words.ts";

const alpha: BoardConfig = { name: "alphabet", grid: ALPHA_GRID, wordSlots: 0, letterSlots: 0 };

test("normalize keeps letters, apostrophe and single spaces", () => {
  assert.equal(normalize("  Can't   STOP-now! 2day "), "can't stop now day");
});

test("model probabilities sum to one", () => {
  const lm = CharLM.train(["i love you", "i miss you", "see you soon"], 4);
  for (const h of ["", "i ", "i lo", "zzz"]) {
    const p = lm.dist(h);
    const sum = p.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, `sum ${sum} after "${h}"`);
    assert.equal(p.length, SYMBOLS.length);
  }
});

test("serialised model gives the same probabilities", () => {
  const lm = CharLM.train(["i love you", "i miss you", "see you soon"], 5);
  const back = CharLM.load(JSON.parse(JSON.stringify(lm.serialize())));
  const a = back.dist("i lo"), b = lm.dist("i lo");
  for (let i = 0; i < a.length; i++) assert.ok(Math.abs(a[i] - b[i]) < 1e-3);
});

test("alphabet board costs row + column steps", () => {
  // "a" is row 1 item 2: 1 + 2 = 3 steps. "ab": 3 + 4 = 7.
  assert.equal(simulate("a", alpha, null).steps, 3);
  assert.equal(simulate("ab", alpha, null).steps, 7);
  // space is the first cell: 2 steps
  assert.equal(simulate("a a", alpha, null).steps, 3 + 2 + 3);
});

test("frequency grid puts the most frequent symbol in the first cell", () => {
  const g = frequencyGrid([" ", "e", "o", "t"]);
  assert.equal(g[0][0], " ");
  assert.ok([g[0][1], g[1][0]].includes("e"));
});

test("choosing a word replaces the partial word and adds a space", () => {
  assert.equal(apply("i lo", { kind: "word", word: "love" }), "i love ");
  assert.equal(apply("", { kind: "char", ch: " " }), "");
});

test("the trained model types every held-out message, and the trace reproduces the text", () => {
  const read = (p: string) => readFileSync(p, "utf8").split("\n").filter(Boolean);
  const lm = CharLM.load(JSON.parse(readFileSync("public/model/charlm.json", "utf8")));
  const pred = makePredictor(lm, new WordList(read("public/model/vocab.txt")));
  const cfg: BoardConfig = { name: "sooner", grid: ALPHA_GRID, wordSlots: 5, letterSlots: 5 };
  let sooner = 0, plain = 0;
  for (const m of read("data/test.txt").slice(0, 60)) {
    const r = simulate(m, cfg, pred);
    assert.equal(r.trace.at(-1)!.textAfter.trimEnd(), m);
    // Replaying the trace on freshly built rows reproduces the same choices.
    let text = "";
    for (const s of r.trace) {
      const rows = boardRows(cfg, text, pred);
      assert.deepEqual(rows[s.row].items[s.col], s.item);
      text = apply(text, s.item);
    }
    sooner += r.steps;
    plain += simulate(m, alpha, null).steps;
  }
  assert.ok(sooner < plain * 0.6, `${sooner} vs ${plain}`);
});
