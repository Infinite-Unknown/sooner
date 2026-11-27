// Normalises the corpora into one message per line.
import { readFileSync, writeFileSync } from "node:fs";
import { lines, normalize } from "../src/engine/text.ts";

const A = "data/raw/aac_comm/aac_comm";
const read = (p: string) => readFileSync(p, "utf8");

for (const split of ["train", "dev", "test"]) {
  const out = lines(read(`${A}/sent_${split}_aac.txt`));
  writeFileSync(`data/${split}.txt`, out.join("\n") + "\n");
  console.log(`${split}: ${out.length} messages`);
}

// COMM2: id<TAB>text, digits already removed by the authors. Kept local (not redistributed).
const comm2 = read("data/raw/comm2/comm2/comm2_lower_nonum_nopunc.txt")
  .split(/\r?\n/)
  .map((l) => normalize(l.split("\t")[1] ?? ""))
  .filter(Boolean);
writeFileSync("data/comm2.txt", comm2.join("\n") + "\n");
console.log(`comm2: ${comm2.length} messages`);

// Word list for completion: the corpus vocabulary, limited to dictionary words.
const dict = new Set(lines(read(`${A}/american_words.txt`)));
const vocab = read(`${A}/vocab_aac_twitter.txt`)
  .split(/\r?\n/)
  .map((w) => w.trim().toLowerCase())
  .filter((w) => /^[a-z']+$/.test(w) && (dict.has(w) || w === "i" || w === "a"));
const uniq = [...new Set(vocab)];
writeFileSync("data/vocab.txt", uniq.join("\n") + "\n");
console.log(`vocab: ${uniq.length} words`);
