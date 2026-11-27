// Evidence: rerun the held-out benchmark in this browser and show the model card.

import { boards } from "../engine/metrics.ts";
import { simulate } from "../engine/scan.ts";
import { icon } from "./icons.ts";
import type { Loaded } from "./model.ts";

const NAMES: Record<string, { title: string; sub: string }> = {
  alphabet: { title: "Alphabet board", sub: "fixed order, space first" },
  frequency: { title: "Frequency board", sub: "common letters in the cheapest cells" },
  "sooner-letters": { title: "Sooner, letters only", sub: "next-letter row above the alphabet grid" },
  sooner: { title: "Sooner", sub: "next-word and next-letter rows above the alphabet grid" },
};
const MAX = 6;

const f2 = (n: number) => n.toFixed(2);
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

export function mountEvidence(root: HTMLElement, m: Loaded) {
  const res = m.results;
  const test = res.sets.test;
  const comm2 = res.sets.comm2;
  const script = Object.fromEntries(test.boards.map((b) => [b.name, b]));
  const headline = 1 - script.sooner.steps / script.alphabet.steps;
  const meta = res.model.meta as Record<string, unknown>;

  root.innerHTML = `
    <div class="evidence">
      <div class="ev-head" data-enter>
        <h1>${test.messages} messages the model never saw.</h1>
        <p class="lede">The held-out split of the AAC communications corpus comes from people whose messages are not in the training split. A simulated user who never misses presses the switch at the right moment on each board. Lower is better: fewer highlight steps per character typed.</p>
        <div class="ev-run">
          <button type="button" class="primary" data-run>${icon("gauge")}<span>Run it in this browser</span></button>
          <p class="ev-status" data-status role="status">Bars show the numbers from the evaluation script. Run it to recompute them here.</p>
        </div>
      </div>

      <div class="bars" data-enter role="list">
        ${test.boards
          .map(
            (b) => `
          <div class="bar bar--${b.name}" role="listitem" data-bar="${b.name}">
            <div class="bar-label"><strong>${NAMES[b.name].title}</strong><span>${NAMES[b.name].sub}</span></div>
            <p class="bar-value"><span class="num" data-value>${f2(b.stepsPerChar)}</span><small>steps per character</small></p>
            <div class="bar-track"><span class="bar-fill" style="transform: scaleX(${b.stepsPerChar / MAX})"></span></div>
          </div>`,
          )
          .join("")}
        <div class="bars-axis" aria-hidden="true">${[0, 1, 2, 3, 4, 5, 6].map((t) => `<span style="left:${(t / MAX) * 100}%">${t}</span>`).join("")}</div>
      </div>

      <p class="ev-verdict" data-enter>On the held-out messages Sooner needs <strong>${pct(headline)} fewer</strong> switch steps than the alphabet board (${f2(script.alphabet.stepsPerChar)} to ${f2(script.sooner.stepsPerChar)} per character), and ${pct(1 - script.sooner.steps / script.frequency.steps)} fewer than a frequency-ordered board.</p>

      <div class="ev-grid">
        <section class="ev-block" data-enter>
          <h2>The model</h2>
          <dl class="facts">
            <div><dt>Type</dt><dd>Character ${res.model.order}-gram language model, interpolated Kneser-Ney smoothing</dd></div>
            <div><dt>Trained on</dt><dd>${Number(meta.trainMessages).toLocaleString()} messages (${Number(meta.trainChars).toLocaleString()} characters)</dd></div>
            <div><dt>Order chosen by</dt><dd>lowest bits per character on the development split (orders 3 to 8 tried)</dd></div>
            <div><dt>Size</dt><dd>${(m.modelBytes / 1024 / 1024).toFixed(1)} MB, ${res.model.contexts.toLocaleString()} contexts, loaded once, runs offline</dd></div>
            <div><dt>Held-out bits per character</dt><dd class="num">${f2(test.bitsPerChar)}</dd></div>
            <div><dt>Next letter is its first guess</dt><dd class="num">${pct(test.nextLetter.top1)} (top 3: ${pct(test.nextLetter.top3)})</dd></div>
            <div><dt>Word completion</dt><dd>best-first search over ${res.model.wordList.toLocaleString()} words, each scored by the same character model</dd></div>
          </dl>
        </section>

        <section class="ev-block" data-enter>
          <h2>All results</h2>
          <table class="results">
            <thead><tr><th scope="col">Board</th><th scope="col">Held-out<br /><small>${test.messages} messages</small></th>${comm2 ? `<th scope="col">COMM2<br /><small>${comm2.messages} messages</small></th>` : ""}</tr></thead>
            <tbody>
              ${test.boards
                .map(
                  (b, i) =>
                    `<tr class="${b.name === "sooner" ? "is-hl" : ""}"><th scope="row">${NAMES[b.name].title}</th><td class="num" data-cell="${b.name}">${f2(b.stepsPerChar)}</td>${comm2 ? `<td class="num">${f2(comm2.boards[i].stepsPerChar)}</td>` : ""}</tr>`,
                )
                .join("")}
            </tbody>
          </table>
          <p class="fine">Scan steps per character. COMM2 is a second, separately collected test set (Vertanen 2013). Its text is not shipped with this page; its numbers come from the evaluation script.</p>
        </section>

        <section class="ev-block" data-enter>
          <h2>What this does not show</h2>
          <ul class="limits">
            <li>It is a simulation of a user who never misses a highlight. Real people miss, and real speed depends on the person and their scan rate.</li>
            <li>Sooner has not been tested with switch users yet.</li>
            <li>${test.soonerNotBetter} of the ${test.messages} held-out messages took as many or more steps on Sooner as on the alphabet board: short, uncommon words pay for the prediction rows that are scanned first.</li>
            <li>English only. Training messages were written by crowd workers imagining they used AAC, not by AAC users.</li>
          </ul>
        </section>

        <section class="ev-block" data-enter>
          <h2>Data and credit</h2>
          <p>Training, development and held-out messages: the AAC communications corpus by Keith Vertanen and Per Ola Kristensson, "The Imagination of Crowds", EMNLP 2011, <a href="https://aactext.org/imagine/">aactext.org/imagine</a>, licensed CC BY 4.0. Text was lowercased and punctuation removed. Second test set: COMM2, Keith Vertanen, ASSETS 2013, CC BY-ND 3.0.</p>
        </section>
      </div>
    </div>`;

  const runBtn = root.querySelector<HTMLButtonElement>("[data-run]")!;
  const status = root.querySelector<HTMLElement>("[data-status]")!;

  runBtn.addEventListener("click", async () => {
    runBtn.disabled = true;
    root.classList.add("is-running");
    const cfgs = boards(m.freqOrder);
    const live: Record<string, number> = {};
    const t0 = performance.now();
    for (const cfg of cfgs) {
      const bar = root.querySelector<HTMLElement>(`[data-bar="${cfg.name}"]`)!;
      const fill = bar.querySelector<HTMLElement>(".bar-fill")!;
      const value = bar.querySelector<HTMLElement>("[data-value]")!;
      bar.classList.add("is-live");
      fill.style.transform = "scaleX(0)";
      let steps = 0;
      let chars = 0;
      const pred = cfg.wordSlots || cfg.letterSlots ? m.pred : null;
      for (let i = 0; i < m.test.length; i++) {
        const msg = m.test[i];
        steps += simulate(msg, cfg, pred).steps;
        chars += msg.length;
        if (i % 12 === 11 || i === m.test.length - 1) {
          const v = steps / chars;
          fill.style.transform = `scaleX(${v / MAX})`;
          value.textContent = f2(v);
          status.textContent = `${NAMES[cfg.name].title}: ${i + 1} of ${m.test.length} messages`;
          await new Promise((r) => requestAnimationFrame(r));
        }
      }
      live[cfg.name] = steps / chars;
      bar.classList.remove("is-live");
      bar.classList.add("is-checked");
    }
    const secs = ((performance.now() - t0) / 1000).toFixed(1);
    const same = cfgs.every((c) => f2(live[c.name]) === f2(script[c.name].stepsPerChar));
    status.innerHTML = same
      ? `${icon("check")}<span>Recomputed here in ${secs} s. Same numbers as the evaluation script.</span>`
      : `Recomputed here in ${secs} s. These differ from the evaluation script, so the shipped model and results are out of step.`;
    status.classList.toggle("is-ok", same);
    root.classList.remove("is-running");
    runBtn.disabled = false;
    runBtn.querySelector("span")!.textContent = "Run it again";
  });
}

