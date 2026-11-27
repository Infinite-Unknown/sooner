# Sooner

**A one-switch keyboard that guesses ahead.** A small language model, running in your browser, puts the likely next words and letters in two rows that are scanned first. On 566 held-out messages a simulated switch user needs **64% fewer switch steps** than on a plain alphabet board (5.36 to 1.93 steps per character).

![The Race view: the same held-out sentence typed on an alphabet board (208 steps) and on Sooner (45 steps)](assets/screenshots/desktop-race-done.png)

## The problem

Many people with ALS / MND, cerebral palsy or locked-in syndrome type with a single switch: a button, a head switch, a sip-and-puff tube, a blink sensor. The keyboard is a grid. A highlight steps through the rows; the person presses when it reaches the right row, then the highlight steps through that row and they press again on the letter. Every letter costs several steps, and each step is typically most of a second, so a short sentence can take minutes.

## What Sooner does

- **Talk.** A working scanning keyboard. Press Space (or tap the big Switch button) to start, and again when the highlight reaches what you want. Two prediction rows sit above a fixed alphabet grid: *Next words* (five whole-word completions) and *Next letters* (the five most likely next characters, including space). The alphabet grid never rearranges, so nothing a person has learnt moves. Speak hands the message to the browser's speech voice and keeps it in a short "Said" list. Three scan speeds (1.2 s, 0.8 s, 0.5 s), pause with Esc.
- **Race.** One held-out sentence, two boards, one simulated switch clock: the plain alphabet board against Sooner, step counters side by side. *Next sentence* draws another message from the test set, and you can race your own sentence. The animation is the exact step sequence the evaluation counts.
- **Evidence.** Reruns the whole held-out benchmark in your browser (about 3 seconds) and checks that it matches the evaluation script, then shows the model card, all results and the limits.

Everything runs on the device. Nothing typed is sent anywhere, and once the page has loaded it needs no network connection.

## Results

Simulated error-free user, row-column scanning. A selection at row *r*, item *c* (both counted from 1) costs *r + c* highlight steps. Lower is better.

| Board | Held-out test (566 messages, 12,194 characters) | COMM2 (1,471 messages, separate collection) |
|---|---|---|
| Alphabet board (space first, a-z) | 5.36 steps per character | 5.34 |
| Frequency-ordered board | 4.37 | 4.35 |
| Sooner, next-letter row only | 2.88 | 3.08 |
| **Sooner, next-word and next-letter rows** | **1.93** | **2.27** |

- Sooner vs the alphabet board: **64.0% fewer steps** on the held-out test split, 57.6% fewer on COMM2.
- Sooner vs a frequency-ordered board: 55.7% fewer (test), 47.9% fewer (COMM2).
- Language model on the test split: 1.61 bits per character; the next character is the model's first guess 67.5% of the time (top 3: 84.2%).
- 4 of the 566 test messages take as many or more steps on Sooner than on the alphabet board (for example "pen": 22 vs 21). Short, uncommon words pay for the prediction rows that are scanned first.

All choices were made on the development split only: the n-gram order (3 to 8 tried, lowest bits per character), and the number of slots (3 to 6 words, 0 to 6 letters were tried; more slots kept helping slightly on dev, and five of each was chosen for screen space).

## How it works

1. **Data.** The AAC communications corpus (Vertanen and Kristensson 2011): short messages written by crowd workers imagining they use a scanning AAC device, split by worker into train (5,019), development (557) and test (566 non-empty lines). Text is lowercased; letters, apostrophes and spaces are kept.
2. **Model.** A character 8-gram language model with interpolated Kneser-Ney smoothing, written from scratch in TypeScript (`src/engine/lm.ts`). Trained in Node in under a second, serialised to 1.7 MB of JSON, loaded unchanged in the browser.
3. **Word completion.** A best-first search over a trie of 62,760 dictionary words (`src/engine/words.ts`). Each word is scored by the same character model: P(rest of the word + the following space | everything typed so far).
4. **Scanning.** One pure function (`src/engine/scan.ts`) builds the rows, applies a selection and simulates the ideal user. The evaluation script, the Race view and the live keyboard all use it, and an end-to-end test checks that typing a message with real key presses costs exactly the simulated number of steps.

## Run it

Requirements: Node 22.18 or newer (the scripts are TypeScript run directly by Node).

```bash
npm install
npm run dev          # http://localhost:5461
```

Rebuild the model and the numbers from the original data:

```bash
npm run data         # downloads the corpora from aactext.org into data/raw and normalises them
npm run train        # trains the character model, picks the order on dev, writes public/model/
npm run eval         # prints every metric for dev, test and COMM2, writes public/model/results.json
```

Tests and production build:

```bash
npm test             # engine unit tests
npx playwright install chromium   # once, if no Playwright browser is installed
npm run test:e2e     # builds, serves and drives the app: types with Space, races, reruns the benchmark
npm run build        # static site in dist/, can be served from any static host
```

No API keys, accounts or servers are needed.

## Tech

TypeScript, Vite, no UI framework. Character n-gram model and word search written from scratch. Playwright for end-to-end tests. Atkinson Hyperlegible Next (designed by the Braille Institute for low-vision readers) via Fontsource. Lucide icons. Web Speech API for Speak.

## Limits

- The numbers come from a **simulation of a user who never misses a highlight**. Real people miss, and real speed depends on the person and their scan rate.
- **Sooner has not been tested with switch users.** That is the next step, together with a therapist.
- English only. The training messages were written by crowd workers imagining they used AAC, not by AAC users.
- The model does not learn from the user's own messages yet.
- The Speak button relies on the browser's built-in speech voices.

## Data and credits

- AAC communications corpus: Keith Vertanen and Per Ola Kristensson, "The Imagination of Crowds: Conversational AAC Language Modeling using Crowdsourcing and Large Data Sources", EMNLP 2011. https://aactext.org/imagine/ Licensed CC BY 4.0. This repo includes lowercased, punctuation-stripped copies of the train, development and test splits (`data/`) and a filtered copy of the corpus vocabulary (`data/vocab.txt`, `public/model/vocab.txt`).
- COMM2 test set: Keith Vertanen, "A Collection of Conversational AAC-like Communications", ASSETS 2013. https://aactext.org/comm2/ Licensed CC BY-ND 3.0. Used only for evaluation; not redistributed here (`npm run data` downloads it).
- Atkinson Hyperlegible Next: SIL Open Font License. Lucide icons: ISC License.

## Licence

Code: MIT (see `LICENSE`). Data files keep their own licences listed above.
