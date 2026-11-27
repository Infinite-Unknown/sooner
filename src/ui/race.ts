// Race: one sentence, two boards, one simulated switch clock. Every step on screen is
// a step the evaluation counts.

import { apply, boardRows, simulate, type BoardConfig, type Item, type Predictor, type Row } from "../engine/scan.ts";
import { normalize } from "../engine/text.ts";
import { BoardView } from "./board.ts";
import { icon } from "./icons.ts";
import type { Loaded } from "./model.ts";
import { PLAIN, SOONER } from "./talk.ts";

export const DEFAULT_SENTENCE = "i need pain medication my leg hurts a lot";
const REAL_STEP_S = 0.8;

interface Step {
  rows: Row[];
  row: number;
  item: number;
  /** Set on the last step of a selection: the item chosen and the text after it. */
  pick?: { item: Item; text: string };
}

function stepsFor(target: string, cfg: BoardConfig, pred: Predictor | null): Step[] {
  const sim = simulate(target, cfg, pred);
  const out: Step[] = [];
  let text = "";
  for (const sel of sim.trace) {
    const rows = boardRows(cfg, text, pred);
    for (let r = 0; r <= sel.row; r++) out.push({ rows, row: r, item: -1 });
    for (let c = 0; c <= sel.col; c++) out.push({ rows, row: sel.row, item: c });
    text = apply(text, sel.item);
    out[out.length - 1].pick = { item: sel.item, text };
  }
  return out;
}

function fmtTime(s: number): string {
  if (s < 60) return `${Math.round(s)} s`;
  const m = Math.floor(s / 60);
  const r = Math.round(s - m * 60);
  return `${m} min ${r.toString().padStart(2, "0")} s`;
}

class Lane {
  readonly el: HTMLElement;
  readonly board: BoardView;
  private textEl: HTMLElement;
  private countEl: HTMLElement;
  private barEl: HTMLElement;
  private doneEl: HTMLElement;
  steps: Step[] = [];
  i = 0;
  finished = false;

  constructor(kind: "plain" | "sooner", title: string, sub: string) {
    this.el = document.createElement("div");
    this.el.className = `lane lane--${kind}`;
    this.el.innerHTML = `
      <div class="lane-head">
        <div class="lane-title">
          <h2>${title}</h2>
          <p class="lane-sub">${sub}</p>
          <p class="lane-done" data-done hidden>${icon("flag")}<span></span></p>
        </div>
        <div class="lane-count"><span class="lane-num" data-count>0</span><span>steps</span></div>
      </div>
      <div class="lane-track"><span data-bar></span></div>
      <p class="lane-text"><span class="typed"></span><span class="caret" aria-hidden="true"></span></p>
      <div class="lane-board"></div>`;
    this.board = new BoardView(true);
    this.el.querySelector(".lane-board")!.appendChild(this.board.el);
    this.textEl = this.el.querySelector(".typed")!;
    this.countEl = this.el.querySelector("[data-count]")!;
    this.barEl = this.el.querySelector("[data-bar]")!;
    this.doneEl = this.el.querySelector("[data-done]")!;
  }

  load(steps: Step[], maxSteps: number, rows: Row[]) {
    this.steps = steps;
    this.i = 0;
    this.finished = false;
    this.maxSteps = maxSteps;
    this.board.setRows(rows);
    this.textEl.textContent = "";
    this.countEl.textContent = "0";
    this.barEl.style.transform = "scaleX(0)";
    this.doneEl.hidden = true;
    this.el.classList.remove("is-done");
    this.countEl.classList.remove("pulse");
  }
  private maxSteps = 1;
  private lastRows: Row[] | null = null;

  /** Show the next step. Returns false once finished. */
  tick(): boolean {
    if (this.finished) return false;
    const st = this.steps[this.i];
    if (st.rows !== this.lastRows) {
      this.board.setRows(st.rows);
      this.lastRows = st.rows;
    }
    this.board.scan(st.row, st.item);
    this.i++;
    this.countEl.textContent = String(this.i);
    this.barEl.style.transform = `scaleX(${this.i / this.maxSteps})`;
    if (st.pick) {
      this.board.press(st.row, st.item);
      const prev = this.textEl.textContent ?? "";
      const t = st.pick.text;
      if (t.startsWith(prev) && t.length > prev.length) {
        const span = document.createElement("span");
        span.className = "new";
        span.textContent = t.slice(prev.length);
        this.textEl.appendChild(span);
      } else this.textEl.textContent = t;
    }
    if (this.i >= this.steps.length) {
      this.finished = true;
      this.board.clearScan();
      this.doneEl.hidden = false;
      this.doneEl.querySelector("span")!.textContent = `Done in ${this.steps.length} steps`;
      this.el.classList.add("is-done");
      this.countEl.classList.add("pulse");
    }
    return !this.finished;
  }
}

export function mountRace(root: HTMLElement, m: Loaded) {
  const pool = m.test.filter((t) => t.length >= 24 && t.length <= 48);
  let poolIndex = -1;
  root.innerHTML = `
    <div class="race">
      <div class="race-head" data-enter>
        <h1>Same sentence. Same switch. <em>Count the steps.</em></h1>
        <p class="lede">Both boards type a held-out message on the same clock, one highlight step at a time. Every step shown is a step the evaluation counts.</p>
      </div>
      <div class="race-bar" data-enter>
        <p class="race-sentence"><span class="chip">Held-out message</span><q data-sentence></q></p>
        <div class="race-actions">
          <button type="button" class="primary" data-start>${icon("play")}<span>Start race</span></button>
          <button type="button" class="ghost" data-next>${icon("shuffle")}<span>Next sentence</span></button>
        </div>
      </div>
      <div class="lanes" data-enter></div>
      <div class="race-result" data-result hidden>
        <p class="race-verdict" data-verdict></p>
        <p class="race-time" data-time></p>
      </div>
      <form class="race-own" data-own>
        <label for="own">Race your own sentence</label>
        <div class="own-row">
          <input id="own" name="own" type="text" maxlength="80" autocomplete="off" placeholder="type a sentence, letters and spaces" />
          <button type="submit" class="ghost">${icon("play")}<span>Race it</span></button>
        </div>
        <p class="own-note" data-own-note>Letters, apostrophes and spaces are kept; everything else is removed.</p>
      </form>
    </div>`;

  const lanesEl = root.querySelector(".lanes")!;
  const plain = new Lane("plain", "Alphabet board", "Fixed order. One step per highlight.");
  const sooner = new Lane("sooner", "Sooner", "Same grid, with the model's next words and letters scanned first.");
  lanesEl.append(plain.el, sooner.el);
  const sentenceEl = root.querySelector<HTMLElement>("[data-sentence]")!;
  const startBtn = root.querySelector<HTMLButtonElement>("[data-start]")!;
  const resultEl = root.querySelector<HTMLElement>("[data-result]")!;
  const verdictEl = root.querySelector<HTMLElement>("[data-verdict]")!;
  const timeEl = root.querySelector<HTMLElement>("[data-time]")!;
  const ownNote = root.querySelector<HTMLElement>("[data-own-note]")!;

  let target = DEFAULT_SENTENCE;
  let raf = 0;
  let running = false;
  let tickMs = 70;

  function prepare(t: string) {
    target = t;
    stop();
    sentenceEl.textContent = t;
    const a = stepsFor(t, PLAIN, null);
    const b = stepsFor(t, SOONER, m.pred);
    const max = Math.max(a.length, b.length);
    plain.load(a, max, a[0].rows);
    sooner.load(b, max, b[0].rows);
    resultEl.hidden = true;
    startBtn.innerHTML = `${icon("play")}<span>Start race</span>`;
    root.classList.remove("is-racing");
  }

  function stop() {
    cancelAnimationFrame(raf);
    running = false;
    startBtn.disabled = false;
  }

  function finish() {
    stop();
    root.classList.remove("is-racing");
    const a = plain.steps.length;
    const b = sooner.steps.length;
    const pct = Math.round((1 - b / a) * 100);
    verdictEl.innerHTML =
      pct > 0
        ? `Sooner needed <strong>${b}</strong> steps, the alphabet board <strong>${a}</strong>: <strong>${pct}% fewer</strong> for this message.`
        : `On this message Sooner needed ${b} steps and the alphabet board ${a}. Short or unusual words can cost more on Sooner, because the prediction rows are scanned first.`;
    timeEl.textContent = `At a common scan speed of ${REAL_STEP_S} s per step, that is ${fmtTime(b * REAL_STEP_S)} instead of ${fmtTime(a * REAL_STEP_S)}.`;
    resultEl.hidden = false;
    startBtn.innerHTML = `${icon("rotate-ccw")}<span>Race again</span>`;
    startBtn.disabled = false;
  }

  function start() {
    if (plain.finished || plain.i > 0) prepare(target);
    running = true;
    root.classList.add("is-racing");
    startBtn.innerHTML = `${icon("play")}<span>Racing</span>`;
    startBtn.disabled = true;
    let last = performance.now();
    const loop = (now: number) => {
      if (!running) return;
      while (now - last >= tickMs) {
        last += tickMs;
        const a = plain.tick();
        const b = sooner.tick();
        if (!a && !b) {
          finish();
          return;
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }

  startBtn.addEventListener("click", () => {
    if (running) return;
    start();
  });
  root.querySelector("[data-next]")!.addEventListener("click", () => {
    poolIndex = (poolIndex + 1 + Math.floor(Math.random() * 7)) % pool.length;
    prepare(pool[poolIndex]);
  });
  root.querySelector<HTMLFormElement>("[data-own]")!.addEventListener("submit", (e) => {
    e.preventDefault();
    const input = root.querySelector<HTMLInputElement>("#own")!;
    const t = normalize(input.value);
    if (!t) {
      ownNote.textContent = "Type at least one letter to race.";
      ownNote.classList.add("is-error");
      return;
    }
    ownNote.classList.remove("is-error");
    ownNote.textContent = t === input.value.trim() ? "Racing your sentence." : `Racing it as: "${t}"`;
    prepare(t);
    start();
  });

  prepare(DEFAULT_SENTENCE);

  (window as unknown as { __race: unknown }).__race = {
    setTick: (ms: number) => (tickMs = ms),
    prepare,
    start,
    counts: () => ({ plain: plain.steps.length, sooner: sooner.steps.length, running }),
  };

  return {
    activate(on: boolean) {
      if (!on) stop();
    },
  };
}
