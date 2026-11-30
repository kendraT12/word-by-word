// Word by Word: pure lesson logic. No browser or Claude dependencies.

// ---------- Dates (plain "YYYY-MM-DD" keys, local calendar days) ----------

export function todayKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}

function toUTC(key) {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDays(key, n) {
  return new Date(toUTC(key) + n * 86400000).toISOString().slice(0, 10);
}

export function daysBetween(a, b) {
  return Math.round((toUTC(b) - toUTC(a)) / 86400000);
}

// ---------- Word state ----------

const STEPS_OF_ROUTINE = ["say", "spell", "mean", "story"];

const FRESH = { status: "new", firstTry: false, lastLesson: 0, helps: 0, seen: 0, lastSeen: null };

/** A word or fact the app has just met, in the one shape everything understands.
 *
 *  The first-day checks seed records directly, and before this they wrote the old shape by
 *  hand — one of them with a `slow: true` that nothing reads any more. One constructor, so
 *  a screen can never seed a record the engine has stopped believing in. */
export function newRecord(status, over = {}) {
  return { ...FRESH, status, ...over };
}

/** Her words as they were saved before one-word-one-go, brought over.
 *
 *  The old shape carried a review ladder (`lvl`, `due`) and a `slow` flag. The flag is the
 *  one that mattered: a word she could read but sounded out was marked `slow`, and a slow
 *  word was never taught again — only drilled for speed. Her lesson had been serving the
 *  same handful of words since about day four because of it.
 *
 *  So a slow word becomes plainly `practicing`: due to be taught, which is the unlock. A
 *  learned word stays learned and is credited as a first-try read, because under the old
 *  rules that is the only way it could have got there.
 *
 *  Idempotent, because boot may run it twice. */
export function migrateWords(words) {
  const keep = { learned: 1, placed: 1, new: 1 };
  const out = {};
  for (const w of Object.keys(words || {})) {
    const s = words[w] || {};
    const status = keep[s.status] ? s.status : "practicing";
    out[w] = {
      status,
      firstTry: status === "learned" ? (s.firstTry === undefined ? true : !!s.firstTry) : false,
      lastLesson: s.lastLesson || 0,
      seen: s.seen || 0,
      helps: s.helps || 0,
      lastSeen: s.lastSeen || null,
    };
  }
  return out;
}

/** The lesson counters the cooldown counts in. Seeded from the days she has already
 *  practised, so nothing she has learned is held back by a cooldown it never had. */
export function migrateProfile(profile, days) {
  if (!profile) return profile;
  const out = { ...profile };
  const log = days || {};
  const keys = Object.keys(log);
  if (out.lessons === undefined) {
    out.lessons = keys.filter((k) => ((log[k].practiced || []).length || log[k].minutes)).length;
  }
  if (out.mathLessons === undefined) {
    out.mathLessons = keys.filter((k) => (log[k].mathMinutes || log[k].mathAnswered)).length;
  }
  return out;
}

/** One answer, one rule: she read the word whole, with no help.
 *
 *  That is the only thing that finishes a word. Sounding it out is not a mistake and never
 *  counts as needing help — it just means the word is not finished yet, so it goes to the
 *  back of today's lesson and gets asked again before she leaves.
 *
 *  `steps` names the steps of the routine and `firstTryStep` the one that must be read
 *  whole, so the maths routine (tried, family, why, problem) uses the same rule as the
 *  reading one. */
const helpsIn = (result, steps) => steps.filter((k) => result[k] === "help").length;
const readWhole = (result, steps, firstTryStep) =>
  helpsIn(result, steps) === 0 && result[firstTryStep] === "ok";

/** Every rule below writes the same six fields and nothing else, so no record carries a
 *  leftover from the review ladder that used to live here. */
function touched(prev, today, lessonNo, extraHelps) {
  const p = prev || FRESH;
  return {
    helps: (p.helps || 0) + extraHelps,
    seen: (p.seen || 0) + 1,
    lastSeen: today,
    lastLesson: lessonNo,
  };
}

/** Her first go at a word in this lesson. */
export function applyRoutine(prev, result, today, lessonNo, steps = STEPS_OF_ROUTINE, firstTryStep = "say") {
  const base = touched(prev, today, lessonNo, helpsIn(result, steps));
  return readWhole(result, steps, firstTryStep)
    ? { ...base, status: "learned", firstTry: true }
    : { ...base, status: "practicing", firstTry: false };
}

/** Her second go, at the back of the same lesson. Reading it whole here finishes the word
 *  — but not as a first try, which is the distinction the parent corner reports on. Still
 *  stuck, and it carries into the next lesson to be taught again. */
export function applyRetry(prev, result, today, lessonNo, steps = STEPS_OF_ROUTINE, firstTryStep = "say") {
  const base = touched(prev, today, lessonNo, helpsIn(result, steps));
  return readWhole(result, steps, firstTryStep)
    ? { ...base, status: "learned", firstTry: false }
    : { ...base, status: "practicing", firstTry: false };
}

/** quality: "ok" read whole, "slow" sounded out first, "miss" could not read it. */
const asQuality = (q) => (q === true ? "ok" : q === false ? "miss" : q);

/** The quick ask: just read it. This is the random pop-up round, and the maths Fast Facts.
 *  Reading it keeps it finished and restarts its cooldown; anything else sends it back to
 *  be taught, which is the whole reason the pop-ups exist. */
export function applyQuick(prev, quality, today, lessonNo) {
  const q = asQuality(quality);
  const base = touched(prev, today, lessonNo, q === "miss" ? 1 : 0);
  if (q !== "ok") return { ...base, status: "practicing", firstTry: false };
  const wasFirstTry = prev && prev.firstTry !== undefined ? !!prev.firstTry : true;
  return { ...base, status: "learned", firstTry: wasFirstTry };
}

/** The two numbers her mother asks for, kept apart.
 *
 *  `instant` is the one that matters: words she read whole on her first go, knowing them
 *  cold. `secondGo` is words she finished, but only after coming round again — read, not
 *  yet known. `practising` is what is still waiting to be taught.
 *
 *  Scheduling stopped caring about the difference, on purpose. Reporting never will. */
export function fluencyCounts(words) {
  let instant = 0, secondGo = 0, practising = 0;
  for (const w of Object.keys(words || {})) {
    const s = words[w];
    if (!s) continue;
    if (s.status === "learned") { if (s.firstTry) instant++; else secondGo++; }
    else if (s.status === "practicing") practising++;
  }
  return { instant, secondGo, practising };
}

// ---------- Text helpers ----------

/** Lowercase words; apostrophes kept, other punctuation dropped. */
export function tokens(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .split(/[^a-z0-9']+/)
    .map((t) => t.replace(/^'+|'+$/g, ""))
    .filter(Boolean);
}

export function editDistance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** Did what the app heard contain the target word? Lenient for long words and same-sound words. */
export function matchSpoken(heard, target, homophones = {}) {
  const want = String(target).toLowerCase();
  const same = (homophones[want] || homophones[target] || []).map((h) => String(h).toLowerCase());
  return tokens(heard).some(
    (t) => t === want || same.includes(t) || (want.length >= 6 && editDistance(t, want) <= 1)
  );
}

/** Words in a text that are not in the allowed set (each listed once, in order). */
export function offListWords(text, allowed) {
  const out = [];
  for (const t of tokens(text)) {
    const base = t.endsWith("'s") ? t.slice(0, -2) : t;
    if (allowed.has(t) || allowed.has(base)) continue;
    if (!out.includes(t)) out.push(t);
  }
  return out;
}

export const CHUNKS = ["igh", "tch", "sh", "ch", "th", "wh", "ck", "ng", "ee", "ea", "ai", "ay", "oa", "ow",
  "ar", "or", "er", "ir", "ur", "oo", "ou", "oi", "oy"];

function longestAt(word, i, list) {
  const lower = word.toLowerCase();
  let best = "";
  for (const c of list) if (c.length > best.length && lower.startsWith(c, i)) best = c;
  return best;
}

/** Split a word into the parts she says one at a time: "ship" -> sh, i, p. */
export function soundChunks(word, chunks = CHUNKS) {
  const out = [];
  for (let i = 0; i < word.length; ) {
    const len = longestAt(word, i, chunks).length || 1;
    out.push(word.slice(i, i + len));
    i += len;
  }
  return out;
}

/** Split a word into plain and highlighted runs for the step's pattern letters. */
export function highlightParts(word, pats) {
  const out = [];
  let plain = "";
  for (let i = 0; i < word.length; ) {
    const len = longestAt(word, i, pats).length;
    if (len) {
      if (plain) { out.push({ t: plain, hi: false }); plain = ""; }
      out.push({ t: word.slice(i, i + len), hi: true });
      i += len;
    } else { plain += word[i]; i++; }
  }
  if (plain) out.push({ t: plain, hi: false });
  return out;
}

// ---------- Shuffling, and the random pop-up draw ----------

/** A seeded shuffle: the same seed gives the same order, every time and everywhere. With
 *  no seed it falls back to Math.random, which is what the answer-button shuffles want. */
export function shuffle(list, seed = "") {
  const out = list.slice();
  let n = 0;
  for (let i = 0; i < seed.length; i++) n = (n * 31 + seed.charCodeAt(i)) >>> 0;
  const rnd = () => { n = (n * 1103515245 + 12345) >>> 0; return seed ? n / 4294967296 : Math.random(); };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** How many words a lesson teaches, counting the ones carried over from last time first. */
export const TAUGHT_PER_LESSON = 4;
/** How many finished words pop up for a quick read. */
export const POPUPS_PER_LESSON = 3;
/** How many lessons must pass before a finished word is eligible to pop up again.
 *
 *  This is what makes "not back to back" a rule rather than a hope. It is counted in
 *  lessons, not days, so two lessons in one day are two lessons and a weekend off costs
 *  her nothing. */
export const POPUP_COOLDOWN = 3;

/** Finished words she has not met for POPUP_COOLDOWN lessons, drawn at random.
 *
 *  Random, not oldest-first: as the pool grows, any one word turns up less often by
 *  itself, which is the point — the early words fade without anyone deciding they are
 *  done. The pool is sorted before the shuffle so the draw depends on the seed alone and
 *  not on the order her words happen to be stored in. */
export function drawPopups(words, lessonNo, seed, n = POPUPS_PER_LESSON) {
  const pool = Object.keys(words || {})
    .filter((w) => {
      const s = words[w];
      return s && s.status === "learned" && (lessonNo - (s.lastLesson || 0)) >= POPUP_COOLDOWN;
    })
    .sort();
  return shuffle(pool, String(seed || "")).slice(0, n);
}

/** Words waiting from last lesson, the longest unseen first. These are taught again. */
export function carriedWords(words) {
  return Object.keys(words || {})
    .filter((w) => words[w] && words[w].status === "practicing")
    .sort((a, b) => {
      const sa = words[a].lastSeen || "", sb = words[b].lastSeen || "";
      return sa !== sb ? (sa < sb ? -1 : 1) : a < b ? -1 : 1;
    });
}

// ---------- Lesson builder ----------

const statusOf = (words, w) => (words[w] && words[w].status) || "new";

/** Still worth teaching: never met, or met and not finished.
 *
 *  This used to exclude a word she could read but sounded out, which is how her lesson
 *  came to serve the same handful of words every day for weeks. Nothing is locked out of
 *  teaching any more. */
const isOpen = (words, w) => {
  const st = statusOf(words, w);
  return st === "new" || st === "practicing";
};

/** Entries she has never met, in list order.
 *
 *  Words she has met and not finished come back through `carriedWords`, which spans every
 *  list she has touched, so nothing is ever served from two buckets at once. */
function nextToTeach(entries, words, n) {
  if (n <= 0) return [];
  return entries.map((e) => e.w).filter((w) => statusOf(words, w) === "new").slice(0, n);
}

const STEP_WORDS_PER_LESSON = 3;
const PLACED_PER_LESSON = 3;

export function buildLesson({ profile, words, content, today, lessonNo = 0, seed = "" }) {
  const stepDef = content.STEPS[profile.step - 1];
  const stepEntries = stepDef.words;

  // Words waiting from last lesson lead, because they are the ones she is closest to
  // finishing. They never fill the whole budget: one slot is always kept for something
  // new, so a backlog can never stall her the way it did before.
  const carried = carriedWords(words).slice(0, TAUGHT_PER_LESSON - 1);
  const room = Math.min(STEP_WORDS_PER_LESSON, TAUGHT_PER_LESSON - carried.length);
  const newWords = nextToTeach(stepEntries, words, room);

  const fast = (profile.recentHelpFree || []).length === 3 && profile.recentHelpFree.every(Boolean);
  const sight = nextToTeach(content.SIGHT, words, 1);
  const everyday = nextToTeach(content.EVERYDAY, words, fast ? 2 : 1);

  const inOrder = content.STEPS.flatMap((s) => s.words).concat(content.SIGHT, content.EVERYDAY);
  const placed = inOrder.map((e) => e.w).filter((w) => statusOf(words, w) === "placed").slice(0, PLACED_PER_LESSON);

  // Finished words, drawn at random, never one she is already meeting today.
  const busy = new Set([...carried, ...newWords, ...placed, ...sight, ...everyday]);
  const popups = drawPopups(words, lessonNo, seed).filter((w) => !busy.has(w));

  const introduced = profile.introduced || [];
  const byWord = Object.fromEntries(stepEntries.map((e) => [e.w, e]));
  const firstUntaught = newWords.concat(carried).map((w) => byWord[w]).find((e) => e && e.pat && !introduced.includes(e.pat));
  const introPattern = firstUntaught ? firstUntaught.pat : null;
  let introWords = [];
  if (introPattern) {
    const samePat = stepEntries.filter((e) => e.pat === introPattern).map((e) => e.w);
    introWords = samePat.filter((w) => !newWords.includes(w)).slice(0, 4);
    if (!introWords.length) introWords = samePat.slice(0, 4);
  }

  return { step: profile.step, carried, newWords, placed, sight, everyday, popups, introPattern, introWords };
}

// ---------- Progression ----------

export function stepProgress(step, words, content) {
  const entries = content.STEPS[step - 1].words;
  const learned = entries.filter((e) => statusOf(words, e.w) === "learned").length;
  return { learned, total: entries.length, pct: entries.length ? learned / entries.length : 0 };
}

export function canAdvance(step, words, content, storyHelps) {
  if (step >= content.STEPS.length) return false;
  return stepProgress(step, words, content).pct >= 0.8 && storyHelps <= 2;
}

export function isStuck(profile, dayKeys) {
  return dayKeys.filter((d) => d >= profile.stepStartedDay).length >= 15;
}

/** Starting step from the first-day check: the first step where she missed 2 or more words. */
/** The furthest the first-day check may place her. Steps past this one are earned by
 *  reading, never handed out for knowing letter sounds: a child can know every sound
 *  and still not read a contraction. */
export const MAX_PLACEMENT_STEP = 10;

/** Was that step or level too hard for her?
 *
 *  Two misses is too hard, as it always was. The second half is for a check a grown-up
 *  stopped in the middle: with only one word answered, one miss is not "two misses", and
 *  the step would have read as PASSED — placing her above the very word she just missed.
 *  Missing half of what she was actually asked is too hard, however few that was. */
const tooHard = (scores) => {
  const misses = scores.filter((x) => !x).length;
  return misses >= 2 || (misses >= 1 && misses * 2 >= scores.length);
};

export function placementStep(stepScores, top = MAX_PLACEMENT_STEP) {
  const cap = Math.min(top, MAX_PLACEMENT_STEP);
  const ids = Object.keys(stepScores).map(Number).sort((a, b) => a - b);
  // A check stopped before she read anything tells us nothing, so it starts her at the
  // beginning. Guessing high here would drop a first-grader into 2nd-grade words.
  if (!ids.length) return 1;
  for (const id of ids) if (tooHard(stepScores[id])) return Math.min(id, cap);
  // She passed every step she was asked, so she starts on the one after it.
  return Math.min(ids[ids.length - 1] + 1, cap);
}

// ---------- Parent insights ----------

/** Words per minute. A read under 1.5s is a stray tap, not a reading, and counts as nothing. */
export const MIN_READ_MS = 1500;
export const MAX_WPM = 400;
export function wpm(wordCount, ms) {
  if (!(ms >= MIN_READ_MS)) return 0;
  return Math.min(MAX_WPM, Math.round(wordCount / (ms / 60000)));
}

export function tipForTonight(words) {
  let best = null;
  for (const w of Object.keys(words)) {
    const s = words[w];
    if (s.status !== "practicing" || !(s.helps > 0)) continue;
    if (!best || s.helps > words[best].helps) best = w;
  }
  if (!best) return null;
  const n = words[best].helps;
  return 'Practice "' + best + '": she needed help ' + n + (n === 1 ? " time." : " times.");
}

export function streak(dayKeys, today) {
  const done = new Set(dayKeys);
  let day = done.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (done.has(day)) { n++; day = addDays(day, -1); }
  return n;
}

/** Every word a Claude-written story may use without counting as too hard. */
export function allowedWords({ profile, words, content }) {
  const out = new Set();
  const add = (text) => tokens(text).forEach((t) => out.add(t));
  add(profile.name);
  (profile.favorites || []).forEach(add);
  (content.HELPERS || []).forEach(add);
  content.STEPS.slice(0, profile.step).forEach((s) => s.words.forEach((e) => add(e.w)));
  for (const w of Object.keys(words)) {
    if (words[w].status === "learned" || words[w].status === "placed") add(w);
  }
  return out;
}

// ---------- Choosing the story for today ----------

/** Every word the lessons teach, found by its lowercase spelling (January -> january). */
function taughtIndex(content) {
  const out = new Map();
  const add = (e) => out.set(e.w.toLowerCase(), e.w);
  content.STEPS.forEach((s) => s.words.forEach(add));
  (content.SIGHT || []).forEach(add);
  (content.EVERYDAY || []).forEach(add);
  return out;
}

/** The words in a text that the app teaches but she has not learned yet, in reading order.
 *  Helper words (a, in, it) are not taught one at a time, so they never count. */
export function unknownWords(text, words, content) {
  const taught = taughtIndex(content);
  const out = [];
  for (const t of tokens(text)) {
    const w = taught.get(t);
    if (!w || out.includes(t)) continue;
    const s = statusOf(words, w);
    if (s !== "learned" && s !== "placed") out.push(t);
  }
  return out;
}

/** The stories she can read today: every taught word in them is one she knows. */
export function readableStories(list, words, content) {
  return (list || []).filter((st) => unknownWords(st.text, words, content).length === 0);
}

/** Today's story. Her step's stories carry the sounds she is learning, so they lead;
 *  once she can read an everyday story (months, colors, days), one comes every other day. */
export function chooseStory({ step, words, content, stories, everydayStories, dayCount }) {
  const list = stories[step] || stories[1];
  const ready = readableStories(everydayStories, words, content);
  if (!ready.length) return list[dayCount % list.length];
  const turn = Math.floor(dayCount / 2);
  return dayCount % 2 === 1 ? ready[turn % ready.length] : list[turn % list.length];
}

/** How many of a story's words she has read so far, following along as she speaks. */
export function matchReadAlong(storyWords, heardTokens, homophones = {}) {
  let w = 0;
  for (const t of heardTokens) {
    if (w >= storyWords.length) break;
    if (matchSpoken(t, storyWords[w], homophones)) { w++; continue; }
    // She may have skipped a word; let the next one carry her past it.
    if (w + 1 < storyWords.length && matchSpoken(t, storyWords[w + 1], homophones)) w += 2;
  }
  return w;
}

/** A short note a grown-up can send themselves: where she is, in plain words. */
export function progressSummary({ profile, words, facts = {}, days, content, today }) {
  const practised = Object.keys(days).filter((k) => (days[k].practiced || []).length || days[k].minutes).sort();
  const { instant, secondGo, practising } = fluencyCounts(words);
  const waiting = carriedWords(words);
  const progress = stepProgress(profile.step, words, content);
  const stepDef = content.STEPS[profile.step - 1];
  const lastRead = practised.filter((d) => (days[d].storyWpm || []).some((n) => n > 0)).pop();
  const tip = tipForTonight(words);

  const lines = [
    profile.name + "'s reading — " + today,
    practised.length + (practised.length === 1 ? " day practiced" : " days practiced")
      + ", " + streak(practised, today) + " in a row",
    "Knew cold, first go: " + instant,
    "Got it on a second go: " + secondGo,
    "Still being taught: " + practising + (waiting.length ? " (" + waiting.slice(0, 6).join(", ") + ")" : ""),
    "Step " + profile.step + ": " + stepDef.name + " (" + progress.learned + " of " + progress.total + ")",
  ];
  if (lastRead) lines.push("Story speed: " + days[lastRead].storyWpm[0] + " then " + days[lastRead].storyWpm[1] + " words a minute");
  if (tip) lines.push(tip);

  // Her maths, when there is any. Same distinction as the reading: knowing is not working out.
  if (Object.keys(facts).length) {
    const f = fluencyCounts(facts);
    const speed = answerSpeed(days);
    lines.push("", "Maths — level " + (profile.mathLevel || 1));
    lines.push("Knows cold: " + f.instant);
    lines.push("Got it on a second go: " + f.secondGo);
    lines.push("Still being taught: " + f.practising);
    if (speed && speed.direction !== "new") {
      lines.push("Time to answer: " + (speed.now / 1000).toFixed(1) + "s, was " + (speed.before / 1000).toFixed(1) + "s");
    }
    const mtip = factTip(facts);
    if (mtip) lines.push(mtip);
    const fade = fadeNote(days);
    if (fade) lines.push(fade);
  }
  return lines.join("\n");
}

// ---------- Maths: scheduling facts, and building a maths lesson ----------
//
// A fact keys as "3+4" or "7-3", so everything above — applyRoutine, applyRetry,
// applyQuick, fluencyCounts — stores facts beside words untouched.
// `content` here is the maths content module: LEVELS, familyOf, keysOfLevel, levelById.

export const FAMILIES_PER_LESSON = 2;
export const FAST_FACTS_SIZE = 8;

/** The furthest the first-day maths check may place her. Levels past this one are earned
 *  by answering, never handed out for a good showing on the easy facts. */
export const MAX_PLACEMENT_LEVEL = 5;

export function mathPlacementLevel(levelScores, top = MAX_PLACEMENT_LEVEL) {
  const cap = Math.min(top, MAX_PLACEMENT_LEVEL);
  const ids = Object.keys(levelScores).map(Number).sort((a, b) => a - b);
  if (!ids.length) return 1;
  for (const id of ids) if (tooHard(levelScores[id])) return Math.min(id, cap);
  return Math.min(ids[ids.length - 1] + 1, cap);
}

const famKeys = (fam, content) => content.familyOf(fam[0], fam[1]);
const sameFam = (a, b) => a[0] === b[0] && a[1] === b[1];

/** A family still worth teaching: some fact in it is new, or she missed it.
 *  A fact she can work out but works out slowly is not here — that needs Fast Facts. */
function familyOpen(fam, facts, content) {
  return famKeys(fam, content).some((k) => isOpen(facts, k));
}
function familyStarted(fam, facts, content) {
  return famKeys(fam, content).some((k) => facts[k] && facts[k].status !== "new");
}
function familyLastSeen(fam, facts, content) {
  let last = "";
  for (const k of famKeys(fam, content)) {
    const s = facts[k];
    if (s && s.lastSeen && s.lastSeen > last) last = s.lastSeen;
  }
  return last;
}

/** Families to teach: ones she has started, longest untouched first, then unseen ones. */
function nextFamilies(families, facts, content, n) {
  const open = families.filter((f) => familyOpen(f, facts, content));
  const started = open
    .filter((f) => familyStarted(f, facts, content))
    .sort((a, b) => (familyLastSeen(a, facts, content) < familyLastSeen(b, facts, content) ? -1 : 1));
  const fresh = open.filter((f) => !familyStarted(f, facts, content));
  return started.concat(fresh).slice(0, n);
}

export function buildMathLesson({ profile, facts, content, today, lessonNo = 0, seed = "" }) {
  const levelId = Math.min(Math.max(1, profile.mathLevel || 1), content.LEVELS.length);
  const level = content.levelById(levelId);

  let newFamilies = nextFamilies(level.families, facts, content, FAMILIES_PER_LESSON);
  if (newFamilies.length < FAMILIES_PER_LESSON) {
    // Whatever earlier levels left behind. She moves up at 80%, so every level leaves a
    // few families untaught; they come back here once her own level has nothing open.
    // Facts the first-day check marked "placed" are not open, so they are not re-taught.
    const earlier = content.LEVELS.slice(0, levelId - 1)
      .flatMap((l) => l.families)
      .filter((f) => !newFamilies.some((g) => sameFam(g, f)));
    newFamilies = newFamilies.concat(
      nextFamilies(earlier, facts, content, FAMILIES_PER_LESSON - newFamilies.length)
    );
  }

  const busy = new Set(newFamilies.flatMap((f) => famKeys(f, content)));

  // Facts she has met and not finished, whose family is not being taught today. They have
  // had the explanation already, so what they need is the asking. Only facts she has MET
  // go here: the reading side can pad with untaught words because the same words are then
  // taught in the lesson, but here the facts taught today are different ones, so padding
  // would open her lesson with a run of facts she cannot do and is not about to learn.
  const carried = carriedWords(facts).filter((k) => !busy.has(k)).slice(0, FAST_FACTS_SIZE);
  for (const k of carried) busy.add(k);

  // Finished facts, drawn at random once their cooldown has passed.
  const popups = drawPopups(facts, lessonNo, seed).filter((k) => !busy.has(k));

  return { level: levelId, carried, newFamilies, popups };
}

/** How far through a level she is.
 *
 *  A level is measured on the facts it TEACHES — its own families — never on the ones it
 *  only drills again. Those belong to earlier levels, and a child the first-day check
 *  started at level 3 was never taught them, so counting them made the level's bar
 *  impossible to fill and left her there for good.
 *
 *  The last two levels teach nothing of their own, so they are measured on the facts they
 *  drill that she has actually met. */
export function levelProgress(levelId, facts, content) {
  const level = content.levelById(levelId);
  const own = level.families.flatMap((f) => famKeys(f, content));
  const met = (k) => { const st = statusOf(facts, k); return st !== "new" && st !== "placed"; };
  const keys = own.length ? own : level.drills.filter(met);
  const learned = keys.filter((k) => statusOf(facts, k) === "learned").length;
  return { learned, total: keys.length, pct: keys.length ? learned / keys.length : 0 };
}

export function canAdvanceLevel(levelId, facts, content) {
  if (levelId >= content.LEVELS.length) return false;
  const { total, pct } = levelProgress(levelId, facts, content);
  return total > 0 && pct >= 0.8;
}

/** Every fact below the level the first-day check put her on. She is assumed to know
 *  these, so they are marked "placed": not counted as learned, and never taught at her
 *  from scratch. The reading side places her skipped words the same way. */
export function placedBelowLevel(levelId, content) {
  const out = [];
  for (const level of content.LEVELS.slice(0, levelId - 1)) {
    for (const fam of level.families) for (const k of famKeys(fam, content)) if (!out.includes(k)) out.push(k);
  }
  return out;
}

/** Facts she gets wrong most often, worst first — what to practise tonight. */
export function hardestFacts(facts, n = 5) {
  return Object.keys(facts)
    .filter((k) => (facts[k].helps || 0) > 0 && facts[k].status !== "learned")
    .sort((a, b) => (facts[b].helps - facts[a].helps) || (a < b ? -1 : 1))
    .slice(0, n);
}

const FADE_SCORE = { ok: 0, slow: 1, miss: 2, help: 2 };

/** Does she tail off within a sitting? Compares the last third of each session against
 *  its first third. This reports what it sees; it never shortens the lesson by itself. */
export function fadeNote(days, lookback = 5, needed = 4) {
  const usable = Object.keys(days)
    .sort()
    .filter((d) => (days[d].mathTrace || []).length >= 6)
    .slice(-lookback);
  if (usable.length < needed) return null;

  const mean = (list) => list.reduce((s, q) => s + (FADE_SCORE[q] || 0), 0) / list.length;
  const fadeMinutes = [];
  for (const d of usable) {
    const t = days[d].mathTrace;
    const third = Math.floor(t.length / 3);
    if (mean(t.slice(-third)) > mean(t.slice(0, third))) {
      fadeMinutes.push((days[d].mathMinutes || 0) * ((t.length - third) / t.length));
    }
  }
  if (fadeMinutes.length < needed) return null;

  fadeMinutes.sort((a, b) => a - b);
  const mins = Math.round(fadeMinutes[Math.floor(fadeMinutes.length / 2)]);
  if (!(mins > 0)) return null;
  return "She does well for about " + mins + " minutes, then it gets hard."
    + " A shorter sitting may teach her more.";
}

/** Twenty minutes is a time box, not a quota of work. The lesson asks this BETWEEN items
 *  only: an item already in hand is always finished, so she is never cut off part way
 *  through a fact. A session with no start time never ends itself. */
export const SESSION_MS = 20 * 60000;

export function sessionOver(startedAt, now, limitMs = SESSION_MS) {
  if (!startedAt) return false;
  return now - startedAt >= limitMs;
}

/** Is she getting quicker to answer? Compares the middle time-to-start of her last few
 *  maths days against the few before them. "new" means there is nothing to compare yet. */
export function answerSpeed(days, span = 3) {
  const keys = Object.keys(days).sort().filter((d) => (days[d].mathStartMs || []).length);
  if (keys.length < 2) return null;
  const mid = (list) => { const s = list.slice().sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
  const dayMid = (d) => mid(days[d].mathStartMs);
  const recent = mid(keys.slice(-span).map(dayMid));
  const older = keys.slice(-span * 2, -span).map(dayMid);
  if (!older.length) return { now: Math.round(recent), before: null, direction: "new" };
  const before = mid(older);
  const direction = recent < before * 0.9 ? "faster" : recent > before * 1.1 ? "slower" : "same";
  return { now: Math.round(recent), before: Math.round(before), direction };
}

/** The fact worth ten minutes tonight, said so a grown-up can act on it. */
export function factTip(facts) {
  const worst = hardestFacts(facts, 1)[0];
  if (!worst) return null;
  const n = facts[worst].helps;
  const pretty = worst.replace("+", " + ").replace("-", " − ");
  return "Practice " + pretty + ": she needed help " + n + (n === 1 ? " time." : " times.");
}

// ---------- Setting the bar from what she actually does ----------

/** Fewest answers worth drawing a conclusion from. */
export const MIN_TIMED = 12;

/**
 * Where her own answers divide.
 *
 * A child answering a page of facts produces two clumps of times: the ones she knows,
 * which come back in about the same short time every time, and the ones she works out,
 * which take several times longer. The bar belongs in the gap between them.
 *
 * This finds the split that leaves both clumps tightest, and reports it — it never
 * applies it. Both bars in this app were invented by someone who had never watched her;
 * this is how they stop being invented.
 *
 * Returns null when there is nothing to say: too few answers, no real gap, or a gap that
 * rests on one or two stray times.
 */
export function suggestedBar(times, { min = 2000, max = 8000, needed = MIN_TIMED, ratio = 1.6, side = 3 } = {}) {
  const xs = (times || []).filter((t) => t > 0).sort((a, b) => a - b);
  const n = xs.length;
  if (n < needed || n < side * 2) return null;

  // Running totals, so every candidate split is one subtraction rather than a loop.
  const sum = [0], square = [0];
  for (let i = 0; i < n; i++) { sum.push(sum[i] + xs[i]); square.push(square[i] + xs[i] * xs[i]); }
  const spread = (a, b) => {
    const k = b - a;
    if (k <= 0) return 0;
    const s = sum[b] - sum[a];
    return square[b] - square[a] - (s * s) / k;
  };

  let best = null;
  for (let i = side; i <= n - side; i++) {
    const v = spread(0, i) + spread(i, n);
    if (best === null || v < best.v) best = { v, i };
  }
  if (best === null) return null;

  const lo = xs.slice(0, best.i), hi = xs.slice(best.i);
  const middle = (list) => list[Math.floor(list.length / 2)];
  const fast = middle(lo), slow = middle(hi);
  // Two clumps only count as two if the slow one is clearly slower.
  if (!(slow >= fast * ratio)) return null;

  const gap = Math.round((lo[lo.length - 1] + hi[0]) / 2);
  return { n, fast: Math.round(fast), slow: Math.round(slow), split: Math.max(min, Math.min(max, gap)) };
}
