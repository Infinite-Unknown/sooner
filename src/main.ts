import "@fontsource/atkinson-hyperlegible-next/400.css";
import "@fontsource/atkinson-hyperlegible-next/600.css";
import "@fontsource/atkinson-hyperlegible-next/800.css";
import "./styles.css";
import { mountEvidence } from "./ui/evidence.ts";
import { loadAll } from "./ui/model.ts";
import { mountRace } from "./ui/race.ts";
import { mountTalk } from "./ui/talk.ts";

type View = "talk" | "race" | "evidence";
const VIEWS: View[] = ["talk", "race", "evidence"];

const loading = document.getElementById("loading")!;
const fill = document.getElementById("loading-fill")!;
const label = document.getElementById("loading-text")!;

async function boot() {
  let m;
  try {
    m = await loadAll((f, text) => {
      fill.style.transform = `scaleX(${f})`;
      label.textContent = text;
    });
  } catch (err) {
    loading.classList.add("is-error");
    label.textContent = `The model could not be loaded: ${(err as Error).message}. Reload the page to try again.`;
    return;
  }

  const talk = mountTalk(document.getElementById("view-talk")!, m);
  const race = mountRace(document.getElementById("view-race")!, m);
  mountEvidence(document.getElementById("view-evidence")!, m);

  const show = () => {
    const v = (location.hash.slice(1) as View) || "talk";
    const view = VIEWS.includes(v) ? v : "talk";
    for (const id of VIEWS) {
      const el = document.getElementById(`view-${id}`)!;
      const on = id === view;
      el.hidden = !on;
      if (on) {
        el.classList.remove("entering");
        void el.offsetWidth;
        el.classList.add("entering");
      }
    }
    document.querySelectorAll<HTMLElement>("[data-tab]").forEach((t) => {
      t.setAttribute("aria-selected", String(t.dataset.tab === view));
    });
    talk.activate(view === "talk");
    race.activate(view === "race");
  };
  window.addEventListener("hashchange", show);
  loading.classList.add("is-done");
  window.setTimeout(() => loading.remove(), 400);
  show();
  document.documentElement.dataset.ready = "true";
}

boot();
