// Text normalisation shared by training, evaluation and the keyboard.
// The keyboard types lowercase letters, apostrophe and space. Everything
// else is removed (hyphen and slash become a space), and runs of spaces collapse.

export const LETTERS = "abcdefghijklmnopqrstuvwxyz'";
export const SPACE = " ";
/** End-of-message symbol. Modelled by the language model, never typed. */
export const END = "\n";
/** Padding used before the first character of a message. */
export const START = "^";
/** Every symbol the model predicts. */
export const SYMBOLS = (LETTERS + SPACE + END).split("");

export function normalize(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[‘’`]/g, "'")
    .replace(/[-/_]/g, " ")
    .replace(/[^a-z' ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function lines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map(normalize)
    .filter((s) => s.length > 0);
}
