// Talk: the live one-switch keyboard.

import { ALPHA_GRID, apply, boardRows, simulate, type BoardConfig, type Item, type Row } from "../engine/scan.ts";
import { BoardView, itemLabel } from "./board.ts";
import { icon } from "./icons.ts";
import type { Loaded } from "./model.ts";

export const SOONER: BoardConfig = { name: "sooner", grid: ALPHA_GRID, wordSlots: 5, letterSlots: 5 };
export const PLAIN: BoardConfig = { name: "alphabet", grid: ALPHA_GRID, wordSlots: 0, letterSlots: 0 };

const SPEEDS = [
  { id: "slow", label: "Slow", ms: 1200 },
  { id: "medium", label: "Medium", ms: 800 },
  { id: "fast", label: "Fast", ms: 500 },
];

export interface TalkState {
  running: boolean;
  phase: "rows" | "items";
  row: number;
  item: number;
  rows: Row[];
  text: string;
  steps: number;
  intervalMs: number;
}

export function mountTalk(root: HTMLElement, m: Loaded) {
  root.innerHTML = `
    <div class="talk">
      <div class="message" data-enter>
        <p class="message-text" aria-live="polite" aria-atomic="true"><span class="typed"></span><span class="caret" aria-hidden="true"></span><span class="placeholder">Your message appears here</span></p>
        <div class="message-meta">
          <span class="meta-item"><span class="meta-num" data-steps>0</span> steps so far</span>
          <span class="meta-sep" data-plain-wrap aria-hidden="true" hidden></span>
          <span class="meta-item" data-plain-wrap hidden>a plain alphabet board needs <span class="meta-num" data-plain>0</span></span>
          <span class="meta-saved" data-saved hidden></span>
        </div>
      </div>
      <div class="talk-main">
        <div class="talk-board" data-enter></div>
        <aside class="talk-side" data-enter>
          <button class="switch" type="button" data-switch aria-describedby="switch-hint">
            <span class="switch-face">${icon("circle-dot")}<span>Switch</span></span>
            <kbd>Space</kbd>
          </button>
          <p class="hint" id="switch-hint" data-hint>Press <kbd>Space</kbd> to start. Then press it again when the highlight reaches what you want.</p>
          <div class="controls">
            <div class="seg" role="radiogroup" aria-label="Scan speed">
              ${SPEEDS.map((s) => `<button type="button" role="radio" data-speed="${s.id}" aria-checked="${s.id === "medium"}">${s.label}<small>${(s.ms / 1000).toFixed(1)} s</small></button>`).join("")}
            </div>
            <button type="button" class="ghost" data-pause>${icon("pause")}<span>Pause</span></button>
          </div>
          <div class="said" data-said-wrap hidden>
            <h3>Said</h3>
            <ol class="said-list" data-said></ol>
          </div>
        </aside>
      </div>
    </div>`;

  const board = new BoardView();
  root.querySelector(".talk-board")!.appendChild(board.el);
  const typedEl = root.querySelector<HTMLElement>(".typed")!;
  const textEl = root.querySelector<HTMLElement>(".message-text")!;
  const stepsEl = root.querySelector<HTMLElement>("[data-steps]")!;
  const plainEl = root.querySelector<HTMLElement>("[data-plain]")!;
  const savedEl = root.querySelector<HTMLElement>("[data-saved]")!;
  const hintEl = root.querySelector<HTMLElement>("[data-hint]")!;
  const pauseBtn = root.querySelector<HTMLButtonElement>("[data-pause]")!;
  const saidWrap = root.querySelector<HTMLElement>("[data-said-wrap]")!;
  const saidList = root.querySelector<HTMLElement>("[data-said]")!;

  const s: TalkState = {
    running: false,
    phase: "rows",
    row: 0,
    item: -1,
    rows: [],
    text: "",
    steps: 0,
    intervalMs: 800,
  };
  // ?scan=<ms> sets a custom scan interval (used by automated tests).
  const custom = Number(new URLSearchParams(location.search).get("scan"));
  if (custom >= 50 && custom <= 5000) s.intervalMs = custom;
  let timer = 0;
  let started = false;
  // Steps are counted like the evaluation: a selection at row r, item c costs (r + 1) + (c + 1).
  let spent = 0;
  let fresh = true; // the row-0 highlight right after a selection is not counted until scanning moves on

  function current(): number {
    if (fresh) return 0;
    return s.phase === "rows" ? s.row + 1 : s.row + 1 + s.item + 1;
  }

  function refreshRows() {
    s.rows = boardRows(SOONER, s.text, m.pred);
    board.setRows(s.rows);
  }

  function renderText(prev: string) {
    const t = s.text;
    if (t.startsWith(prev) && prev.length > 0 && t.length > prev.length) {
      const span = document.createElement("span");
      span.className = "new";
      span.textContent = t.slice(prev.length);
      typedEl.appendChild(span);
    } else {
      typedEl.textContent = t;
    }
    textEl.classList.toggle("is-empty", t.length === 0);
    const clean = t.trim();
    const plain = clean ? simulate(clean, PLAIN, null).steps : 0;
    const used = spent + current();
    s.steps = used;
    stepsEl.textContent = String(used);
    plainEl.textContent = String(plain);
    root.querySelectorAll<HTMLElement>("[data-plain-wrap]").forEach((e) => (e.hidden = !clean));
    if (clean && plain > used) {
      savedEl.hidden = false;
      savedEl.textContent = `${plain - used} fewer`;
    } else savedEl.hidden = true;
  }

  function show() {
    board.scan(s.row, s.phase === "items" ? s.item : -1);
    s.steps = spent + current();
    stepsEl.textContent = String(s.steps);
  }

  function schedule() {
    clearTimeout(timer);
    if (s.running) timer = window.setTimeout(advance, s.intervalMs);
  }

  function advance() {
    fresh = false;
    if (s.phase === "rows") {
      if (s.row + 1 >= s.rows.length) {
        spent += s.rows.length; // a full pass with no press
        s.row = 0;
      } else s.row++;
    } else {
      s.item++;
      if (s.item >= s.rows[s.row].items.length) {
        // one full pass through the row with no press: back to row scanning
        spent += s.row + 1 + s.rows[s.row].items.length;
        s.phase = "rows";
        s.row = 0;
        s.item = -1;
      }
    }
    show();
    schedule();
  }

  function select(it: Item) {
    const prev = s.text;
    if (it.kind === "speak") {
      speak();
      return;
    }
    s.text = apply(s.text, it);
    refreshRows();
    renderText(prev);
  }

  function speak() {
    const said = s.text.trim();
    if (!said) return;
    textEl.classList.add("is-speaking");
    const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
    const voices = synth?.getVoices() ?? [];
    if (synth && voices.length) {
      synth.cancel();
      synth.speak(new SpeechSynthesisUtterance(said));
    } else {
      hintEl.textContent = "This browser has no speech voice, so the message is shown, not spoken.";
    }
    const li = document.createElement("li");
    li.textContent = said;
    saidList.prepend(li);
    while (saidList.children.length > 4) saidList.lastElementChild?.remove();
    saidWrap.hidden = false;
    window.setTimeout(() => {
      textEl.classList.remove("is-speaking");
      s.text = "";
      spent = 0;
      fresh = true;
      refreshRows();
      renderText("");
      s.phase = "rows";
      s.row = 0;
      show();
    }, 1400);
  }

  function setRunning(on: boolean) {
    s.running = on;
    pauseBtn.innerHTML = on ? `${icon("pause")}<span>Pause</span>` : `${icon("play")}<span>Resume</span>`;
    pauseBtn.hidden = !started;
    root.classList.toggle("is-paused", !on);
    schedule();
  }

  /** One switch press. */
  function press() {
    if (!started) {
      started = true;
      hintEl.innerHTML = "Press <kbd>Space</kbd> when the highlight reaches what you want. <kbd>Esc</kbd> pauses.";
      s.phase = "rows";
      s.row = 0;
      s.item = -1;
      spent = 0;
      fresh = true;
      show();
      setRunning(true);
      return;
    }
    if (!s.running) {
      setRunning(true);
      return;
    }
    if (s.phase === "rows") {
      s.phase = "items";
      s.item = 0;
      fresh = false;
    } else {
      const it = s.rows[s.row].items[s.item];
      spent += current();
      board.press(s.row, s.item);
      announce(itemLabel(it));
      s.phase = "rows";
      s.row = 0;
      s.item = -1;
      fresh = true;
      select(it);
    }
    show();
    schedule();
  }

  const live = document.createElement("p");
  live.className = "sr-only";
  live.setAttribute("aria-live", "assertive");
  root.appendChild(live);
  function announce(t: string) {
    live.textContent = t;
  }

  root.querySelector("[data-switch]")!.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    press();
  });
  pauseBtn.addEventListener("click", () => setRunning(!s.running));
  root.querySelectorAll<HTMLButtonElement>("[data-speed]").forEach((b) =>
    b.addEventListener("click", () => {
      const sp = SPEEDS.find((x) => x.id === b.dataset.speed)!;
      s.intervalMs = sp.ms;
      root.querySelectorAll("[data-speed]").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
      schedule();
    }),
  );

  let active = false;
  window.addEventListener("keydown", (e) => {
    if (!active) return;
    if (e.target instanceof HTMLInputElement) return;
    if (e.code === "Space" || e.code === "Enter") {
      if (e.target instanceof HTMLButtonElement && e.code === "Enter") return;
      e.preventDefault();
      if (!e.repeat) press();
    } else if (e.code === "Escape" && started) {
      setRunning(!s.running);
    }
  });

  refreshRows();
  renderText("");
  pauseBtn.hidden = true;

  // Read-only hook for automated tests and the demo recorder.
  (window as unknown as { __talk: unknown }).__talk = {
    state: () => ({ ...s, rows: s.rows.map((r) => ({ id: r.id, items: r.items.map(itemLabel) })) }),
  };

  return {
    activate(on: boolean) {
      active = on;
      if (!on && s.running) setRunning(false);
    },
  };
}
