import { test, eq, ok } from "./t.js";
import * as K from "../check-content.js";
import * as W from "../content.js";

const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u;
const textOf = (it) => [it.ask, it.answer, ...it.choices, it.passage ? it.passage.title : "", it.passage ? it.passage.text : ""].join(" ");
const asks = (domain) => K.itemsOf(domain).map((x) => x.ask.toLowerCase());
const hasAsk = (domain, ...needles) =>
  asks(domain).some((a) => needles.every((n) => a.includes(n)));

// ---- shape: holds for every domain, as later tasks append to this file ----
test("every question has exactly four choices", () => {
  const bad = K.ITEMS.filter((x) => x.choices.length !== 4);
  eq(bad.map((x) => x.id), []);
});
test("every question's answer is one of its choices", () => {
  eq(K.ITEMS.filter((x) => !x.choices.includes(x.answer)).map((x) => x.id), []);
});
test("no question offers the same choice twice", () => {
  eq(K.ITEMS.filter((x) => new Set(x.choices).size !== 4).map((x) => x.id), []);
});
test("question ids are unique across every domain", () => {
  const seen = {}, dupes = [];
  for (const it of K.ITEMS) { if (seen[it.id]) dupes.push(it.id); seen[it.id] = 1; }
  eq(dupes, []);
});
test("every id is prefixed with its own domain", () => {
  eq(K.ITEMS.filter((x) => !x.id.startsWith(x.domain + ":")).map((x) => x.id), []);
});
test("every choice and answer is a string", () => {
  const bad = K.ITEMS.filter((x) => typeof x.answer !== "string" || x.choices.some((c) => typeof c !== "string"));
  eq(bad.map((x) => x.id), []);
});
test("every question belongs to a listed domain", () => {
  const known = K.DOMAINS.map((d) => d.id);
  eq(K.ITEMS.filter((x) => !known.includes(x.domain)).map((x) => x.id), []);
});
test("no question contains an emoji or an image", () => {
  const bad = K.ITEMS.filter((x) => EMOJI.test(textOf(x)) || /<img|<svg/i.test(textOf(x)));
  eq(bad.map((x) => x.id), []);
});
test("no question mentions an alligator or a crocodile", () => {
  const bad = K.ITEMS.filter((x) => /alligator|crocodile/i.test(textOf(x)));
  eq(bad.map((x) => x.id), []);
});
test("every domain in the list has at least one question", () => {
  eq(K.DOMAINS.filter((d) => !K.itemsOf(d.id).length).map((d) => d.id), []);
});
test("domainName gives the name she sees", () => {
  eq(K.domainName("numbers"), "Big numbers");
});

// ---- Big numbers ----
test("Big numbers asks how many tens, and how many ones", () => {
  ok(hasAsk("numbers", "how many tens"), "needs a tens question");
  ok(hasAsk("numbers", "how many ones"), "needs a ones question");
});
test("Big numbers asks expanded form in both directions", () => {
  ok(K.itemsOf("numbers").some((x) => x.id.startsWith("numbers:expand-to-number:")), "40 + 7 -> 47");
  ok(K.itemsOf("numbers").some((x) => x.id.startsWith("numbers:number-to-expand:")), "47 -> 40 + 7");
});
test("Big numbers asks ten more and ten less", () => {
  ok(hasAsk("numbers", "ten more"), "needs ten more");
  ok(hasAsk("numbers", "ten less"), "needs ten less");
});
test("Big numbers asks one more and one less", () => {
  ok(hasAsk("numbers", "one more"), "needs one more");
  ok(hasAsk("numbers", "one less"), "needs one less");
});
test("Big numbers asks skip counting by 2, by 5 and by 10", () => {
  for (const by of [2, 5, 10]) {
    ok(K.itemsOf("numbers").some((x) => x.id.startsWith("numbers:skip" + by + ":")), "needs skip counting by " + by);
  }
});
test("Big numbers asks what the more-than sign means, answered in words", () => {
  const it = K.itemsOf("numbers").find((x) => x.id === "numbers:sign-means:more");
  ok(it, "needs a 'what does > mean' question");
  ok(it.ask.includes(">"), "the question should show the sign");
  eq(it.answer, "is more than");
});
test("Big numbers asks what the less-than sign means, answered in words", () => {
  const it = K.itemsOf("numbers").find((x) => x.id === "numbers:sign-means:less");
  ok(it, "needs a 'what does < mean' question");
  eq(it.answer, "is less than");
});
test("Big numbers asks which comparison is true", () => {
  ok(K.itemsOf("numbers").some((x) => x.id.startsWith("numbers:which-true:")), "needs a 'which one is true' question");
});
test("Big numbers asks more-or-less with no sign at all, in words", () => {
  const it = K.itemsOf("numbers").find((x) => x.id.startsWith("numbers:more-words:"));
  ok(it, "needs a more-or-less question asked in words");
  ok(!/[<>]/.test(it.ask), "it must not use a sign: " + it.ask);
});
test("Big numbers counts on past a hundred", () => {
  ok(K.itemsOf("numbers").some((x) => x.id.startsWith("numbers:past100:")), "needs counting past 100");
});
test("Big numbers has at least 40 questions", () => {
  ok(K.itemsOf("numbers").length >= 40, "only " + K.itemsOf("numbers").length);
});

// ---- Letter sounds ----
const CONSONANTS = ["c", "p", "n", "m", "s", "t", "d", "l", "h", "f", "b", "g", "r", "w", "k", "j", "v", "y", "z", "qu"];
test("Letter sounds covers every consonant her class taught", () => {
  const items = K.itemsOf("letters");
  const missing = CONSONANTS.filter((c) => !items.some((x) => x.id === "letters:starts-with:" + c));
  eq(missing, []);
});
test("Letter sounds asks it both ways round", () => {
  ok(K.itemsOf("letters").some((x) => x.id.startsWith("letters:starts-with:")), "which word starts with v");
  ok(K.itemsOf("letters").some((x) => x.id.startsWith("letters:what-letter:")), "what letter does van start with");
});
test("Letter sounds asks about the end of a word too, since her class does encoding", () => {
  ok(K.itemsOf("letters").some((x) => x.id.startsWith("letters:ends-with:")), "needs an end-sound question");
});
test("every what-letter answer is a single letter, or qu", () => {
  const bad = K.itemsOf("letters").filter((x) => x.id.startsWith("letters:what-letter:"))
    .filter((x) => !/^(qu|[a-z])$/.test(x.answer));
  eq(bad.map((x) => x.id + "=" + x.answer), []);
});
test("a which-word-starts-with question never offers two words with that same letter", () => {
  const bad = K.itemsOf("letters").filter((x) => x.id.startsWith("letters:starts-with:")).filter((x) => {
    const letter = x.id.split(":")[2];
    return x.choices.filter((c) => c.toLowerCase().startsWith(letter)).length !== 1;
  });
  eq(bad.map((x) => x.id + " " + x.choices.join("/")), []);
});

// ---- Sounds you hear ----
test("Sounds you hear asks for a rhyme", () => {
  ok(K.itemsOf("sounds").some((x) => x.id.startsWith("sounds:rhyme:")), "needs rhyming");
});
test("Sounds you hear asks for the same starting sound", () => {
  ok(K.itemsOf("sounds").some((x) => x.id.startsWith("sounds:same-start:")), "needs alliteration");
});
test("Sounds you hear asks her to blend sounds into a word", () => {
  ok(K.itemsOf("sounds").some((x) => x.id.startsWith("sounds:blend:")), "needs blending");
});
test("Sounds you hear asks how many parts are in a word", () => {
  ok(K.itemsOf("sounds").some((x) => x.id.startsWith("sounds:parts:")), "needs syllable counting");
});
test("a rhyme question never offers two words that rhyme with the one asked", () => {
  const bad = K.itemsOf("sounds").filter((x) => x.id.startsWith("sounds:rhyme:")).filter((x) => {
    const stem = x.answer.slice(-2);
    return x.choices.filter((c) => c.endsWith(stem)).length !== 1;
  });
  eq(bad.map((x) => x.id + " " + x.choices.join("/")), []);
});
test("Letter sounds and Sounds you hear have at least 40 questions each", () => {
  ok(K.itemsOf("letters").length >= 40, "letters: " + K.itemsOf("letters").length);
  ok(K.itemsOf("sounds").length >= 40, "sounds: " + K.itemsOf("sounds").length);
});

// ---- True pages and How-to pages ----
const PASSAGE_DOMAINS = ["truepage", "howto"];
test("every page question carries its page, with a title and some text", () => {
  const bad = [];
  for (const d of PASSAGE_DOMAINS) {
    for (const it of K.itemsOf(d)) {
      if (!it.passage || !it.passage.title || !it.passage.text) bad.push(it.id);
    }
  }
  eq(bad, []);
});
test("every page has at least three sentences, so there is something to read", () => {
  const bad = [];
  for (const d of PASSAGE_DOMAINS) {
    for (const it of K.itemsOf(d)) {
      const sentences = it.passage.text.split(/[.!?]/).filter((x) => x.trim().length > 3);
      if (sentences.length < 3) bad.push(it.id + " has " + sentences.length);
    }
  }
  eq(bad, []);
});
test("every how-to page has numbered steps", () => {
  const bad = K.itemsOf("howto").filter((x) => !(/1\./.test(x.passage.text) && /2\./.test(x.passage.text) && /3\./.test(x.passage.text)));
  eq(bad.map((x) => x.id), []);
});
test("True pages asks what the title tells her", () => {
  ok(K.itemsOf("truepage").some((x) => x.id.startsWith("truepage:title:")), "needs a title question");
});
test("True pages asks what the page is mostly about", () => {
  ok(K.itemsOf("truepage").some((x) => x.id.startsWith("truepage:about:")), "needs a main-idea question");
});
test("True pages asks for a fact the page states", () => {
  ok(K.itemsOf("truepage").some((x) => x.id.startsWith("truepage:fact:")), "needs a detail question");
});
test("How-to pages asks what comes first, next and last", () => {
  for (const kind of ["first", "next", "last"]) {
    ok(K.itemsOf("howto").some((x) => x.id.startsWith("howto:" + kind + ":")), "needs a " + kind + " question");
  }
});
test("How-to pages asks what she needs", () => {
  ok(K.itemsOf("howto").some((x) => x.id.startsWith("howto:need:")), "needs a what-you-need question");
});
test("the two page domains cover her class's own units", () => {
  const titles = PASSAGE_DOMAINS.flatMap((d) => K.itemsOf(d).map((x) => x.passage.title.toLowerCase()));
  ok(titles.some((t) => /guard|mail|nurse|bus|fire/.test(t)), "needs a neighbourhood worker");
  ok(titles.some((t) => /sign|road|cross/.test(t)), "needs the safety-signs unit");
});
test("True pages and How-to pages have at least 15 questions each", () => {
  ok(K.itemsOf("truepage").length >= 15, "truepage: " + K.itemsOf("truepage").length);
  ok(K.itemsOf("howto").length >= 15, "howto: " + K.itemsOf("howto").length);
});

// ---- Story questions, Word meanings, Naming and doing words ----
test("every story question carries its story", () => {
  eq(K.itemsOf("story").filter((x) => !x.passage || !x.passage.title || !x.passage.text).map((x) => x.id), []);
});
test("Story questions asks who, where, what order, and how she knows", () => {
  for (const kind of ["who", "where", "order", "evidence"]) {
    ok(K.itemsOf("story").some((x) => x.id.startsWith("story:" + kind + ":")), "needs a " + kind + " question");
  }
});
test("Word meanings covers every vocabulary word her class taught", () => {
  const CLASS_WORDS = ["group", "settle", "type", "various", "block", "corner", "send", "street",
    "left", "right", "guard", "cross", "work"];
  const missing = CLASS_WORDS.filter((w) => !K.itemsOf("meanings").some((x) => x.id === "meanings:word:" + w));
  eq(missing, []);
});
test("Word meanings covers the six high-frequency words the app was missing", () => {
  const MISSING_SIX = ["do", "like", "one", "we", "that", "up"];
  const absent = MISSING_SIX.filter((w) => !K.itemsOf("meanings").some((x) => x.id === "meanings:gap:" + w));
  eq(absent, []);
});
test("every gap question actually has a gap in it", () => {
  const bad = K.itemsOf("meanings").filter((x) => x.id.startsWith("meanings:gap:") && !x.ask.includes("___"));
  eq(bad.map((x) => x.id), []);
});
test("Naming and doing words asks for each of the three kinds", () => {
  for (const kind of ["naming", "doing", "describing"]) {
    ok(K.itemsOf("grammar").some((x) => x.id.startsWith("grammar:" + kind + ":")), "needs a " + kind + " question");
  }
});
test("the grammar questions name the grown-up word too, since her class teaches both", () => {
  ok(K.itemsOf("grammar").some((x) => /noun/i.test(x.ask)), "needs 'noun'");
  ok(K.itemsOf("grammar").some((x) => /verb/i.test(x.ask)), "needs 'verb'");
  ok(K.itemsOf("grammar").some((x) => /adjective/i.test(x.ask)), "needs 'adjective'");
});
test("the three new domains have enough questions", () => {
  ok(K.itemsOf("story").length >= 20, "story: " + K.itemsOf("story").length);
  ok(K.itemsOf("meanings").length >= 18, "meanings: " + K.itemsOf("meanings").length);
  ok(K.itemsOf("grammar").length >= 24, "grammar: " + K.itemsOf("grammar").length);
});
test("every domain she can meet has a name she sees, not an id", () => {
  eq(K.DOMAINS.filter((d) => !d.name || d.name === d.id).map((d) => d.id), []);
});
test("no grammar question offers a word that is two parts of speech at once", () => {
  // Each of these is a noun, a verb or an adjective as well as whatever else it is, so
  // offering one would give the question a second right answer.
  const TRAP = ["is", "was", "are", "have", "does", "do", "come", "look", "want", "went", "were",
    "could", "would", "know", "said", "little", "many", "some", "very", "again",
    "jumped", "played", "wanted", "jumping", "playing", "reading", "together",
    "slowly", "quickly", "softly", "suddenly",
    "run", "hug", "kick", "stop", "clap", "swim", "jump", "ride", "smile", "sleep",
    "play", "turn", "point", "dance", "nap", "jam", "mop", "box", "fish", "sled",
    "rain", "snow", "wait", "hurt", "fast", "dark", "light", "work"];
  const bad = K.itemsOf("grammar").filter((x) => x.choices.some((c) => TRAP.includes(c)));
  eq(bad.map((x) => x.id + " " + x.choices.join("/")), []);
});
test("every grammar word is one the app already teaches her", () => {
  const taught = new Set([
    ...W.STEPS.flatMap((s) => s.words).map((w) => w.w),
    ...W.SIGHT.map((e) => e.w),
    ...W.EVERYDAY.map((e) => e.w),
  ]);
  const unknown = [...new Set(K.itemsOf("grammar").flatMap((x) => x.choices))].filter((c) => !taught.has(c));
  eq(unknown, []);
});
test("exactly one choice in a naming question is a naming word", () => {
  // Proved by construction: the answer comes from the noun list and no other list
  // overlaps it. This test pins that the three lists stay disjoint.
  const lists = [K.GRAMMAR_WORDS.nouns, K.GRAMMAR_WORDS.verbs, K.GRAMMAR_WORDS.adjectives, K.GRAMMAR_WORDS.functionWords];
  const overlaps = [];
  for (let i = 0; i < lists.length; i++) {
    for (let j = i + 1; j < lists.length; j++) {
      for (const w of lists[i]) if (lists[j].includes(w)) overlaps.push(w);
    }
  }
  eq(overlaps, []);
});
