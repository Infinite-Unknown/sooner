// Loads the trained model, word list and held-out messages once, with progress.

import { CharLM, type SerializedModel } from "../engine/lm.ts";
import { makePredictor } from "../engine/predictor.ts";
import type { Predictor } from "../engine/scan.ts";
import { WordList } from "../engine/words.ts";

export interface Loaded {
  lm: CharLM;
  words: WordList;
  pred: Predictor;
  test: string[];
  results: Results;
  modelBytes: number;
  freqOrder: string[];
}

export interface BoardScoreJson {
  name: string;
  messages: number;
  chars: number;
  steps: number;
  selections: number;
  wordPicks: number;
  stepsPerChar: number;
  selectionsPerChar: number;
}
export interface SetJson {
  messages: number;
  bitsPerChar: number;
  nextLetter: { top1: number; top3: number };
  boards: BoardScoreJson[];
  soonerNotBetter: number;
}
export interface Results {
  model: { order: number; contexts: number; entries: number; wordList: number; meta: Record<string, unknown> };
  sets: Record<string, SetJson>;
}

async function fetchWithProgress(url: string, onBytes: (n: number) => void): Promise<string> {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Could not load ${url} (HTTP ${res.status})`);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    onBytes(value.length);
  }
  return new TextDecoder().decode(await new Blob(chunks as BlobPart[]).arrayBuffer());
}

export async function loadAll(onProgress: (fraction: number, label: string) => void): Promise<Loaded> {
  const base = import.meta.env.BASE_URL + "model/";
  const expected = 1_750_000 + 520_000; // approximate bytes, only for the progress bar
  let got = 0;
  const tick = (n: number) => {
    got += n;
    onProgress(Math.min(got / expected, 0.98), "Loading the language model");
  };
  const [modelText, vocabText, testText, resultsText] = await Promise.all([
    fetchWithProgress(base + "charlm.json", tick),
    fetchWithProgress(base + "vocab.txt", tick),
    fetchWithProgress(base + "test.txt", () => {}),
    fetchWithProgress(base + "results.json", () => {}),
  ]);
  onProgress(0.99, "Building the word list");
  await new Promise((r) => setTimeout(r, 0));
  const lm = CharLM.load(JSON.parse(modelText) as SerializedModel);
  const words = new WordList(vocabText.split("\n").filter(Boolean));
  const pred = makePredictor(lm, words);
  const results = JSON.parse(resultsText) as Results;
  onProgress(1, "Ready");
  return {
    lm,
    words,
    pred,
    test: testText.split("\n").filter(Boolean),
    results,
    modelBytes: modelText.length,
    freqOrder: String(lm.meta.freqOrder ?? "").split(""),
  };
}
