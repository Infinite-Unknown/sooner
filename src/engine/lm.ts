// Character language model: interpolated Kneser-Ney over n-grams of characters.
// Trained from plain text in Node (scripts/train.ts), serialised to JSON, and
// loaded unchanged in the browser.

import { END, START, SYMBOLS } from "./text.ts";

const V = SYMBOLS.length;
const INDEX: Record<string, number> = Object.fromEntries(SYMBOLS.map((s, i) => [s, i]));

/** One context row: total count, number of distinct followers, and counts by symbol index. */
interface Row {
  total: number;
  types: number;
  counts: Map<number, number>;
}

export interface SerializedModel {
  kind: "char-kn";
  order: number;
  discounts: number[];
  symbols: string;
  /** tables[k] holds contexts of length k: "ctx" -> "i:c,i:c,..." */
  tables: Record<string, string>[];
  meta: Record<string, unknown>;
}

export class CharLM {
  readonly order: number;
  readonly discounts: number[];
  private tables: Map<string, Row>[];
  meta: Record<string, unknown> = {};
  private cache = new Map<string, Float64Array>();

  constructor(order: number, discounts: number[], tables: Map<string, Row>[]) {
    this.order = order;
    this.discounts = discounts;
    this.tables = tables;
  }

  /** Count n-grams in messages. Highest order keeps raw counts, lower orders keep continuation counts. */
  static train(messages: string[], order: number, discounts?: number[]): CharLM {
    const raw: Map<string, Map<number, number>>[] = [];
    for (let k = 0; k < order; k++) raw.push(new Map());
    const pad = START.repeat(order - 1);
    // Highest order: raw counts of (context of length order-1, symbol).
    for (const m of messages) {
      const s = pad + m + END;
      for (let i = order - 1; i < s.length; i++) {
        const ctx = s.slice(i - (order - 1), i);
        bump(raw[order - 1], ctx, INDEX[s[i]]);
      }
    }
    // Lower orders: continuation counts N1+(. ctx c), derived from the order above.
    for (let k = order - 2; k >= 0; k--) {
      for (const [ctx, row] of raw[k + 1]) {
        const shorter = ctx.slice(1);
        for (const sym of row.keys()) bump(raw[k], shorter, sym, 1);
      }
    }
    // Contexts made only of padding exist only at their own length; the continuation pass
    // above already covers them because every padded context shortens to a padded one.
    const tables = raw.map((t) => {
      const out = new Map<string, Row>();
      for (const [ctx, counts] of t) {
        let total = 0;
        for (const c of counts.values()) total += c;
        out.set(ctx, { total, types: counts.size, counts });
      }
      return out;
    });
    const d = discounts ?? estimateDiscounts(raw);
    return new CharLM(order, d, tables);
  }

  /** Probability of every symbol after `history` (already normalised text, may be ""). */
  dist(history: string): Float64Array {
    const pad = START.repeat(this.order - 1);
    const h = (pad + history).slice(-(this.order - 1));
    const hit = this.cache.get(h);
    if (hit) return hit;
    let p = new Float64Array(V).fill(1 / V);
    for (let k = 0; k < this.order; k++) {
      const ctx = h.slice(h.length - k);
      const row = this.tables[k].get(ctx);
      if (!row) continue;
      const D = this.discounts[k];
      const backoff = (D * row.types) / row.total;
      const next = new Float64Array(V);
      for (let i = 0; i < V; i++) next[i] = backoff * p[i];
      for (const [sym, c] of row.counts) next[sym] += Math.max(c - D, 0) / row.total;
      p = next;
    }
    if (this.cache.size > 50000) this.cache.clear();
    this.cache.set(h, p);
    return p;
  }

  prob(history: string, symbol: string): number {
    return this.dist(history)[INDEX[symbol]];
  }

  /** Average bits per symbol over messages, end symbol included. */
  bitsPerChar(messages: string[]): number {
    let bits = 0;
    let n = 0;
    for (const m of messages) {
      const s = m + END;
      for (let i = 0; i < s.length; i++) {
        bits -= Math.log2(this.prob(s.slice(0, i), s[i]));
        n++;
      }
    }
    return bits / n;
  }

  /** Top letters (and space) after history, most likely first. END is never returned. */
  topSymbols(history: string, k: number): string[] {
    const p = this.dist(history);
    const idx = [...p.keys()].filter((i) => SYMBOLS[i] !== END);
    idx.sort((a, b) => p[b] - p[a]);
    return idx.slice(0, k).map((i) => SYMBOLS[i]);
  }

  serialize(): SerializedModel {
    return {
      kind: "char-kn",
      order: this.order,
      discounts: this.discounts.map((d) => +d.toFixed(4)),
      symbols: SYMBOLS.join(""),
      tables: this.tables.map((t) => {
        const o: Record<string, string> = {};
        for (const [ctx, row] of t) {
          o[ctx] = [...row.counts].map(([s, c]) => `${s.toString(36)}:${c.toString(36)}`).join(",");
        }
        return o;
      }),
      meta: this.meta,
    };
  }

  static load(m: SerializedModel): CharLM {
    if (m.symbols !== SYMBOLS.join("")) throw new Error("Model symbol set does not match this build");
    const tables = m.tables.map((o) => {
      const t = new Map<string, Row>();
      for (const ctx of Object.keys(o)) {
        const counts = new Map<number, number>();
        let total = 0;
        for (const pair of o[ctx].split(",")) {
          const [s, c] = pair.split(":");
          const n = parseInt(c, 36);
          counts.set(parseInt(s, 36), n);
          total += n;
        }
        t.set(ctx, { total, types: counts.size, counts });
      }
      return t;
    });
    const lm = new CharLM(m.order, m.discounts, tables);
    lm.meta = m.meta ?? {};
    return lm;
  }

  /** Number of stored contexts, for the model card. */
  size(): { contexts: number; entries: number } {
    let contexts = 0;
    let entries = 0;
    for (const t of this.tables) {
      contexts += t.size;
      for (const r of t.values()) entries += r.counts.size;
    }
    return { contexts, entries };
  }
}

function bump(t: Map<string, Map<number, number>>, ctx: string, sym: number, by = 1) {
  let row = t.get(ctx);
  if (!row) t.set(ctx, (row = new Map()));
  row.set(sym, (row.get(sym) ?? 0) + by);
}

/** Standard KN discount estimate per order: D = n1 / (n1 + 2 n2). */
function estimateDiscounts(raw: Map<string, Map<number, number>>[]): number[] {
  return raw.map((t) => {
    let n1 = 0;
    let n2 = 0;
    for (const row of t.values())
      for (const c of row.values()) {
        if (c === 1) n1++;
        else if (c === 2) n2++;
      }
    const d = n1 + 2 * n2 > 0 ? n1 / (n1 + 2 * n2) : 0.5;
    return Math.min(Math.max(d, 0.05), 0.95);
  });
}
