// Word by Word: the daily lesson, story time, her word collection, and the first-day check.

import * as E from "./engine.js";
import * as C from "./content.js";
import { STORIES, EVERYDAY_STORIES } from "./stories.js";
import { state, today, show, screen, save, dayLog, practiceDays, say } from "./state.js";
import { el, div, p, h, btn, card, mount, wordEl, bar, shuffle, sleep } from "./ui.js";
import { runWord, setHeader, readAlong, fluentMs } from "./word.js";

const withName = (s) => String(s).replaceAll("{name}", state.profile ? state.profile.name : "");
const entryFor = (w) => C.STEPS.flatMap((s) => s.words).concat(C.SIGHT, C.EVERYDAY).find((e) => e.w === w) || null;

// ---------- The daily lesson ----------

screen("lesson", (params) => runLesson(params).catch(async (err) => {
  // She may be on her own: save what she did and give her a way out.
  await save({ profile: true, words: true, day: true }).catch(() => {});
  state.lesson = null;
  mount([card([
    h(1, "Let's stop here"),
    p("", "Something went wrong, but your words are saved."),
    p("tiny muted", String((err && err.message) || err)),
    el("div", { class: "row", style: "justify-content:center" }, [btn("Go home", () => show("home"), "primary big")]),
  ])]);
}));

async function runLesson() {
  const prof = state.profile;
  // A lesson, not a day: two lessons on one afternoon are two lessons, which is what the
  // pop-up cooldown counts in. Saved before her first word, so a lesson she walks out of
  // still counted.
  prof.lessons = (prof.lessons || 0) + 1;
  await save({ profile: true });

  const plan = E.buildLesson({
    profile: prof, words: state.words, content: C, today: today(),
    // Seeded from the date, not the lesson count: if she closes the app and comes back,
    // she gets the same three words rather than a fresh shuffle. Words she already
    // answered today are on their cooldown, so they cannot come round again anyway.
    lessonNo: prof.lessons, seed: today(),
  });
  const stepDef = C.STEPS[prof.step - 1];
  const startedAt = Date.now();
  const log = dayLog();
  state.lesson = { plan, okSteps: 0, totalSteps: 0, knewNow: [], gotItNow: [], helpedAnyStep: false };

  const note = (result) => {
    // Only the four steps count. A result also carries her reading time, which is a
    // measurement, not a step.
    if (result.sayMs > 0) log.wordMs.push(result.sayMs);
    const steps = ["say", "spell", "mean", "story"].map((k) => result[k]).filter(Boolean);
    state.lesson.totalSteps += steps.length;
    state.lesson.okSteps += steps.filter((r) => r === "ok").length;
    if (steps.some((r) => r === "help")) state.lesson.helpedAnyStep = true;
    log.helps += steps.filter((r) => r === "help").length;
  };

  /** Called straight after a word is written down, so the screen and the store agree. */
  const settle = (word, before) => {
    if (state.words[word].status === "learned" && (!before || before.status !== "learned")) {
      // Knowing it cold and getting it on a second go are different things, and the
      // screen says which. Only the first is "you just knew it".
      (state.words[word].firstTry ? state.lesson.knewNow : state.lesson.gotItNow).push(word);
      log.learned.push(word);
    }
    track(log, word);
  };

  // The back of the lesson. A word she could not read whole waits here and is asked once
  // more before she leaves. Still stuck then, and it carries into the next lesson — which
  // is the only way a word crosses from one day to the next now.
  const second = [];
  const parkIfUnfinished = (entry) => {
    if (state.words[entry.w].status !== "learned") second.push(entry);
  };

  const quickItems = plan.popups.map(entryFor).filter(Boolean);
  const teachItems = plan.carried.concat(plan.newWords, plan.placed, plan.sight, plan.everyday)
    .map(entryFor).filter(Boolean);
  const total = quickItems.length + teachItems.length;
  let at = 0;
  const step = () => { at++; setHeader("Word " + at + " of " + total); };

  // Words she already knows, drawn at random. A different opening every day, and the way
  // a word she is quietly losing gets caught before it is gone.
  if (quickItems.length) await quickRoundIntro();
  for (const entry of quickItems) {
    step();
    const result = await runWord(entry, { mode: "warmup", pats: patsFor(entry) });
    note(result);
    const before = state.words[entry.w];
    state.words[entry.w] = E.applyQuick(before, result.say, today(), prof.lessons);
    settle(entry.w, before);
    parkIfUnfinished(entry);
    await save({ words: true, day: true });
  }

  // The new sound of the day.
  if (plan.introPattern && stepDef.intro[plan.introPattern]) {
    await teachPattern(stepDef, plan);
    prof.introduced = (prof.introduced || []).concat([plan.introPattern]);
    await save({ profile: true });
  }

  // Words carried over from last lesson, then new ones. Both get the full routine: a word
  // she has not finished has not been learned, so it is taught, never only drilled.
  for (const entry of teachItems) {
    step();
    const result = await runWord(entry, { mode: "new", pats: patsFor(entry) });
    note(result);
    const before = state.words[entry.w];
    state.words[entry.w] = E.applyRoutine(before, result, today(), prof.lessons);
    settle(entry.w, before);
    parkIfUnfinished(entry);
    await save({ words: true, day: true });
  }

  // One more go, at the end, while the word is still fresh. Reading it whole here finishes
  // it; it just does not count as having known it cold.
  if (second.length) await secondGoIntro(second.length);
  for (const entry of second) {
    setHeader("One more go");
    const result = await runWord(entry, { mode: "review", pats: patsFor(entry) });
    note(result);
    const before = state.words[entry.w];
    state.words[entry.w] = E.applyRetry(before, result, today(), prof.lessons, ["say", "spell"]);
    settle(entry.w, before);
    await save({ words: true, day: true });
  }

  setHeader("");
  await storyTime();

  log.minutes = Math.round(((log.minutes || 0) + (Date.now() - startedAt) / 60000) * 10) / 10;
  prof.recentHelpFree = (prof.recentHelpFree || []).concat([!state.lesson.helpedAnyStep]).slice(-3);
  await save({ profile: true, words: true, day: true });
  show("finish");
}

/** The pop-up round: words she has finished, come back at random. */
function quickRoundIntro() {
  return new Promise((resolve) => {
    mount([card([
      h(1, "Words you know"),
      p("center", "Just read each one. No sounding out — these are yours now."),
      p("center muted", "Beat the little bar."),
      el("div", { class: "row", style: "justify-content:center" }, [btn("I am ready", () => resolve(), "primary big")]),
    ])]);
  });
}

/** The back of the lesson, announced so she knows why a word has come round again. */
function secondGoIntro(count) {
  return new Promise((resolve) => {
    mount([card([
      h(1, "One more go"),
      p("center", count === 1 ? "One word to try again, and then we are done." : count + " words to try again, and then we are done."),
      p("center muted", "You have seen them all today. Read each one without stopping."),
      el("div", { class: "row", style: "justify-content:center" }, [btn("I am ready", () => resolve(), "primary big")]),
    ])]);
  });
}

function patsFor(entry) {
  if (entry.hi !== undefined) return entry.hi ? [entry.hi] : [];
  if (entry.end) return [entry.end];
  return entry.pat ? [entry.pat] : [];
}

function track(log, word) {
  if (!log.practiced.includes(word)) log.practiced.push(word);
}

function teachPattern(stepDef, plan) {
  return new Promise(async (resolve) => {
    const pat = plan.introPattern;
    const samples = plan.introWords.length ? plan.introWords : stepDef.words.filter((e) => e.pat === pat).slice(0, 4).map((e) => e.w);
    const text = stepDef.intro[pat];
    mount([card([
      p("small muted center", "A new sound"),
      el("p", { class: "reading center", text }),
      div("row", samples.map((w) => el("span", { class: "chip" }, [wordEl(w, [pat], "")]))),
      el("div", { class: "row", style: "justify-content:center" }, [btn("Got it", () => resolve(), "primary big")]),
    ])]);
    await say(text);
  });
}

// ---------- Story time ----------

/** Everyday stories in the order she meets the words: colors, then numbers, days, months, seasons.
 *  The flag marks them so a Claude-written story never takes their turn: months and colours
 *  are the point of those days. */
const EVERYDAY_LIST = ["color", "number", "day", "month", "season"]
  .flatMap((c) => EVERYDAY_STORIES[c].map((st) => ({ ...st, everyday: true })));

function pickStory(step) {
  return E.chooseStory({
    step, words: state.words, content: C,
    stories: STORIES, everydayStories: EVERYDAY_LIST,
    dayCount: practiceDays().length,
  });
}

async function storyTime() {
  const prof = state.profile;
  const log = dayLog();
  const builtIn = pickStory(prof.step);
  let story = null;

  if (!builtIn.everyday && state.ai && state.ai.available) {
    mount([card([p("center muted", "Writing you a story…")])]);
    story = await state.ai.story({
      name: prof.name, favorites: prof.favorites || [],
      allowed: [...E.allowedWords({ profile: prof, words: state.words, content: C })],
      stepWords: C.STEPS[prof.step - 1].words.map((e) => e.w).slice(0, 8),
      sentences: Math.min(8, 4 + Math.floor(prof.step / 3)),
    });
  }
  if (!story) story = builtIn;

  const text = withName(story.text);
  const title = withName(story.title);

  await new Promise((resolve) => mount([card([
    p("small muted center", "Story time"),
    h(2, title),
    p("center muted", "Read it on your own. Tap a word if you get stuck."),
    el("div", { class: "row", style: "justify-content:center" }, [btn("I am ready", () => resolve(), "primary big")]),
  ])]));

  const first = await readAlong(text, { label: title });
  const second = await new Promise((resolve) => mount([card([
    p("small muted center", "Once more"),
    p("center", "Reading it again makes it smoother."),
    el("div", { class: "row", style: "justify-content:center" }, [btn("Read it again", async () => resolve(await readAlong(text, { label: title })), "primary big")]),
  ])]));

  const wpm1 = E.wpm(first.words, first.ms), wpm2 = E.wpm(second.words, second.ms);
  log.storyWpm = [wpm1, wpm2];
  const storyHelps = Math.min(first.helps, second.helps);
  log.helps += first.helps + second.helps;

  for (const question of (story.q || []).slice(0, 2)) await askStoryQuestion(question);

  if (wpm2 > wpm1 && wpm1 > 0) {
    await new Promise((resolve) => mount([card([
      h(2, "Smoother the second time!"),
      p("center", "You read " + wpm1 + " words a minute, then " + wpm2 + "."),
      el("div", { class: "row", style: "justify-content:center" }, [btn("Next", () => resolve(), "primary big")]),
    ])]));
  }

  if (E.canAdvance(prof.step, state.words, C, storyHelps)) {
    prof.step += 1;
    prof.stepStartedDay = today();
    await new Promise((resolve) => mount([card([
      h(1, "New step!"),
      p("center", "You finished " + C.STEPS[prof.step - 2].name + "."),
      p("center muted", "Next: " + C.STEPS[prof.step - 1].name + "."),
      el("div", { class: "row", style: "justify-content:center" }, [btn("Let's go", () => resolve(), "primary big")]),
    ])]));
  }
}

function askStoryQuestion(question) {
  return new Promise((resolve) => {
    const choices = shuffle((question.choices || []).map(withName), question.answer);
    const answer = withName(question.answer);
    let misses = 0;
    const buttons = choices.map((choice) => {
      const b = btn(choice, async () => {
        if (choice === answer) { b.classList.add("right"); await say("That's right."); resolve(); return; }
        misses++; b.disabled = true;
        if (misses >= 2) {
          const good = buttons.find((x) => x.textContent === answer);
          if (good) good.classList.add("right");
          await say(answer);
          setTimeout(resolve, 600);
        }
      });
      b.style.whiteSpace = "normal"; b.style.textAlign = "left";
      return b;
    });
    mount([card([
      p("small muted center", "About the story"),
      el("p", { class: "reading center", text: withName(question.ask) }),
      el("div", { class: "stack" }, buttons),
      btn("Read it to me", async () => { await say(withName(question.ask)); for (const c of choices) await say(c); }, "quiet"),
    ])]);
  });
}

// ---------- Finishing ----------

screen("finish", () => {
  const lesson = state.lesson || { okSteps: 0, knewNow: [], gotItNow: [] };
  const log = dayLog();
  const learnedTotal = Object.keys(state.words).filter((w) => state.words[w].status === "learned").length;
  const run = E.streak(practiceDays(), today());
  const goal = state.profile.goalMin || 15;
  state.lesson = null;
  say("Great reading today!");

  mount([
    card([
      h(1, "Great reading!"),
      p("center", "+" + lesson.okSteps + " points"),
      lesson.knewNow.length
        ? div("stack", [p("center muted", "You read these straight off today:"), div("chips", lesson.knewNow.map((w) => el("span", { class: "chip", text: w })))])
        : null,
      lesson.gotItNow.length
        ? div("stack", [p("center muted", "And you got these on the second go:"), div("chips", lesson.gotItNow.map((w) => el("span", { class: "chip", text: w })))])
        : null,
      !lesson.knewNow.length && !lesson.gotItNow.length
        ? p("center muted", "The words you are still working on come back next time.")
        : null,
      p("center", "You can read " + learnedTotal + (learnedTotal === 1 ? " word" : " words") + " now."),
    ]),
    card([
      div("spread", [el("span", { text: "Today" }), el("span", { class: "muted nums", text: Math.round(log.minutes) + " of " + goal + " minutes" })]),
      bar((log.minutes || 0) / goal),
      p("center", run + (run === 1 ? " day" : " days") + " in a row"),
    ]),
    el("div", { class: "row", style: "justify-content:center" }, [
      btn("Done", () => show("home"), "primary big"),
      btn("See my words", () => show("collection")),
    ]),
  ]);
});

// ---------- Her word collection ----------

screen("collection", () => {
  const learned = (list) => list.filter((e) => (state.words[e.w] || {}).status === "learned");
  const groups = C.STEPS.map((s) => [s.name, learned(s.words)])
    .concat([["Sight words", learned(C.SIGHT)]])
    .concat(Object.entries(C.CATEGORY_PHRASE).map(([cat, label]) =>
      [label.replace(/^a /, "").replace(/ of the (week|year)$/, "s"), learned(C.EVERYDAY.filter((e) => e.cat === cat))]))
    .filter(([, list]) => list.length);
  const total = groups.reduce((n, [, list]) => n + list.length, 0);

  const gettingThere = E.carriedWords(state.words);

  mount([
    card([
      div("spread", [h(1, "My words"), btn("Back", () => show("home"), "quiet")]),
      p("center", "You read " + total + (total === 1 ? " word" : " words") + " straight off!"),
    ]),
    gettingThere.length ? card([
      div("spread", [h(2, "Still working on these"), el("span", { class: "muted small nums", text: String(gettingThere.length) })]),
      p("tiny muted", "You will see these again next time, and we will go through them together."),
      div("chips", gettingThere.map((w) => el("span", { class: "chip", text: w }))),
    ]) : null,
    ...(groups.length ? groups.map(([name, list]) => card([
      div("spread", [h(2, name), el("span", { class: "muted small nums", text: String(list.length) })]),
      div("chips", list.map((e) => el("span", { class: "chip", text: e.w }))),
    ])) : [card([p("center muted", "Finish a word today and it will show up here.")])]),
  ]);
});

// ---------- The first-day check ----------

screen("placementIntro", () => {
  mount([card([
    h(1, "Let's see what you know"),
    p("", "A few words to read. Some will be easy and some will be hard, and that is fine. It takes about 10 minutes."),
    p("small muted", "Grown-ups: sitting with her for this part makes the result more accurate."),
    el("div", { class: "stack" }, [
      btn("A grown-up is helping", () => show("placement", { grownup: true }), "primary big"),
      btn("I am on my own", () => show("placement", { grownup: false })),
    ]),
  ])]);
});

/** Resolves "ok" (read it whole), "slow" (worked it out first) or "miss". */
function checkWord(word, grownup, label, ctl = null) {
  return new Promise((resolve) => {
    let startedAt = Date.now();
    if (ctl) ctl.cancel = () => resolve(STOP);
    const frame = (note, controls) => mount([card([
      p("small muted center", label),
      div("center", [wordEl(word, [], "word")]),
      note ? p("center", note) : null,
      el("div", { class: "stack" }, controls),
      ctl ? btn("Stop for now", () => ctl.onStop(), "quiet") : null,
    ])]);
    const byClock = () => (Date.now() - startedAt > fluentMs() ? "slow" : "ok");

    if (grownup) {
      frame("How did she read it?", [
        btn("Right away", () => resolve("ok"), "primary"),
        btn("Sounded it out first", () => resolve("slow")),
        btn("Not yet", () => resolve("miss")),
      ]);
      return;
    }
    if (state.listener && state.listener.available) {
      frame(null, [btn("Start", async () => {
        startedAt = Date.now();
        frame("Listening…", []);
        const heard = await state.listener.listenForWord(word);
        if (heard !== null) return resolve(E.matchSpoken(heard, word, C.HOMOPHONES) ? byClock() : "miss");
        frame("I did not hear that.", [btn("Check me", () => selfCheck(), "primary")]);
      }, "primary big")]);
      return;
    }
    selfCheck();

    function selfCheck() {
      startedAt = Date.now();
      frame(null, [btn("Check me", async () => {
        const quality = byClock();
        frame(null, []);
        await say(word);
        frame("Did you say it the same way?", [
          btn("Yes, the same", () => resolve(quality), "primary"),
          btn("No, different", () => resolve("miss")),
        ]);
      }, "primary big")]);
    }
  });
}

function checkSound(item, ctl = null) {
  return new Promise((resolve) => {
    if (ctl) ctl.cancel = () => resolve(STOP);
    const where = item.where === "start" ? "start" : item.where === "end" ? "end" : "middle";
    const ask = "Which letter do you hear at the " + where + " of " + item.say + "?";
    const buttons = shuffle(item.choices, item.say).map((letter) => {
      const b = btn(letter, () => resolve(letter === item.answer), "big");
      b.style.fontFamily = "var(--word)";
      b.style.minWidth = "72px";
      return b;
    });
    mount([card([
      p("small muted center", "Listen"),
      el("p", { class: "reading center", text: ask.replace(item.say, "…") }),
      el("div", { class: "row", style: "justify-content:center" }, buttons),
      btn("Say it again", () => say(ask), "quiet"),
      ctl ? btn("Stop for now", () => ctl.onStop(), "quiet") : null,
    ])]);
    say(ask);
  });
}

/** What a question resolves to when a grown-up stops the check. */
const STOP = "__stop__";

screen("placement", ({ grownup }) => runPlacement(grownup).catch(async (err) => {
  // A check that falls over is a check that is OVER. It used to leave a child in front of
  // a frozen screen with nothing saved, and the whole thing would run again next time.
  await finishPlacement().catch(() => {});
  mount([card([
    h(1, "That is enough for now"),
    p("", "Something went wrong, but everything " + state.profile.name + " read is saved."),
    p("small muted", "She is starting on step " + state.profile.step + ": " + C.STEPS[state.profile.step - 1].name + "."),
    p("tiny muted", String((err && err.message) || err)),
    el("div", { class: "row", style: "justify-content:center" }, [btn("Go home", () => show("home"), "primary big")]),
  ])]);
}));

/** Places her from whatever she has answered so far and marks the check done.
 *
 *  Called at the end, when a grown-up stops early, and when something goes wrong. A check
 *  stopped early is a finished check with a rougher starting point — never one she has to
 *  sit through again. */
let placementResults = null;
async function finishPlacement() {
  const prof = state.profile;
  const results = placementResults || { sounds: { ok: 0, total: 0 }, stepScores: {}, sight: [], everyday: [] };
  prof.step = E.placementStep(results.stepScores, C.STEPS.length);
  prof.stepStartedDay = today();
  prof.placementDone = true;
  prof.placement = results;
  // Everything below her starting step comes back once, for the full four steps.
  C.STEPS.slice(0, prof.step - 1).forEach((s) => s.words.forEach((e) => seedPlaced(e.w)));
  await save({ profile: true, words: true });
}

async function runPlacement(grownup) {
  const prof = state.profile;
  const results = { sounds: { ok: 0, total: 0 }, stepScores: {}, sight: [], everyday: [] };
  placementResults = results;

  // One question is on screen at a time; `ctl.cancel` resolves whichever it is.
  let stopping = false;
  const ctl = { cancel: null, onStop: () => { stopping = true; if (ctl.cancel) ctl.cancel(); } };
  // Her answers are written down as she gives them, so stopping, closing the lid or a
  // crash can never cost her the reading she has already done.
  const keep = () => save({ profile: true, words: true });

  // 1. Letter sounds.
  let wrongRun = 0;
  for (const item of C.PLACEMENT_SOUNDS) {
    const right = await checkSound(item, ctl);
    if (right === STOP) break;
    results.sounds.total++;
    if (right) { results.sounds.ok++; wrongRun = 0; } else if (++wrongRun >= 5) break;
    await keep();
  }

  // 2. Reading, four words per step, stopping once two steps in a row are too hard.
  let hardSteps = 0;
  for (const stepDef of C.STEPS) {
    if (stopping) break;
    const sample = stepDef.words.slice(0, 4);
    const howRead = [];
    for (const entry of sample) {
      const how = await checkWord(entry.w, grownup, "Step " + stepDef.id, ctl);
      if (how === STOP) break;
      howRead.push(how);
      seedFromCheck(entry.w, how);
      await keep();
    }
    if (!howRead.length) break;
    const scores = howRead.map((r) => r !== "miss");
    results.stepScores[stepDef.id] = scores;
    if (stopping) break;
    if (scores.filter((x) => !x).length >= 2) { if (++hardSteps >= 2) break; } else hardSteps = 0;
  }

  // 3. Sight words.
  wrongRun = 0;
  for (const entry of C.SIGHT.slice(0, 10)) {
    if (stopping) break;
    const how = await checkWord(entry.w, grownup, "Word you see a lot", ctl);
    if (how === STOP) break;
    seedFromCheck(entry.w, how);
    await keep();
    if (how !== "miss") { results.sight.push(entry.w); wrongRun = 0; }
    else if (++wrongRun >= 3) break;
  }

  // 4. Everyday words.
  const samples = [["color", 5], ["number", 5], ["day", 3], ["month", 4]];
  for (const [cat, count] of samples) {
    if (stopping) break;
    const list = C.EVERYDAY.filter((e) => e.cat === cat).slice(0, count);
    wrongRun = 0;
    for (const entry of list) {
      if (stopping) break;
      const how = await checkWord(entry.w, grownup, C.CATEGORY_PHRASE[cat], ctl);
      if (how === STOP) break;
      seedFromCheck(entry.w, how);
      await keep();
      if (how !== "miss") { results.everyday.push(entry.w); wrongRun = 0; }
      else if (++wrongRun >= 3) break;
    }
  }

  await finishPlacement();

  mount([card([
    h(1, stopping ? "That is enough for now" : "All done!"),
    p("", "You are starting on step " + prof.step + ": " + C.STEPS[prof.step - 1].name + "."),
    stopping ? p("small muted", "Everything she read is saved. She will never have to do this again.") : null,
    p("small muted", "Words you already read will pop up now and then, so they stick."),
    E.carriedWords(state.words).length
      ? p("small muted", "The ones you had to sound out come back to be taught properly.")
      : null,
    el("div", { class: "row", style: "justify-content:center" }, [btn("Start reading", () => show("lesson"), "primary big")]),
  ])]);
}

function seedPlaced(word) {
  const prev = state.words[word];
  if (prev && (prev.status === "learned" || prev.status === "practicing")) return;
  state.words[word] = E.newRecord("placed");
}

/** A word she read whole waits its turn; one she sounded out goes straight into Fast Words. */
function seedFromCheck(word, how) {
  if (how === "miss") return;
  if (how === "slow") {
    const prev = state.words[word];
    if (prev && prev.status === "learned") return;
    state.words[word] = E.newRecord("practicing", { seen: 1, lastSeen: today() });
    return;
  }
  seedPlaced(word);
}
