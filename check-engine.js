// The Big Check: which questions she gets, and how a run is scored.
//
// This file is pure. It knows nothing about the DOM, the store, or the reading side.
// Everything the reading and maths ladders do is left alone; a check run is built from
// its own per-item record, kept on `profile.check.items`.
//
// The one rule that differs from her lessons: inside a run, nothing comes back. The real
// test moves on and never returns, so this does too.

import { shuffle } from "./engine.js";

/** Questions in an ordinary run. Twelve is about ten minutes for her. */
export const RUN_SIZE = 12;
/** Questions in a mock run — longer, because the real test is long. */
export const MOCK_SIZE = 20;

const FRESH = { seen: 0, right: 0, wrong: 0, lastRun: 0 };

export function freshItemState() { return { ...FRESH }; }

/** What one answer does to an item's record. */
export function applyAnswer(prev, correct, runNo) {
  const p = prev || FRESH;
  return {
    seen: (p.seen || 0) + 1,
    right: (p.right || 0) + (correct ? 1 : 0),
    wrong: (p.wrong || 0) + (correct ? 0 : 1),
    lastRun: runNo,
  };
}

// Lower sorts first. Never seen, then got wrong, then got right — and anything she saw
// in the run just before sinks below all of it, so two days running are not the same
// twelve questions. It sinks rather than drops out, so a small pool still fills a run.
const RECENT = 100;
function rankOf(st, runNo) {
  const s = st || FRESH;
  const tier = !s.seen ? 0 : s.wrong > 0 ? 1 : 2;
  const justAsked = s.lastRun > 0 && s.lastRun === runNo - 1 ? RECENT : 0;
  return justAsked + tier;
}

function ordered(items, itemState, runNo, seed) {
  // Shuffled first, then sorted: the sort is stable, so equally-ranked questions come
  // out in the seed's order and a different day deals a different set, not just a
  // different order of the same set.
  return shuffle(items, String(seed || "")).sort((a, b) => {
    const ra = rankOf(itemState[a.id], runNo), rb = rankOf(itemState[b.id], runNo);
    if (ra !== rb) return ra - rb;
    const la = (itemState[a.id] || FRESH).lastRun, lb = (itemState[b.id] || FRESH).lastRun;
    return la - lb;
  });
}

/** The questions for one run. `domains` omitted means every domain. */
export function buildRun({ items, itemState = {}, runNo = 1, seed = "", size = RUN_SIZE, domains = null }) {
  const pool = domains ? (items || []).filter((x) => domains.includes(x.domain)) : (items || []);
  if (!pool.length || size <= 0) return [];
  return ordered(pool, itemState, runNo, seed).slice(0, size);
}

/** A run that spreads across every domain that has questions, leaning on her weakest. */
export function buildMockRun({ items, itemState = {}, runNo = 1, seed = "", size = MOCK_SIZE }) {
  const all = items || [];
  if (!all.length || size <= 0) return [];
  const present = [...new Set(all.map((x) => x.domain))];
  const weak = weakestDomains(all, itemState, present.length);
  // One pass per domain, weakest first, taking one question each time round, so a short
  // domain cannot starve the rest and a missing domain simply never appears.
  const queues = {};
  for (const d of weak) queues[d] = ordered(all.filter((x) => x.domain === d), itemState, runNo, seed);
  const out = [];
  while (out.length < size) {
    let took = 0;
    for (const d of weak) {
      if (out.length >= size) break;
      const next = queues[d].shift();
      if (next) { out.push(next); took++; }
    }
    if (!took) break;
  }
  return out;
}

/** How a finished run went. `answers` is [{item, correct}]. */
export function scoreRun(answers) {
  const byDomain = {};
  let right = 0;
  for (const a of answers || []) {
    const d = a.item.domain;
    if (!byDomain[d]) byDomain[d] = { right: 0, total: 0 };
    byDomain[d].total += 1;
    if (a.correct) { byDomain[d].right += 1; right += 1; }
  }
  return { total: (answers || []).length, right, byDomain };
}

/** Per domain: how many questions she has right and never wrong, out of how many. */
export function domainCounts(items, itemState = {}) {
  const out = {};
  for (const it of items || []) {
    if (!out[it.domain]) out[it.domain] = { known: 0, total: 0 };
    out[it.domain].total += 1;
    const s = itemState[it.id];
    if (s && s.right > 0 && !s.wrong) out[it.domain].known += 1;
  }
  return out;
}

/** Her weakest domains first, by the share she knows, ties by name. */
export function weakestDomains(items, itemState = {}, n = 3) {
  const counts = domainCounts(items, itemState);
  return Object.keys(counts)
    .sort((a, b) => {
      const sa = counts[a].known / counts[a].total, sb = counts[b].known / counts[b].total;
      return sa !== sb ? sa - sb : a < b ? -1 : 1;
    })
    .slice(0, n);
}

// ---------- keeping her runs, so a grown-up can go over them later ----------
//
// Her tallies above say how often she got a question right. They do not say what she
// picked instead, or when. A grown-up sitting down with her needs exactly that, so each
// run is also kept whole: every question, her answer, and the right one.
//
// Only the last LOG_CAP runs are kept. At a run a day that is about three weeks, which
// covers the stretch before the test, and it keeps the saved data small enough that
// writing it after every answer stays cheap.
export const LOG_CAP = 24;

/** An empty record for a run that is starting. */
export function newRunRecord({ no, day, mock = false }) {
  return { no, day, mock: !!mock, answers: [] };
}

/** The record with one more answer on it. Returns a new record; the old one is unchanged. */
export function noteAnswer(record, item, picked) {
  const answer = String(item.answer);
  const chose = String(picked);
  // The choices matter as much as the question: several questions share their wording
  // ("Which one is a doing word, a verb?"), and without the four she was shown, her
  // answer and the right one read as if they were the only two options.
  const row = { id: item.id, domain: item.domain, ask: item.ask, answer, picked: chose,
    right: chose === answer, choices: (item.choices || []).map(String) };
  // Which story or page it came from, so the question still makes sense out of context.
  if (item.passage && item.passage.title) row.title = item.passage.title;
  return { ...record, answers: [...record.answers, row] };
}

/** The log with this run saved into it.
 *
 *  A run already in the log is REPLACED, not added again: the run is saved after every
 *  answer, so that closing the app half way through still keeps what she did. */
export function saveRunRecord(log, record, cap = LOG_CAP) {
  const kept = (log || []).filter((r) => r && r.no !== record.no);
  return [...kept, record].sort((a, b) => a.no - b.no).slice(-cap);
}

/** Everything across her saved runs: totals, each area, and the areas to work on. */
export function reviewOf(log) {
  const runs = (log || []).filter((r) => r && Array.isArray(r.answers));
  const byDomain = {};
  let answered = 0, right = 0;
  for (const run of runs) {
    for (const a of run.answers) {
      answered++;
      if (a.right) right++;
      const d = (byDomain[a.domain] = byDomain[a.domain] || { right: 0, total: 0 });
      d.total++;
      if (a.right) d.right++;
    }
  }
  const weakest = Object.keys(byDomain).sort((x, y) => {
    const sx = byDomain[x].right / byDomain[x].total;
    const sy = byDomain[y].right / byDomain[y].total;
    return sx !== sy ? sx - sy : x < y ? -1 : 1;
  });
  return { runs: runs.length, answered, right, byDomain, weakest };
}

/** The questions she is still getting wrong, the most-missed first.
 *
 *  A question she has since got right drops off: the point is what to work on now, not
 *  a record of every slip. `picked` and `day` are from the last time she missed it. */
export function missedItems(log, n = 10) {
  const seen = new Map();
  for (const run of (log || []).filter((r) => r && Array.isArray(r.answers))) {
    for (const a of run.answers) {
      const prev = seen.get(a.id)
        || { id: a.id, domain: a.domain, ask: a.ask, answer: a.answer, title: a.title, choices: a.choices || [], times: 0 };
      if (a.right) {
        seen.set(a.id, { ...prev, lastRight: true });
      } else {
        seen.set(a.id, { ...prev, answer: a.answer, picked: a.picked, day: run.day, times: prev.times + 1, lastRight: false });
      }
    }
  }
  return [...seen.values()]
    .filter((m) => m.times > 0 && !m.lastRight)
    .sort((a, b) => (b.times - a.times) || (a.day < b.day ? 1 : a.day > b.day ? -1 : a.id < b.id ? -1 : 1))
    .slice(0, n)
    .map(({ lastRight, ...rest }) => rest);
}
