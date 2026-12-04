// The Big Check: the screens.
//
// This section behaves like the real test, which means it behaves UNLIKE her lessons:
// four choices, one tap, no sounding-out help, no second go, and nothing comes back.
// Nothing is revealed until the end of the run. The real test moves on and never
// returns, so this does too.
//
// Her progress lives on `profile.check`, which is already saved, so the storage layer
// is untouched. The reading ladder, the 99 stories and the maths ladder are not
// imported here and are not affected by anything in this file.

import * as CE from "./check-engine.js";
import * as K from "./check-content.js";
import { state, today, show, screen, save, dayLog, say } from "./state.js";
import { el, p, h, btn, card, mount, shuffle } from "./ui.js";

const STOP = "__stop__";

// The real test reads maths questions and answer choices aloud for first graders, so
// that it measures maths and not reading. It does NOT read comprehension passages
// aloud. Only the number questions get a read-it-to-me button, for the same reason.
const ALOUD = ["numbers"];

/** What she just did, held between the run and the finish screen. */
let lastRun = { answers: [], mock: false };

function checkState() {
  const prof = state.profile;
  if (!prof.check) prof.check = { runs: 0, items: {} };
  if (!prof.check.items) prof.check.items = {};
  return prof.check;
}

// ---------- the door ----------

screen("checkIntro", () => {
  const chk = checkState();
  const counts = CE.domainCounts(K.ITEMS, chk.items);
  const done = Object.values(counts).reduce((a, c) => a + c.known, 0);

  mount([
    card([
      h(1, "The Big Check"),
      p("", "This one is not like your lessons. You get four answers to pick from, and you tap one."),
      p("", "Nobody helps you, and you do not get a second go. That is how the real test works."),
      p("muted", "I will tell you how you did at the end."),
    ]),
    card([
      p("small muted nums", done + " of " + K.ITEMS.length + " questions right so far"),
      btn("Start", () => show("check", { mock: false }), "primary big"),
      btn("The big one, all mixed up", () => show("check", { mock: true })),
      btn("Not now", () => show("home"), "quiet"),
    ]),
  ]);
});

// ---------- one question ----------

function askCheckItem(item, nth, outOf, runNo) {
  return new Promise((resolve) => {
    // Seeded with the run as well as the question, so the right answer does not sit in
    // the same place every time she meets it. Stable within a run, different next time.
    const buttons = shuffle(item.choices, item.id + ":" + runNo).map((choice) => {
      const b = btn(choice, () => resolve(choice), "big");
      b.style.minWidth = "88px";
      return b;
    });
    mount([card([
      p("small muted center", nth + " of " + outOf),
      item.passage ? h(3, item.passage.title) : null,
      item.passage ? el("p", { class: "reading", text: item.passage.text }) : null,
      el("p", { class: "reading center", text: item.ask }),
      el("div", { class: "row", style: "justify-content:center;flex-wrap:wrap" }, buttons),
      // No "say it again" on a reading question, and no help button anywhere: the real
      // test gives neither.
      ALOUD.includes(item.domain) ? btn("Read it to me", () => say(item.ask), "quiet") : null,
      btn("Stop for now", () => resolve(STOP), "quiet"),
    ])]);
  });
}

// ---------- the run ----------

async function runCheck({ mock = false } = {}) {
  const chk = checkState();
  // Counted when the run OPENS, the same way `profile.lessons` already counts a lesson,
  // so closing the app part-way does not hand her the identical run next time.
  chk.runs = (chk.runs || 0) + 1;
  const runNo = chk.runs;
  await save({ profile: true });

  const items = (mock ? CE.buildMockRun : CE.buildRun)({
    items: K.ITEMS, itemState: chk.items, runNo,
    seed: today() + (mock ? ":mock" : "") + ":" + runNo,
    size: mock ? CE.MOCK_SIZE : CE.RUN_SIZE,
  });

  lastRun = { answers: [], mock };
  if (!items.length) { show("checkFinish"); return; }

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const picked = await askCheckItem(item, i + 1, items.length, runNo);
    if (picked === STOP) break;
    const correct = picked === item.answer;
    lastRun.answers.push({ item, correct, picked });
    // Saved before the next question, so closing the app mid-run keeps what she did.
    chk.items[item.id] = CE.applyAnswer(chk.items[item.id], correct, runNo);
    const log = dayLog();
    log.checkAnswered = (log.checkAnswered || 0) + 1;
    await save({ profile: true, day: true });
  }
  show("checkFinish");
}

screen("check", (params) => runCheck(params).catch(async (err) => {
  mount([card([
    h(2, "Something went wrong"),
    p("", "That is my fault, not yours. Everything you answered is saved."),
    btn("Back", () => show("home"), "primary big"),
  ])]);
  throw err;
}));

// ---------- how she did ----------

screen("checkFinish", () => {
  const { answers, mock } = lastRun;
  const score = CE.scoreRun(answers);
  const wrong = answers.filter((a) => !a.correct).slice(0, 5);

  if (!score.total) {
    mount([card([
      h(2, "Nothing to check yet"),
      p("", "Come back soon."),
      btn("Back", () => show("home"), "primary big"),
    ])]);
    return;
  }

  const lines = Object.keys(score.byDomain)
    .sort((a, b) => (K.domainName(a) < K.domainName(b) ? -1 : 1))
    .map((d) =>
    p("small muted nums", K.domainName(d) + ": " + score.byDomain[d].right + " of " + score.byDomain[d].total));

  mount([
    card([
      h(1, score.right === score.total ? "Every single one!" : "All done"),
      p("nums", "You got " + score.right + " right out of " + score.total + "."),
      mock ? p("muted", "That was the big mixed one.") : null,
    ]),
    card([h(2, "How each part went"), ...lines]),
    wrong.length ? card([
      h(2, wrong.length === 1 ? "Let us look at this one" : "Let us look at these"),
      ...wrong.flatMap((a) => [
        el("p", { class: "reading", text: a.item.ask }),
        p("small muted", "The answer is: " + a.item.answer),
      ]),
    ]) : null,
    card([
      btn("Go again", () => show("check", { mock: false }), "primary big"),
      btn("Back", () => show("home")),
    ]),
  ]);
});
