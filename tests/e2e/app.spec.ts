import { expect, test, type Page } from "@playwright/test";

type TalkState = {
  phase: "rows" | "items";
  row: number;
  item: number;
  rows: { id: string; items: string[] }[];
  text: string;
  steps: number;
};
const state = (page: Page) => page.evaluate(() => (window as any).__talk.state() as TalkState);

/** Same choice as the simulated user: the target word if offered, else the cheapest cell with the next character. */
function choose(s: TalkState, target: string): [number, number] {
  const text = s.text;
  const start = text.lastIndexOf(" ") + 1;
  let end = target.indexOf(" ", start);
  if (end < 0) end = target.length;
  const want = target.slice(start, end);
  const w = s.rows.findIndex((r) => r.id === "words");
  if (w >= 0 && text.length < end) {
    const c = s.rows[w].items.indexOf(want);
    if (c >= 0) return [w, c];
  }
  const next = target[text.length] === " " ? "space" : target[text.length];
  let best: [number, number] = [-1, -1];
  s.rows.forEach((r, ri) => {
    if (r.id === "words") return;
    const c = r.items.indexOf(next);
    if (c >= 0 && (best[0] < 0 || ri + c < best[0] + best[1])) best = [ri, c];
  });
  return best;
}

test("types a held-out message with one key, then speaks it", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Keep the test silent: utterances still go through the browser's speech engine, at volume 0.
  await page.addInitScript(() => {
    const w = window as any;
    w.__spoken = [];
    const speak = speechSynthesis.speak.bind(speechSynthesis);
    speechSynthesis.speak = (u: SpeechSynthesisUtterance) => {
      u.volume = 0;
      u.addEventListener("end", () => w.__spoken.push(u.text));
      speak(u);
    };
  });
  await page.goto("./?scan=90#talk");
  await page.waitForSelector("html[data-ready=true]");
  const target = "i need pain medication";
  await page.keyboard.press("Space"); // start scanning
  let presses = 0;
  for (let guard = 0; guard < 4000; guard++) {
    const s = await state(page);
    if (s.text.trimEnd() === target) break;
    const [r, c] = choose(s, target);
    expect(r, `no way to type next char at "${s.text}"`).toBeGreaterThanOrEqual(0);
    if ((s.phase === "rows" && s.row === r) || (s.phase === "items" && s.row === r && s.item === c)) {
      await page.keyboard.press("Space");
      presses++;
    }
    await page.waitForTimeout(10);
  }
  await expect(page.locator("#view-talk .typed")).toHaveText(/^i need pain medication ?$/);
  const s = await state(page);
  // The live keyboard used exactly as many steps as the evaluation's simulation of this message.
  const simulated = await page.evaluate((t) => (window as any).__race.prepare(t) ?? (window as any).__race.counts().sooner, target);
  expect(s.steps).toBe(simulated);
  expect(presses).toBeGreaterThan(0);
  // Fewer steps than the plain alphabet board needs for the same text.
  const plain = Number(await page.locator("[data-plain]").textContent());
  expect(s.steps).toBeLessThan(plain);
  // Now select speak (last cell of the last grid row) with the same switch.
  for (let guard = 0; guard < 4000; guard++) {
    const st = await state(page);
    const r = st.rows.length - 1;
    const c = st.rows[r].items.indexOf("speak");
    if ((st.phase === "rows" && st.row === r) || (st.phase === "items" && st.row === r && st.item === c)) {
      await page.keyboard.press("Space");
      if (st.phase === "items") break;
    }
    await page.waitForTimeout(10);
  }
  await expect(page.locator("[data-said] li").first()).toHaveText(target);
  // The speech engine received the message and finished speaking it.
  await expect.poll(() => page.evaluate(() => (window as any).__spoken), { timeout: 15_000 }).toEqual([target]);
  await expect(page.locator("#view-talk .message-text")).toHaveClass(/is-empty/, { timeout: 5000 });
  expect(errors).toEqual([]);
});

test("race finishes and Sooner uses fewer steps on the default sentence", async ({ page }) => {
  await page.goto("./#race");
  await page.waitForSelector("html[data-ready=true]");
  await page.evaluate(() => (window as any).__race.setTick(5));
  await page.click("[data-start]");
  await expect(page.locator("[data-verdict]")).toContainText("fewer", { timeout: 30_000 });
  const c = await page.evaluate(() => (window as any).__race.counts());
  expect(c.sooner).toBeLessThan(c.plain);
});

test("evidence rerun in the browser matches the evaluation script", async ({ page }) => {
  await page.goto("./#evidence");
  await page.waitForSelector("html[data-ready=true]");
  await page.click("[data-run]");
  await expect(page.locator(".ev-status.is-ok")).toContainText("Same numbers", { timeout: 60_000 });
});

test("own sentence: empty input shows an error", async ({ page }) => {
  await page.goto("./#race");
  await page.waitForSelector("html[data-ready=true]");
  await page.fill("#own", "123 !!");
  await page.click(".race-own button");
  await expect(page.locator("[data-own-note]")).toHaveText("Type at least one letter to race.");
});

test("Esc pauses and resumes scanning", async ({ page }) => {
  await page.goto("./?scan=120#talk");
  await page.waitForSelector("html[data-ready=true]");
  await page.keyboard.press("Space");
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-pause]")).toHaveText("Resume");
  const a = await state(page);
  await page.waitForTimeout(600);
  const b = await state(page);
  expect(b.steps).toBe(a.steps); // nothing moves while paused
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-pause]")).toHaveText("Pause");
});

test("once loaded, the app keeps working with no network", async ({ page, context }) => {
  await page.goto("./#race");
  await page.waitForSelector("html[data-ready=true]");
  await context.setOffline(true);
  await page.evaluate(() => (window as any).__race.setTick(5));
  await page.click("[data-next]");
  await page.click("[data-start]");
  await expect(page.locator("[data-verdict]")).toBeVisible({ timeout: 30_000 });
  await page.click('[data-tab="evidence"]');
  await page.click("[data-run]");
  await expect(page.locator(".ev-status.is-ok")).toBeVisible({ timeout: 60_000 });
  await context.setOffline(false);
});
