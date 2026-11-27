// Glue between the character model, the word list and the scanning board.

import type { CharLM } from "./lm.ts";
import type { Predictor } from "./scan.ts";
import type { WordList } from "./words.ts";

export function makePredictor(lm: CharLM, words: WordList): Predictor {
  return {
    words: (text, k) => words.complete(lm, text, k),
    letters: (text, k) => {
      // A space right at the start or after a space does nothing, so it is never offered there.
      const atBoundary = text === "" || text.endsWith(" ");
      return lm.topSymbols(text, k + 1).filter((s) => !(atBoundary && s === " ")).slice(0, k);
    },
  };
}
