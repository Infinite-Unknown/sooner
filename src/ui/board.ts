// Renders a scanning board and its highlight. Rows are keyed by id so the fixed grid
// keeps its DOM while the prediction rows change.

import type { Item, Row } from "../engine/scan.ts";
import { icon } from "./icons.ts";

export function itemLabel(it: Item): string {
  switch (it.kind) {
    case "word":
      return it.word;
    case "char":
    case "letter":
      return it.ch === " " ? "space" : it.ch;
    case "del":
      return "delete";
    case "speak":
      return "speak";
  }
}

function itemHtml(it: Item): string {
  switch (it.kind) {
    case "word":
      return `<span class="cell-word">${it.word}</span>`;
    case "char":
    case "letter":
      return it.ch === " "
        ? `<span class="cell-space">space</span>`
        : `<span class="cell-glyph">${it.ch}</span>`;
    case "del":
      return `${icon("delete")}<span class="cell-cap">delete</span>`;
    case "speak":
      return `${icon("volume-2")}<span class="cell-cap">speak</span>`;
  }
}

const ROW_LABEL: Record<string, string> = { words: "Next words", letters: "Next letters" };

export class BoardView {
  readonly el: HTMLElement;
  private rowEls = new Map<string, { el: HTMLElement; sig: string }>();
  private rows: Row[] = [];
  private scanRow = -1;
  private scanItem = -1;

  constructor(compact = false) {
    this.el = document.createElement("div");
    this.el.className = "board" + (compact ? " board--compact" : "");
    this.el.setAttribute("role", "grid");
    this.el.setAttribute("aria-label", "Scanning keyboard");
  }

  setRows(rows: Row[]) {
    this.rows = rows;
    const keep = new Set(rows.map((r) => r.id));
    for (const [id, v] of this.rowEls)
      if (!keep.has(id)) {
        v.el.remove();
        this.rowEls.delete(id);
      }
    let prev: HTMLElement | null = null;
    for (const row of rows) {
      const sig = row.items.map(itemLabel).join("|");
      let entry = this.rowEls.get(row.id);
      if (!entry) {
        const el = document.createElement("div");
        el.className = "row" + (row.id === "words" || row.id === "letters" ? ` row--pred row--${row.id}` : "");
        el.setAttribute("role", "row");
        el.dataset.row = row.id;
        entry = { el, sig: "" };
        this.rowEls.set(row.id, entry);
      }
      if (entry.sig !== sig) {
        const label = ROW_LABEL[row.id];
        entry.el.innerHTML =
          (label ? `<span class="row-label">${label}</span>` : "") +
          `<div class="row-cells">` +
          row.items
            .map(
              (it, c) =>
                `<div class="cell cell--${it.kind}" role="gridcell" data-col="${c}" aria-label="${itemLabel(it)}">${itemHtml(it)}</div>`,
            )
            .join("") +
          `</div>`;
        if (entry.sig && label) {
          entry.el.classList.remove("swap");
          void entry.el.offsetWidth;
          entry.el.classList.add("swap");
        }
        entry.sig = sig;
      }
      // keep DOM order equal to rows order
      const want: ChildNode | null = prev ? prev.nextSibling : this.el.firstChild;
      if (want !== entry.el) this.el.insertBefore(entry.el, want);
      prev = entry.el;
    }
    this.el.classList.toggle("board--nolabels", !rows.some((r) => r.id === "words" || r.id === "letters"));
    this.scanRow = -1;
    this.scanItem = -1;
    this.paint();
  }

  /** Highlight a whole row (item = -1) or one item of a row. */
  scan(row: number, item = -1) {
    this.scanRow = row;
    this.scanItem = item;
    this.paint();
  }

  clearScan() {
    this.scan(-1, -1);
  }

  /** Brief press feedback on the chosen cell. */
  press(row: number, item: number) {
    const cell = this.cell(row, item);
    if (!cell) return;
    cell.classList.remove("pressed");
    void cell.offsetWidth;
    cell.classList.add("pressed");
  }

  cell(row: number, item: number): HTMLElement | null {
    const r = this.rows[row];
    if (!r) return null;
    return this.rowEls.get(r.id)?.el.querySelector<HTMLElement>(`[data-col="${item}"]`) ?? null;
  }

  rowEl(row: number): HTMLElement | null {
    const r = this.rows[row];
    return r ? (this.rowEls.get(r.id)?.el ?? null) : null;
  }

  private paint() {
    this.rows.forEach((r, i) => {
      const el = this.rowEls.get(r.id)!.el;
      const active = i === this.scanRow;
      el.classList.toggle("is-scan", active && this.scanItem < 0);
      el.classList.toggle("is-open", active && this.scanItem >= 0);
      el.querySelectorAll<HTMLElement>(".cell").forEach((cell, c) => {
        cell.classList.toggle("is-scan", active && c === this.scanItem);
      });
    });
  }
}
