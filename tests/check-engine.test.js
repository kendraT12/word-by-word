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
