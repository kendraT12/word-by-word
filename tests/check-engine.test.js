import { test, eq, ok } from "./t.js";
import * as C from "../check-engine.js";

const item = (id, domain) => ({ id, domain, ask: "?", answer: "a", choices: ["a", "b", "c", "d"] });
const many = (n, domain = "numbers", from = 0) =>
  Array.from({ length: n }, (_, i) => item(domain + ":" + (from + i), domain));
const ids = (list) => list.map((x) => x.id);
const stateFor = (list, s) => { const o = {}; for (const it of list) o[it.id] = s; return o; };
const RIGHT = { seen: 1, right: 1, wrong: 0, lastRun: 1 };
const WRONG = { seen: 1, right: 0, wrong: 1, lastRun: 1 };

// ---- item state ----
test("freshItemState starts at zero", () => {
  eq(C.freshItemState(), { seen: 0, right: 0, wrong: 0, lastRun: 0 });
});
test("applyAnswer records a right answer and the run it was in", () => {
  const s = C.applyAnswer(undefined, true, 4);
  eq(s.seen, 1); eq(s.right, 1); eq(s.wrong, 0); eq(s.lastRun, 4);
});
test("applyAnswer records a wrong answer", () => {
  const s = C.applyAnswer(undefined, false, 2);
  eq(s.seen, 1); eq(s.right, 0); eq(s.wrong, 1); eq(s.lastRun, 2);
});
test("applyAnswer accumulates across runs", () => {
  const s = C.applyAnswer(C.applyAnswer(undefined, false, 1), true, 2);
  eq(s.seen, 2); eq(s.right, 1); eq(s.wrong, 1); eq(s.lastRun, 2);
});

// ---- building a run ----
test("buildRun returns the asked-for number of questions", () => {
  const items = many(30);
  eq(C.buildRun({ items, itemState: {}, runNo: 1, seed: "a", size: 12 }).length, 12);
});
test("buildRun never repeats a question inside one run", () => {
  const run = C.buildRun({ items: many(30), itemState: {}, runNo: 1, seed: "a", size: 12 });
  eq(new Set(ids(run)).size, 12);
});
test("buildRun returns every item when there are fewer than the run size", () => {
  const items = many(5);
  const run = C.buildRun({ items, itemState: {}, runNo: 1, seed: "a", size: 12 });
  eq(run.length, 5);
  eq(new Set(ids(run)).size, 5);
});
test("buildRun returns a full run even when every item was answered right", () => {
  const items = many(20);
  const run = C.buildRun({ items, itemState: stateFor(items, RIGHT), runNo: 2, seed: "a", size: 12 });
  eq(run.length, 12);
});
test("buildRun with no items returns an empty run", () => {
  eq(C.buildRun({ items: [], itemState: {}, runNo: 1, seed: "x", size: 12 }), []);
});
test("buildRun prefers items she has never seen", () => {
  const old = many(12, "numbers", 0);
  const unseen = many(12, "numbers", 100);
  const run = C.buildRun({ items: old.concat(unseen), itemState: stateFor(old, RIGHT), runNo: 2, seed: "a", size: 12 });
  eq(ids(run).sort().join(), ids(unseen).sort().join());
});
test("buildRun prefers items she got wrong over items she got right", () => {
  const right = many(12, "numbers", 0);
  const wrong = many(12, "numbers", 100);
  const st = { ...stateFor(right, RIGHT), ...stateFor(wrong, WRONG) };
  const run = C.buildRun({ items: right.concat(wrong), itemState: st, runNo: 2, seed: "a", size: 12 });
  eq(ids(run).sort().join(), ids(wrong).sort().join());
});
test("buildRun avoids the items from the run before", () => {
  const recent = many(12, "numbers", 0);
  const older = many(12, "numbers", 100);
  const st = { ...stateFor(recent, { ...RIGHT, lastRun: 4 }), ...stateFor(older, { ...RIGHT, lastRun: 1 }) };
  const run = C.buildRun({ items: recent.concat(older), itemState: st, runNo: 5, seed: "a", size: 12 });
  eq(ids(run).sort().join(), ids(older).sort().join());
});
test("buildRun is the same for one seed and differs for another", () => {
  const items = many(40);
  const a = ids(C.buildRun({ items, itemState: {}, runNo: 1, seed: "mon", size: 12 }));
  const again = ids(C.buildRun({ items, itemState: {}, runNo: 1, seed: "mon", size: 12 }));
  const b = ids(C.buildRun({ items, itemState: {}, runNo: 1, seed: "tue", size: 12 }));
  eq(a.join(), again.join());
  ok(a.join() !== b.join(), "a different seed should deal a different run");
});
test("buildRun restricted to one domain returns only that domain", () => {
  const items = many(20, "numbers").concat(many(20, "letters"));
  const run = C.buildRun({ items, itemState: {}, runNo: 1, seed: "a", size: 12, domains: ["letters"] });
  eq(run.length, 12);
  ok(run.every((x) => x.domain === "letters"), "every item should be from letters");
});

// ---- scoring ----
test("scoreRun totals the run and splits it by domain", () => {
  const n = many(2, "numbers"), l = many(2, "letters");
  const s = C.scoreRun([
    { item: n[0], correct: true }, { item: n[1], correct: false },
    { item: l[0], correct: true }, { item: l[1], correct: true },
  ]);
  eq(s.total, 4); eq(s.right, 3);
  eq(s.byDomain.numbers, { right: 1, total: 2 });
  eq(s.byDomain.letters, { right: 2, total: 2 });
});
test("scoreRun of an empty run is zero, not a crash", () => {
  eq(C.scoreRun([]), { total: 0, right: 0, byDomain: {} });
});
test("domainCounts counts an item known only when right and never wrong", () => {
  const items = many(3, "numbers");
  const st = {
    [items[0].id]: { seen: 1, right: 1, wrong: 0, lastRun: 1 },
    [items[1].id]: { seen: 2, right: 1, wrong: 1, lastRun: 2 },
  };
  eq(C.domainCounts(items, st).numbers, { known: 1, total: 3 });
});
test("weakestDomains puts the domain with the fewest known first", () => {
  const n = many(3, "numbers"), l = many(3, "letters"), s = many(3, "sounds");
  const st = { ...stateFor(n, RIGHT), [l[0].id]: RIGHT };
  eq(C.weakestDomains(n.concat(l).concat(s), st, 2), ["sounds", "letters"]);
});

// ---- the mock run ----
test("the mock run spreads questions across the domains", () => {
  const items = many(10, "numbers").concat(many(10, "letters"), many(10, "sounds"));
  const run = C.buildMockRun({ items, itemState: {}, runNo: 1, seed: "a", size: 12 });
  eq(run.length, 12);
  eq(new Set(run.map((x) => x.domain)).size, 3);
});
test("the mock run only draws from domains that have questions", () => {
  const items = many(10, "numbers").concat(many(10, "howto"));
  const run = C.buildMockRun({ items, itemState: {}, runNo: 1, seed: "a", size: 12 });
  ok(run.every((x) => x.domain === "numbers" || x.domain === "howto"),
    "a domain with no questions must never appear");
  eq(new Set(ids(run)).size, run.length);
});
test("the mock run fills even when one domain holds a single question", () => {
  const items = many(20, "numbers").concat(many(1, "grammar"));
  const run = C.buildMockRun({ items, itemState: {}, runNo: 1, seed: "a", size: 12 });
  eq(run.length, 12);
  eq(run.filter((x) => x.domain === "grammar").length, 1);
});
test("the mock run leans on her weakest domain", () => {
  const strong = many(6, "numbers"), weak = many(6, "sounds");
  const run = C.buildMockRun({
    items: strong.concat(weak), itemState: stateFor(strong, RIGHT), runNo: 2, seed: "a", size: 6,
  });
  ok(run.filter((x) => x.domain === "sounds").length >= 3,
    "at least half the mock run should come from the domain she knows least");
});
test("the mock run of no questions is empty, not a crash", () => {
  eq(C.buildMockRun({ items: [], itemState: {}, runNo: 1, seed: "a", size: 12 }), []);
});
test("the mock run never repeats a question", () => {
  const items = many(4, "numbers").concat(many(4, "letters"));
  const run = C.buildMockRun({ items, itemState: {}, runNo: 1, seed: "a", size: 20 });
  eq(run.length, 8);
  eq(new Set(ids(run)).size, 8);
});

// ---- keeping her runs, so a grown-up can go over them later ----

const qItem = (id, domain, ask, answer, extra = {}) =>
  ({ id, domain, ask, answer, choices: [answer, "x", "y", "z"], ...extra });
const REC = (no, day, mock = false) => C.newRunRecord({ no, day, mock });
/** A finished record, built the way check.js builds one. */
const runOf = (no, day, pairs, mock = false) =>
  pairs.reduce((r, [it, picked]) => C.noteAnswer(r, it, picked), REC(no, day, mock));

test("a new run record knows which run it is, the day, and whether it was the mock", () => {
  eq(C.newRunRecord({ no: 3, day: "2026-12-09", mock: true }),
    { no: 3, day: "2026-12-09", mock: true, answers: [] });
});
test("a new run record defaults to not the mock", () => {
  eq(C.newRunRecord({ no: 1, day: "2026-12-09" }).mock, false);
});
test("noteAnswer keeps the question, her answer, and the right one", () => {
  const r = C.noteAnswer(REC(1, "2026-12-09"), qItem("numbers:a", "numbers", "Which is more?", "42"), "17");
  eq(r.answers.length, 1);
  eq(r.answers[0], { id: "numbers:a", domain: "numbers", ask: "Which is more?", answer: "42",
    picked: "17", right: false, choices: ["42", "x", "y", "z"] });
});
test("noteAnswer marks a right answer right", () => {
  const r = C.noteAnswer(REC(1, "d"), qItem("numbers:a", "numbers", "?", "42"), "42");
  eq(r.answers[0].right, true);
});
test("noteAnswer keeps the passage title, so a grown-up knows which story it was", () => {
  const it = qItem("story:a", "story", "Who lost it?", "Sam", { passage: { title: "The Lost Cap", text: "..." } });
  eq(C.noteAnswer(REC(1, "d"), it, "Sam").answers[0].title, "The Lost Cap");
});
test("noteAnswer stores no title when there is no passage", () => {
  const r = C.noteAnswer(REC(1, "d"), qItem("numbers:a", "numbers", "?", "42"), "42");
  eq("title" in r.answers[0], false);
});
test("noteAnswer leaves the record it was given alone", () => {
  const first = REC(1, "d");
  C.noteAnswer(first, qItem("numbers:a", "numbers", "?", "42"), "42");
  eq(first.answers.length, 0);
});
test("noteAnswer compares as text, so a number answer still counts", () => {
  const r = C.noteAnswer(REC(1, "d"), qItem("numbers:a", "numbers", "?", 42), 42);
  eq(r.answers[0].right, true);
  eq(r.answers[0].picked, "42");
});

test("saveRunRecord adds a run to an empty log", () => {
  const log = C.saveRunRecord([], runOf(1, "2026-12-09", [[qItem("a", "numbers", "?", "1"), "1"]]));
  eq(log.length, 1); eq(log[0].no, 1);
});
test("saveRunRecord copes with a log that is not there yet", () => {
  eq(C.saveRunRecord(undefined, REC(1, "d")).length, 1);
});
test("saveRunRecord replaces the same run instead of adding it twice", () => {
  const it = qItem("a", "numbers", "?", "1");
  let log = C.saveRunRecord([], C.noteAnswer(REC(4, "d"), it, "1"));
  log = C.saveRunRecord(log, runOf(4, "d", [[it, "1"], [qItem("b", "numbers", "?", "2"), "9"]]));
  eq(log.length, 1);
  eq(log[0].answers.length, 2);
});
test("saveRunRecord keeps the newest runs and drops the oldest", () => {
  let log = [];
  for (let n = 1; n <= 30; n++) log = C.saveRunRecord(log, REC(n, "d"), 24);
  eq(log.length, 24);
  eq(log[0].no, 7);
  eq(log[log.length - 1].no, 30);
});
test("saveRunRecord keeps runs in order even if one arrives late", () => {
  let log = C.saveRunRecord([], REC(5, "d"));
  log = C.saveRunRecord(log, REC(2, "d"));
  eq(log.map((r) => r.no), [2, 5]);
});
test("a run she stopped early keeps only what she answered", () => {
  const r = runOf(1, "d", [[qItem("a", "numbers", "?", "1"), "1"], [qItem("b", "numbers", "?", "2"), "2"]]);
  eq(C.saveRunRecord([], r)[0].answers.length, 2);
});

test("reviewOf on no runs at all", () => {
  eq(C.reviewOf([]), { runs: 0, answered: 0, right: 0, byDomain: {}, weakest: [] });
});
test("reviewOf copes with a log that is not there yet", () => {
  eq(C.reviewOf(undefined).runs, 0);
});
test("reviewOf counts every run and every answer", () => {
  const log = [
    runOf(1, "d1", [[qItem("a", "numbers", "?", "1"), "1"], [qItem("b", "numbers", "?", "2"), "9"]]),
    runOf(2, "d2", [[qItem("c", "letters", "?", "v"), "v"]]),
  ];
  const r = C.reviewOf(log);
  eq(r.runs, 2); eq(r.answered, 3); eq(r.right, 2);
});
test("reviewOf splits the score by area", () => {
  const log = [runOf(1, "d", [
    [qItem("a", "numbers", "?", "1"), "1"],
    [qItem("b", "numbers", "?", "2"), "9"],
    [qItem("c", "letters", "?", "v"), "v"],
  ])];
  eq(C.reviewOf(log).byDomain, { numbers: { right: 1, total: 2 }, letters: { right: 1, total: 1 } });
});
test("reviewOf puts the area she is worst at first", () => {
  const log = [runOf(1, "d", [
    [qItem("a", "letters", "?", "v"), "v"],
    [qItem("b", "letters", "?", "z"), "z"],
    [qItem("c", "numbers", "?", "1"), "9"],
    [qItem("d", "numbers", "?", "2"), "9"],
    [qItem("e", "sounds", "?", "s"), "s"],
    [qItem("f", "sounds", "?", "t"), "9"],
  ])];
  eq(C.reviewOf(log).weakest, ["numbers", "sounds", "letters"]);
});

test("missedItems lists only the ones she got wrong", () => {
  const log = [runOf(1, "d", [
    [qItem("a", "numbers", "Which is more?", "42"), "17"],
    [qItem("b", "numbers", "Which is less?", "9"), "9"],
  ])];
  const missed = C.missedItems(log);
  eq(missed.length, 1);
  eq(missed[0].ask, "Which is more?");
  eq(missed[0].answer, "42");
  eq(missed[0].picked, "17");
});
test("missedItems counts a question she got wrong more than once", () => {
  const it = qItem("a", "numbers", "Which is more?", "42");
  const log = [runOf(1, "d1", [[it, "17"]]), runOf(2, "d2", [[it, "9"]])];
  const missed = C.missedItems(log);
  eq(missed.length, 1);
  eq(missed[0].times, 2);
  eq(missed[0].picked, "9", "shows what she picked the last time");
  eq(missed[0].day, "d2");
});
test("missedItems puts the most-missed question first", () => {
  const a = qItem("a", "numbers", "A?", "1"), b = qItem("b", "numbers", "B?", "2");
  const log = [runOf(1, "d1", [[a, "9"], [b, "9"]]), runOf(2, "d2", [[b, "9"]])];
  eq(C.missedItems(log).map((m) => m.id), ["b", "a"]);
});
test("missedItems forgets one she has since got right", () => {
  const it = qItem("a", "numbers", "A?", "1");
  const log = [runOf(1, "d1", [[it, "9"]]), runOf(2, "d2", [[it, "1"]])];
  eq(C.missedItems(log), []);
});
test("missedItems returns at most what it is asked for", () => {
  const log = [runOf(1, "d", Array.from({ length: 12 }, (_, i) => [qItem("q" + i, "numbers", "?", "1"), "9"]))];
  eq(C.missedItems(log, 5).length, 5);
});

// Grammar questions all read "Which one is a doing word, a verb?", so the question text
// alone does not say which one she met. Without the choices a grown-up cannot tell three
// different questions apart, and "she picked pen, the answer is grow" reads as if those
// were the only two options.
test("noteAnswer keeps the four choices she was shown", () => {
  const it = { id: "grammar:a", domain: "grammar", ask: "Which one is a doing word, a verb?",
    answer: "grow", choices: ["grow", "pen", "sister", "nose"] };
  eq(C.noteAnswer(REC(1, "d"), it, "pen").answers[0].choices, ["grow", "pen", "sister", "nose"]);
});
test("noteAnswer stores the choices as text", () => {
  const it = { id: "numbers:a", domain: "numbers", ask: "?", answer: 42, choices: [42, 17, 9, 80] };
  eq(C.noteAnswer(REC(1, "d"), it, 17).answers[0].choices, ["42", "17", "9", "80"]);
});
test("noteAnswer copes with a question that has no choices listed", () => {
  const it = { id: "x:a", domain: "numbers", ask: "?", answer: "1" };
  eq(C.noteAnswer(REC(1, "d"), it, "1").answers[0].choices, []);
});
test("missedItems carries the choices through, so the list shows the real question", () => {
  const it = { id: "grammar:a", domain: "grammar", ask: "Which one is a doing word, a verb?",
    answer: "grow", choices: ["grow", "pen", "sister", "nose"] };
  eq(C.missedItems([runOf(1, "d", [[it, "pen"]])])[0].choices, ["grow", "pen", "sister", "nose"]);
});
test("two grammar questions that read the same stay separate in missedItems", () => {
  const a = { id: "grammar:a", domain: "grammar", ask: "Which one is a doing word, a verb?", answer: "grow", choices: ["grow", "pen"] };
  const b = { id: "grammar:b", domain: "grammar", ask: "Which one is a doing word, a verb?", answer: "climb", choices: ["climb", "leg"] };
  const missed = C.missedItems([runOf(1, "d", [[a, "pen"], [b, "leg"]])]);
  eq(missed.length, 2);
  eq(missed.map((m) => m.answer).sort(), ["climb", "grow"]);
});
