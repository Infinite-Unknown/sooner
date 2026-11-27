// Word completion: a best-first search through a trie of known words, scored by the
// character model. A word's score is P(rest of word + following space or end | text so far).

import type { CharLM } from "./lm.ts";
import { END, SPACE, SYMBOLS } from "./text.ts";

const IDX: Record<string, number> = Object.fromEntries(SYMBOLS.map((s, i) => [s, i]));

interface Node {
  kids: Map<string, Node>;
  word: boolean;
}

export class WordList {
  private root: Node = { kids: new Map(), word: false };
  readonly count: number;

  constructor(words: Iterable<string>) {
    let n = 0;
    for (const w of words) {
      if (!/^[a-z']+$/.test(w)) continue;
      let node = this.root;
      for (const ch of w) {
        let next = node.kids.get(ch);
        if (!next) node.kids.set(ch, (next = { kids: new Map(), word: false }));
        node = next;
      }
      if (!node.word) n++;
      node.word = true;
    }
    this.count = n;
  }

  private find(prefix: string): Node | null {
    let node: Node | undefined = this.root;
    for (const ch of prefix) {
      node = node.kids.get(ch);
      if (!node) return null;
    }
    return node;
  }

  /**
   * Most likely completions of the word being typed at the end of `text`.
   * Returns whole words (not suffixes). Words equal to the typed prefix are skipped.
   */
  complete(lm: CharLM, text: string, k: number, maxExpand = 4000): string[] {
    const cut = text.lastIndexOf(SPACE) + 1;
    const before = text.slice(0, cut);
    const prefix = text.slice(cut);
    const start = this.find(prefix);
    if (!start) return [];
    // Frontier items: partial words (node) or finished words (done = true).
    const heap = new MaxHeap<{ node: Node | null; word: string; lp: number; done: boolean }>((x) => x.lp);
    heap.push({ node: start, word: prefix, lp: 0, done: false });
    const out: string[] = [];
    let expanded = 0;
    while (heap.size > 0 && out.length < k && expanded < maxExpand) {
      const item = heap.pop()!;
      if (item.done) {
        if (item.word !== prefix) out.push(item.word);
        continue;
      }
      expanded++;
      const node = item.node!;
      const p = lm.dist(before + item.word);
      if (node.word) {
        const pEnd = p[IDX[SPACE]] + p[IDX[END]];
        heap.push({ node: null, word: item.word, lp: item.lp + Math.log(pEnd), done: true });
      }
      for (const [ch, kid] of node.kids) {
        heap.push({ node: kid, word: item.word + ch, lp: item.lp + Math.log(p[IDX[ch]]), done: false });
      }
    }
    return out;
  }
}

class MaxHeap<T> {
  private a: T[] = [];
  private key: (x: T) => number;
  constructor(key: (x: T) => number) {
    this.key = key;
  }
  get size() {
    return this.a.length;
  }
  push(x: T) {
    const a = this.a;
    a.push(x);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.key(a[p]) >= this.key(a[i])) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop(): T | undefined {
    const a = this.a;
    if (a.length === 0) return undefined;
    const top = a[0];
    const last = a.pop()!;
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && this.key(a[l]) > this.key(a[m])) m = l;
        if (r < a.length && this.key(a[r]) > this.key(a[m])) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}
