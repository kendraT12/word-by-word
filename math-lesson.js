// Word by Word: the daily maths lesson, and the first-day maths check.

import * as E from "./engine.js";
import * as C from "./content.js";
import * as MC from "./math-content.js";
import { state, today, show, screen, save, dayLog, practiceDays, say } from "./state.js";
import { el, div, p, h, btn, card, mount, bar } from "./ui.js";
import { setHeader } from "./word.js";
import { askFact, runFact, MATH_STEPS } from "./math.js";

// ---------- The daily lesson ----------

screen("mathLesson", (params) => runMathLesson(params).catch(async (err) => {
  // She may be on her own: keep what she did and give her a way out.
  await save({ profile: true, facts: true, day: true }).catch(() => {});
  setHeader("");
  state.mathLesson = null;
  mount([card([
    h(1, "Let's stop here"),
    p("", "Something went wrong, but your maths is saved."),
    p("tiny muted", String((err && err.message) || err)),
    el("div", { class: "row", style: "justify-content:center" }, [btn("Go home", () => show("home"), "primary big")]),
  ])]);
}));

async function runMathLesson() {
  const prof = state.profile;
  // A lesson, not a day, and saved before her first sum: it is what the pop-up cooldown
  // counts in, and a lesson she walks out of still counted.
  prof.mathLessons = (prof.mathLessons || 0) + 1;
  await save({ profile: true });

  const plan = E.buildMathLesson({
    profile: prof, facts: state.facts, content: MC, today: today(),
    lessonNo: prof.mathLessons, seed: today() + ":" + prof.mathLessons,
  });
  const level = MC.levelById(plan.level);
  const startedAt = Date.now();
  const log = dayLog();
  const lesson = { points: 0, knewNow: [], gotItNow: [], helpedAnyStep: false, level: plan.level };
  state.mathLesson = lesson;

  // Minutes are banked after every item, not at the end, so a lesson she walks away
  // from still counts the time she put in.
  let bankedAt = startedAt;
  const bankMinutes = () => {
    const now = Date.now();
    log.mathMinutes = Math.round(((log.mathMinutes || 0) + (now - bankedAt) / 60000) * 10) / 10;
    bankedAt = now;
  };

  /** One item is done: record it, bank the time, and save before anything else. */
  const noteItem = async (qualities) => {
    for (const q of qualities) {
      if (!q) continue;
      log.mathAnswered = (log.mathAnswered || 0) + 1;
      log.mathTrace = (log.mathTrace || []).concat([q]);
      if (q === "help" || q === "miss") log.mathHelps = (log.mathHelps || 0) + 1;
      if (q === "ok") lesson.points++;
    }
    if (qualities.some((q) => q === "help" || q === "miss")) lesson.helpedAnyStep = true;
    bankMinutes();
    await save({ facts: true, day: true });
  };

  const learnedCheck = (key, before) => {
    const now = state.facts[key];
    if (now && now.status === "learned" && (!before || before.status !== "learned")) {
      // Knew it cold, or got it on a second go: the screen tells her which.
      (now.firstTry ? lesson.knewNow : lesson.gotItNow).push(key);
    }
  };

  // The lesson keeps offering work until twenty minutes have passed. It asks between
  // items only, so the fact in hand is always finished.
  const outOfTime = () => E.sessionOver(startedAt, Date.now());

  // Facts she can already do, asked quickly: the ones carried from last lesson and the
  // finished ones that popped up at random. Both need the asking, not the explaining.
  const quick = plan.carried.concat(plan.popups);
  const total = quick.length + plan.newFamilies.length;
  let at = 0;
  const step = () => { at++; setHeader("Maths " + at + " of " + total); };

  // The back of the lesson: a fact she could not answer in time waits here for one more
  // go before she leaves, and carries into the next lesson only if it is still stuck.
  const second = [];
  const parkIfUnfinished = (key) => {
    if (state.facts[key].status !== "learned") second.push(key);
  };

  if (quick.length) await fastFactsIntro();
  for (const key of quick) {
    if (outOfTime()) break;
    step();
    const before = state.facts[key];
    const r = await askFact(key, { note: "Fast Facts" });
    if (r.startedMs) log.mathStartMs.push(r.startedMs);
    state.facts[key] = E.applyQuick(before, r.quality, today(), prof.mathLessons);
    learnedCheck(key, before);
    parkIfUnfinished(key);
    await noteItem([r.quality]);
  }

  // New fact families, taught in four steps.
  for (const fam of plan.newFamilies) {
    if (outOfTime()) break;
    step();
    await levelIdea(level, fam);
    const keys = MC.familyOf(fam[0], fam[1]);
    const result = await runFact(fam, {
      levelId: plan.level, words: state.words, content: C, idea: level.idea,
    });
    if (result.triedMs) log.mathStartMs.push(result.triedMs);
    // Only the first fact was timed, so only the first fact can be one she KNOWS. The
    // rest of the family she filled in with the answer on the screen in front of her:
    // right, but worked out, so they wait to be earned.
    const firstBefore = state.facts[keys[0]];
    state.facts[keys[0]] = E.applyRoutine(firstBefore, result, today(), prof.mathLessons, MATH_STEPS, "tried");
    learnedCheck(keys[0], firstBefore);
    parkIfUnfinished(keys[0]);
    for (const key of keys.slice(1)) {
      const before = state.facts[key];
      state.facts[key] = E.applyQuick(before, (result.familyBy || {})[key] === "ok" ? "slow" : "miss", today(), prof.mathLessons);
    }
    // The "why" step is reading, not answering, so it is not part of her maths trace.
    await noteItem(["tried", "family", "problem"].map((k) => result[k]));
  }

  // One more go, at the end, while the fact is still fresh.
  for (const key of second) {
    if (outOfTime()) break;
    setHeader("One more go");
    const before = state.facts[key];
    const r = await askFact(key, { note: "One more go" });
    if (r.startedMs) log.mathStartMs.push(r.startedMs);
    state.facts[key] = E.applyQuick(before, r.quality, today(), prof.mathLessons);
    learnedCheck(key, before);
    await noteItem([r.quality]);
  }

  // Moving up a level is earned by answering, never by the calendar.
  if (E.canAdvanceLevel(plan.level, state.facts, MC)) {
    prof.mathLevel = plan.level + 1;
    lesson.movedUp = MC.levelById(prof.mathLevel);
  }
  setHeader("");
  bankMinutes();
  await save({ profile: true, facts: true, day: true });
  show("mathFinish");
}

function fastFactsIntro() {
  return new Promise((resolve) => {
    say("Fast Facts! Answer as soon as you see it.");
    mount([card([
      h(1, "Fast Facts"),
      p("", "A sum comes up. Tap the answer as soon as you see it."),
      p("muted small", "No counting on your fingers — if you know it, it is already there."),
      el("div", { class: "row", style: "justify-content:center" }, [btn("I am ready", resolve, "primary big")]),
    ])]);
  });
}

/** A new fact is announced, and nothing else.
 *
 *  This screen used to print the level's idea here. On level 3 that read "These two make
 *  ten. 3 and 7 make 10." immediately before asking her 3 + 7 — she was reading the
 *  answer off the screen, and it was saved as a fact she knew. The idea belongs to step
 *  three, after she has tried it, and no idea carries a worked example any more. */
function levelIdea(level, fam) {
  return new Promise((resolve) => {
    say("Here is a new one. Have a go at it first.");
    mount([card([
      p("small muted center", "A new one"),
      el("div", { class: "sum center", text: fam[0] + " + " + fam[1] }),
      p("center", "Have a go at this one first. I will show you the trick after."),
      el("div", { class: "row", style: "justify-content:center" }, [btn("Let me try", resolve, "primary big")]),
    ])]);
  });
}

screen("mathFinish", () => {
  const lesson = state.mathLesson || { points: 0, knewNow: [], gotItNow: [] };
  const log = dayLog();
  const known = E.fluencyCounts(state.facts);
  const run = E.streak(practiceDays("maths"), today());
  const goal = state.profile.mathGoalMin || 20;
  state.mathLesson = null;
  say("Great maths today!");

  mount([
    card([
      h(1, "Great maths!"),
      p("center", "+" + lesson.points + " points"),
      lesson.knewNow.length
        ? div("stack", [
            p("center muted", "You just knew these today:"),
            div("chips", lesson.knewNow.map((k) => el("span", { class: "chip nums", text: MC.prettyFact(k) }))),
          ])
        : null,
      lesson.gotItNow.length
        ? div("stack", [
            p("center muted", "And you got these on the second go:"),
            div("chips", lesson.gotItNow.map((k) => el("span", { class: "chip nums", text: MC.prettyFact(k) }))),
          ])
        : null,
      !lesson.knewNow.length && !lesson.gotItNow.length
        ? p("center muted", "The ones you are still working on come back next time.")
        : null,
      p("center", "You know " + known.instant + (known.instant === 1 ? " fact" : " facts") + " without working them out."),
      known.secondGo ? p("center muted small", "And " + known.secondGo + " you got on a second go, which is most of the way there.") : null,
      lesson.movedUp ? p("note center", "You are on to " + lesson.movedUp.name + " now.") : null,
    ]),
    card([
      div("spread", [el("span", { text: "Today" }), el("span", { class: "muted nums", text: Math.round(log.mathMinutes || 0) + " of " + goal + " minutes" })]),
      bar((log.mathMinutes || 0) / goal),
      p("center", run + (run === 1 ? " day" : " days") + " in a row"),
    ]),
    el("div", { class: "row", style: "justify-content:center" }, [
      btn("Done", () => show("home"), "primary big"),
    ]),
  ]);
});

// ---------- The first-day maths check ----------

/** Two facts from each level the check can place her on, asked untimed.
 *
 *  It stops at MAX_PLACEMENT_LEVEL on purpose. The levels above it can never be the
 *  answer — the placement clamps to 5 either way — so asking facts from them would
 *  only tire her out for nothing. Those levels are earned by answering. */
export function checkFacts(top = E.MAX_PLACEMENT_LEVEL) {
  const out = [];
  for (const level of MC.LEVELS.slice(0, top)) {
    const pool = level.families.length
      ? level.families.map((f) => MC.familyOf(f[0], f[1])[0])
      : level.drills.slice();
    if (!pool.length) continue;
    // A third and two thirds of the way in: typical of the level, not its easiest edge.
    const picks = [pool[Math.floor(pool.length / 3)], pool[Math.floor((pool.length * 2) / 3)]];
    out.push({ level: level.id, keys: picks.filter((k, i) => k && picks.indexOf(k) === i) });
  }
  return out;
}

screen("mathCheckIntro", () => {
  const name = state.profile ? state.profile.name : "";
  say("Let's see which sums you already know.");
  mount([card([
    h(1, "A few sums first"),
    p("", "Ten sums, " + name + ". No clock on these — take as long as you like."),
    p("muted", "Some will be easy and some will be too hard. Both are fine: this is only so the app knows where to start you."),
    el("div", { class: "row", style: "justify-content:center" }, [
      btn("I am ready", () => show("mathCheck"), "primary big"),
    ]),
  ])]);
});

let mathCheckScores = null;

/** Places her from whatever she has answered so far and marks the check done. Used at the
 *  end, when a grown-up stops early, and when something goes wrong: a check that has
 *  started is a check that finishes, never one she has to sit through twice. */
async function finishMathCheck() {
  const prof = state.profile;
  const scores = mathCheckScores || {};
  prof.mathLevel = E.mathPlacementLevel(scores);
  prof.mathCheckDone = true;
  prof.mathCheckScores = scores;
  // The levels under where she landed are assumed, not taught: they are marked "placed",
  // so the lesson never walks her through n+0 again, and they never count as known cold.
  for (const key of E.placedBelowLevel(prof.mathLevel, MC)) {
    if (!state.facts[key]) {
      state.facts[key] = { status: "placed", firstTry: false, lastLesson: 0, helps: 0, seen: 0, lastSeen: null };
    }
  }
  state.mathLesson = null;
  await save({ profile: true, facts: true });
}

screen("mathCheck", () => runMathCheck().catch(async (err) => {
  await finishMathCheck().catch(() => {});
  setHeader("");
  mount([card([
    h(1, "That is enough for now"),
    p("", "Something went wrong, but every sum she answered is saved."),
    p("small muted", "She is starting on " + MC.levelById(state.profile.mathLevel).name + "."),
    p("tiny muted", String((err && err.message) || err)),
    el("div", { class: "row", style: "justify-content:center" }, [btn("Go home", () => show("home"), "primary big")]),
  ])]);
}));

async function runMathCheck() {
  state.mathLesson = { check: true };
  const groups = checkFacts();
  const scores = {};
  mathCheckScores = scores;
  const total = groups.reduce((n, g) => n + g.keys.length, 0);
  let at = 0;
  let stopping = false;

  for (const group of groups) {
    if (stopping) break;
    scores[group.level] = [];
    for (const key of group.keys) {
      at++;
      setHeader("Sum " + at + " of " + total);
      let r;
      try { r = await askFact(key, { timed: false, feedback: false, note: "Do you know this one?", allowStop: true }); }
      catch { r = { correct: false }; }
      if (r.quality === "stop") { stopping = true; break; }
      scores[group.level].push(!!r.correct);
      // What she missed is where she starts, so it is seeded as practice, not as new.
      // Running the check a second time never throws away a fact she has already earned.
      if (!r.correct && !state.facts[key]) {
        state.facts[key] = { status: "practicing", firstTry: false, lastLesson: 0, helps: 0, seen: 1, lastSeen: today() };
      }
      // Written down as she answers, so stopping or closing the lid costs her nothing.
      await save({ facts: true }).catch(() => {});
    }
    if (!scores[group.level].length) delete scores[group.level];
  }
  setHeader("");

  await finishMathCheck();

  const prof = state.profile;
  const level = MC.levelById(prof.mathLevel);
  say("All done. Thank you!");
  mount([card([
    h(1, stopping ? "That is enough for now" : "All done!"),
    p("", "You are starting on " + level.name + "."),
    stopping ? p("small muted", "Every sum she answered is saved. She will never have to do this again.") : null,
    p("note", level.idea),
    el("div", { class: "row", style: "justify-content:center" }, [
      btn("Start my maths", () => show("mathLesson"), "primary big"),
      btn("Not now", () => show("home"), "quiet"),
    ]),
  ])]);
}
