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
import { el, div, p, h, btn, card, mount, bar, shuffle } from "./ui.js";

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
  // Added after the first version shipped, so her existing progress has no log.
  if (!Array.isArray(prof.check.log)) prof.check.log = [];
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

function askCheckItem(item, nth, outOf, shown) {
  return new Promise((resolve) => {
    const buttons = shown.map((choice) => {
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
  // Kept whole, so a grown-up can go over this run with her afterwards.
  let record = CE.newRunRecord({ no: runNo, day: today(), mock });
  if (!items.length) { show("checkFinish"); return; }

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    // Seeded with the run as well as the question, so the right answer does not sit in
    // the same place every time she meets it. Stable within a run, different next time.
    const shown = shuffle(item.choices, item.id + ":" + runNo);
    const picked = await askCheckItem(item, i + 1, items.length, shown);
    if (picked === STOP) break;
    const correct = picked === item.answer;
    lastRun.answers.push({ item, correct, picked });
    // Saved before the next question, so closing the app mid-run keeps what she did.
    chk.items[item.id] = CE.applyAnswer(chk.items[item.id], correct, runNo);
    record = CE.noteAnswer(record, { ...item, choices: shown }, picked);
    chk.log = CE.saveRunRecord(chk.log, record);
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

// ---------- what a grown-up sees afterwards ----------
//
// Her finish screen is hers: a score, and a gentle look at a few she missed. It never
// shows what she picked. This is the other half, behind the grown-up code, where the
// whole thing is laid out to go over with her: every run, every question, her answer
// next to the right one, and the ones she keeps missing gathered at the top.

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function prettyDay(key) {
  const [y, m, d] = String(key || "").split("-").map(Number);
  if (!y || !m || !d) return String(key || "");
  return DAY_NAMES[new Date(y, m - 1, d).getDay()] + " " + MONTHS[m - 1] + " " + d;
}

/** The four she was shown, in the order she saw them, with hers and the right one marked.
 *  Several questions share their wording, so the choices are what identify the question. */
function choiceChips(choices, picked, answer) {
  if (!choices || !choices.length) return null;
  return div("chips", choices.map((c) => {
    const chip = el("span", { class: "chip", text: c });
    if (c === answer) { chip.style.outline = "2px solid var(--good, var(--accent))"; chip.title = "the answer"; }
    if (c === picked && c !== answer) { chip.style.opacity = "0.55"; chip.style.textDecoration = "line-through"; chip.title = "she picked this"; }
    return chip;
  }));
}

const runScore = (run) => run.answers.filter((a) => a.right).length;
const runLabel = (run) => prettyDay(run.day) + (run.mock ? " · the big mixed one" : "");
const missedNote = (m) =>
  (m.times > 1 ? "missed " + m.times + " times, last on " : "missed on ") + prettyDay(m.day);

/** The whole review as plain text, to send to yourself or keep. */
function reviewText() {
  const chk = checkState();
  const r = CE.reviewOf(chk.log);
  const name = state.profile.name || "She";
  const out = [name + "'s Big Check practice", ""];
  out.push(r.runs + (r.runs === 1 ? " go saved" : " goes saved") + ", " + r.answered + " questions, " + r.right + " right");

  if (r.weakest.length) {
    out.push("", "What to work on");
    for (const d of r.weakest) {
      out.push("  " + K.domainName(d) + ": " + r.byDomain[d].right + " of " + r.byDomain[d].total + " right");
    }
  }

  const missed = CE.missedItems(chk.log, 10);
  if (missed.length) {
    out.push("", "Still getting these wrong");
    for (const m of missed) {
      out.push("  " + (m.title ? "[" + m.title + "] " : "") + m.ask);
      if (m.choices && m.choices.length) out.push("    she saw: " + m.choices.join(" / "));
      out.push("    she picked " + m.picked + " — the answer is " + m.answer + " (" + missedNote(m) + ")");
    }
  }

  for (const run of [...(chk.log || [])].reverse()) {
    out.push("", runLabel(run) + " — " + runScore(run) + " of " + run.answers.length);
    for (const a of run.answers.filter((x) => !x.right)) {
      out.push("  " + (a.title ? "[" + a.title + "] " : "") + a.ask);
      if (a.choices && a.choices.length) out.push("    she saw: " + a.choices.join(" / "));
      out.push("    she picked " + a.picked + " — the answer is " + a.answer);
    }
  }
  return out.join("\n");
}

function copyControls(getText, label = "Copy it all") {
  const said = p("tiny muted", "");
  // Only filled in if copying fails, so the page is not buried in text by default.
  const box = el("pre", {
    class: "small",
    style: "white-space:pre-wrap;background:var(--sunk);border-radius:10px;padding:12px 14px;margin:0;font-family:var(--ui);overflow-x:auto;display:none",
  });
  const row = div("row", []);

  /** Last resort: put it on the page and select it, so a press-and-hold copies it. */
  const showIt = (text) => {
    box.textContent = text;
    box.style.display = "";
    try {
      const range = document.createRange();
      range.selectNodeContents(box);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      said.textContent = "Selected — press and hold to copy.";
    } catch {
      said.textContent = "Here it is — select it and copy.";
    }
  };

  if (typeof navigator !== "undefined" && navigator.share) {
    row.append(btn("Share", async () => {
      try { await navigator.share({ title: "Big Check practice", text: getText() }); said.textContent = ""; }
      catch { said.textContent = "Not shared."; }
    }));
  }
  row.append(btn(label, async () => {
    const text = getText();
    try {
      await navigator.clipboard.writeText(text);
      said.textContent = "Copied.";
      box.style.display = "none";
    } catch { showIt(text); }
  }));
  return div("stack", [row, said, box]);
}

screen("checkReview", () => {
  const chk = checkState();
  const log = chk.log || [];
  const r = CE.reviewOf(log);
  const missed = CE.missedItems(log, 10);
  const name = state.profile.name || "She";

  if (!r.runs) {
    mount([card([
      div("spread", [h(1, "Big Check practice"), btn("Done", () => show("parent"), "quiet")]),
      p("muted", "Nothing saved yet. Every go she does from now on is kept here — every question, what she picked, and the right answer."),
    ])]);
    return;
  }

  mount([
    card([
      div("spread", [h(1, name + "'s Big Check practice"), btn("Done", () => show("parent"), "quiet")]),
      div("row", [
        el("span", { class: "nums", text: r.runs + (r.runs === 1 ? " go" : " goes") }),
        el("span", { class: "muted", text: "·" }),
        el("span", { class: "nums", text: r.answered + " questions" }),
        el("span", { class: "muted", text: "·" }),
        el("span", { class: "nums", text: r.right + " right" }),
      ]),
      p("tiny muted", "The last " + CE.LOG_CAP + " goes are kept, on this device only. She never sees this page."),
    ]),

    card([
      h(2, "What to work on"),
      p("tiny muted", "Weakest first, across every go she has done."),
      ...r.weakest.map((d) => {
        const c = r.byDomain[d];
        return div("stack", [
          div("spread", [
            el("span", { text: K.domainName(d) }),
            el("span", { class: "muted small nums", text: c.right + " of " + c.total }),
          ]),
          bar(c.total ? c.right / c.total : 0),
        ]);
      }),
    ]),

    missed.length ? card([
      h(2, "Still getting these wrong"),
      p("tiny muted", "A question drops off this list as soon as she gets it right."),
      div("list", missed.map((m) => div("stack", [
        m.title ? p("tiny muted", m.title) : null,
        el("p", { class: "reading", text: m.ask }),
        choiceChips(m.choices, m.picked, m.answer),
        p("small", "She picked " + m.picked + ". The answer is " + m.answer + "."),
        p("tiny muted", missedNote(m)),
      ].filter(Boolean)))),
    ]) : null,

    card([
      h(2, "Every go"),
      p("tiny muted", "Tap one to see the whole thing, question by question."),
      div("list", [...log].reverse().map((run) => {
        const b = btn("", () => show("checkRun", { no: run.no }));
        b.textContent = "";
        b.append(el("span", { class: "grow", text: runLabel(run) }));
        b.append(el("span", { class: "small nums muted", text: runScore(run) + " of " + run.answers.length }));
        b.style.display = "flex";
        b.style.width = "100%";
        b.style.gap = "10px";
        b.style.justifyContent = "space-between";
        return b;
      })),
    ]),

    card([
      h(2, "Keep a copy"),
      p("small muted", "The whole thing as text, to send to yourself or show her teacher. Nothing is uploaded."),
      copyControls(reviewText),
    ]),
  ]);
});

screen("checkRun", ({ no }) => {
  const chk = checkState();
  const run = (chk.log || []).find((r) => r.no === no);

  if (!run) {
    mount([card([
      h(2, "That go is not saved any more"),
      p("muted", "Only the last " + CE.LOG_CAP + " are kept."),
      btn("Back", () => show("checkReview"), "primary big"),
    ])]);
    return;
  }

  mount([
    card([
      div("spread", [h(1, runLabel(run)), btn("Back", () => show("checkReview"), "quiet")]),
      p("nums", runScore(run) + " right out of " + run.answers.length),
      run.answers.length < (run.mock ? CE.MOCK_SIZE : CE.RUN_SIZE)
        ? p("tiny muted", "She stopped this one early.") : null,
    ]),
    card([
      ...run.answers.flatMap((a, i) => [
        i ? div("divider") : null,
        div("spread", [
          p("small muted nums", String(i + 1)),
          el("span", { class: "small " + (a.right ? "muted" : ""), text: a.right ? "right" : "wrong" }),
        ]),
        a.title ? p("tiny muted", a.title) : null,
        el("p", { class: "reading", text: a.ask }),
        choiceChips(a.choices, a.picked, a.answer),
        a.right
          ? p("small muted", "She picked " + a.picked + ".")
          : p("small", "She picked " + a.picked + ". The answer is " + a.answer + "."),
      ].filter(Boolean)),
    ]),
    card([copyControls(() => {
      const lines = [runLabel(run) + " — " + runScore(run) + " of " + run.answers.length, ""];
      for (const a of run.answers) {
        lines.push((a.right ? "right  " : "WRONG  ") + (a.title ? "[" + a.title + "] " : "") + a.ask);
        if (a.choices && a.choices.length) lines.push("       she saw: " + a.choices.join(" / "));
        lines.push("       she picked " + a.picked + (a.right ? "" : " — the answer is " + a.answer));
      }
      return lines.join("\n");
    }, "Copy this go")]),
  ]);
});
