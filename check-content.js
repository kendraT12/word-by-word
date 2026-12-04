// The Big Check: the questions themselves.
//
// Everything here is drawn from what her class has actually taught, August to December
// 2026, and from the ten domains the i-Ready diagnostic scores separately. Nothing in
// this file is read by the reading ladder, the 99 stories or the maths ladder.
//
// House rules, enforced by tests/check-content.test.js:
//   - four choices, exactly; the answer is one of them; no choice twice
//   - every id starts with its own domain, so two domains can never collide
//   - no pictures, no emoji; for numbers, no dots and no counters
//   - comparing signs are asked for their MEANING, in words, in both directions.
//     Her mother: "She knows the signs greater and less. But I don't think she knows
//     what they mean." There is no alligator anywhere in this file.
//
// Choices are stored in a fixed order and shuffled when shown, seeded by the question's
// id, so the four buttons are not in the same place twice but are stable for one question.

import * as W from "./content.js";

// ---------- the builder ----------

/** One question. Distractors are taken from `candidates`, first three that are new. */
function q(domain, kind, key, ask, answer, candidates, extra = {}) {
  const choices = [String(answer)];
  for (const c of candidates) {
    const s = String(c);
    if (choices.length < 4 && !choices.includes(s)) choices.push(s);
  }
  return { id: domain + ":" + kind + ":" + key, domain, ask, answer: String(answer), choices, ...extra };
}
const num = (kind, key, ask, answer, candidates) => q("numbers", kind, key, ask, answer, candidates);

// ---------- Big numbers ----------
// Her class, August to November: skip counting, ten more and ten less, the ones and tens
// place, grouping ones into tens, expanded form, comparing and ordering. The app's maths
// never went above 20, so none of this had ever been practised at home.

// No repeated digits, and never a nought in the ones place: "how many tens" and "how many
// ones" must have different answers, and the whole number must not double as a distractor.
const TWO_DIGIT = [23, 31, 47, 56, 62, 78, 85, 94];
const CROSS_UP = [29, 39, 49, 59, 69, 79];
const CROSS_DOWN = [30, 40, 50, 60, 70, 80];

const tensOf = (n) => Math.floor(n / 10);
const onesOf = (n) => n % 10;

const NUMBERS = [
  // --- the ones and tens place ---
  ...TWO_DIGIT.map((n) => num("tens", n, "How many tens are in " + n + "?",
    tensOf(n), [onesOf(n), n, tensOf(n) * 10])),
  ...TWO_DIGIT.map((n) => num("ones", n, "How many ones are in " + n + "?",
    onesOf(n), [tensOf(n), n, onesOf(n) * 10])),

  // --- expanded form, both ways round ---
  ...TWO_DIGIT.map((n) => num("expand-to-number", n,
    "Which one is the same as " + tensOf(n) * 10 + " + " + onesOf(n) + "?",
    n, [String(tensOf(n) * 10) + String(onesOf(n)), onesOf(n) * 10 + tensOf(n), tensOf(n) + onesOf(n)])),
  ...TWO_DIGIT.map((n) => num("number-to-expand", n, "Which one shows " + n + "?",
    tensOf(n) * 10 + " + " + onesOf(n),
    [tensOf(n) + " + " + onesOf(n), onesOf(n) * 10 + " + " + tensOf(n), tensOf(n) * 10 + " + " + onesOf(n) * 10])),

  // --- ten more, ten less ---
  ...TWO_DIGIT.map((n) => num("ten-more", n, "Ten more than " + n + " is what?",
    n + 10, [n + 1, n - 10, String(n) + "0"])),
  ...TWO_DIGIT.map((n) => num("ten-less", n, "Ten less than " + n + " is what?",
    n - 10, [n - 1, n + 10, tensOf(n) * 10, n - 11, n - 9])),

  // --- one more, one less, over a ten ---
  ...CROSS_UP.map((n) => num("one-more", n, "One more than " + n + " is what?",
    n + 1, [n - 1, n + 10, n - 9])),
  ...CROSS_DOWN.map((n) => num("one-less", n, "One less than " + n + " is what?",
    n - 1, [n + 1, n - 10, n + 9])),

  // --- skip counting, forwards and back ---
  ...[[2, [2, 4, 6, 8]], [2, [10, 12, 14, 16]], [2, [14, 16, 18, 20]], [2, [20, 18, 16, 14]],
      [5, [5, 10, 15, 20]], [5, [20, 25, 30, 35]], [5, [50, 55, 60, 65]], [5, [40, 35, 30, 25]],
      [10, [10, 20, 30, 40]], [10, [30, 40, 50, 60]], [10, [60, 70, 80, 90]], [10, [90, 80, 70, 60]]]
    .map(([by, seq]) => {
      const step = seq[1] - seq[0];
      const ans = seq[3] + step;
      return num("skip" + by, seq.join("-"), seq.join(", ") + ", and then?",
        ans, [ans - 1, ans + step, ans + 1, ans - step]);
    }),

  // --- between ---
  ...[[30, 40, 35, [25, 45, 43]], [50, 60, 55, [45, 65, 15]], [20, 30, 24, [32, 19, 42]],
      [70, 80, 76, [67, 87, 69]], [40, 50, 43, [34, 54, 39]], [80, 90, 88, [78, 98, 108]]]
    .map(([lo, hi, ans, others]) => num("between", lo + "-" + hi,
      "Which number is between " + lo + " and " + hi + "?", ans, others)),

  // --- most, least, and which you say first counting up ---
  ...[[52, [34, 43, 29]], [71, [17, 68, 23]], [90, [19, 85, 46]], [63, [36, 58, 27]], [48, [25, 39, 14]]]
    .map(([ans, others]) => num("most", ans + "-" + others.join("-"), "Which one is the most?", ans, others)),
  ...[[29, [34, 43, 52]], [17, [71, 68, 23]], [19, [90, 85, 46]], [27, [63, 58, 36]], [14, [48, 39, 25]]]
    .map(([ans, others]) => num("least", ans + "-" + others.join("-"), "Which one is the least?", ans, others)),
  ...[[23, [57, 41, 68]], [16, [94, 72, 38]], [35, [53, 81, 49]], [12, [21, 66, 90]]]
    .map(([ans, others]) => num("count-first", ans + "-" + others.join("-"),
      "If you count up, which one do you say first?", ans, others)),

  // --- more than, less than, with no sign in sight ---
  ...[[50, 62, [23, 47, 31]], [30, 47, [12, 29, 18]], [70, 85, [56, 62, 47]], [20, 34, [11, 18, 9]], [60, 78, [31, 56, 47]]]
    .map(([mark, ans, others]) => num("morethan", mark + "-" + ans,
      "Which one is more than " + mark + "?", ans, others)),
  ...[[30, 23, [47, 56, 62]], [50, 31, [62, 78, 85]], [40, 29, [56, 47, 62]], [70, 56, [78, 85, 94]], [20, 11, [34, 47, 29]]]
    .map(([mark, ans, others]) => num("lessthan", mark + "-" + ans,
      "Which one is less than " + mark + "?", ans, others)),
  ...[[47, 74], [31, 13], [56, 65], [28, 82], [62, 26]]
    .map(([a, b]) => num("more-words", a + "-" + b,
      "Is " + a + " more than " + b + ", or less than " + b + "?",
      (a > b ? "more" : "less") + " than " + b,
      [(a > b ? "less" : "more") + " than " + b, "the same as " + b, "nobody can tell"])),

  // --- what the signs actually mean, in words ---
  num("sign-means", "more", "What does the sign > mean?", "is more than",
    ["is less than", "is the same as", "add it up"]),
  num("sign-means", "less", "What does the sign < mean?", "is less than",
    ["is more than", "is the same as", "take it away"]),
  num("sign-means", "same", "What does the sign = mean?", "is the same as",
    ["is more than", "is less than", "add it up"]),
  num("sign-words", "more", "Which sign means 'is more than'?", ">", ["<", "=", "+"]),
  num("sign-words", "less", "Which sign means 'is less than'?", "<", [">", "=", "-"]),

  // --- pick the sign, and spot the true one ---
  ...[[47, 74], [31, 13], [56, 65], [28, 82], [62, 26], [19, 91]]
    .map(([a, b]) => num("which-sign", a + "-" + b,
      a + " ___ " + b + ". Which sign goes in the gap?", a > b ? ">" : "<", [a > b ? "<" : ">", "=", "+"])),
  ...[[47, 74], [31, 13], [56, 65], [28, 82], [62, 26], [19, 91]]
    .map(([a, b]) => num("which-true", a + "-" + b, "Which one is true?",
      a > b ? a + " > " + b : a + " < " + b,
      [a > b ? a + " < " + b : a + " > " + b, b + (a > b ? " > " : " < ") + a, a + " = " + b])),

  // --- counting on past a hundred ---
  ...[[98, 99, 100], [107, 108, 109], [117, 118, 119], [110, 111, 112]]
    .map((seq) => num("past100", seq.join("-"), seq.join(", ") + ", and then?",
      seq[2] + 1, [seq[2] + 10, String(seq[2]) + "1", seq[2] - 1])),
];

// ---------- Letter sounds ----------
// Her class worked through the single consonants all term: C P N in September, M S T,
// D L H in October, F B G in November, R W G K J, and V Y Z and QU in December. Word by
// Word starts at whole words and had never once asked her for one letter on its own.
//
// Asked in writing, never by playing a lone sound: text-to-speech renders a bare phoneme
// unreliably, and a question she mishears is a question about the speaker, not about her.

// [letter, word, three words that rhyme but begin differently, three other letters]
const LETTER_WORDS = [
  ["c", "cat", ["bat", "hat", "mat"], ["t", "s", "m"]],
  ["p", "pig", ["big", "dig", "wig"], ["b", "d", "g"]],
  ["n", "net", ["pet", "wet", "get"], ["m", "t", "h"]],
  ["m", "map", ["lap", "tap", "gap"], ["n", "w", "p"]],
  ["s", "sun", ["fun", "run", "bun"], ["t", "f", "n"]],
  ["t", "top", ["hop", "mop", "pop"], ["p", "d", "b"]],
  ["d", "dog", ["log", "fog", "jog"], ["b", "p", "g"]],
  ["l", "leg", ["beg", "peg", "egg"], ["r", "b", "d"]],
  ["h", "hat", ["bat", "mat", "rat"], ["n", "b", "t"]],
  ["f", "fan", ["man", "pan", "ran"], ["v", "b", "n"]],
  ["b", "bed", ["red", "fed", "led"], ["d", "p", "s"]],
  ["g", "gum", ["hum", "mum", "sum"], ["j", "d", "m"]],
  ["r", "rug", ["bug", "hug", "mug"], ["w", "l", "g"]],
  ["w", "wig", ["big", "dig", "pig"], ["v", "m", "g"]],
  ["k", "kit", ["bit", "fit", "sit"], ["t", "p", "d"]],
  ["j", "jam", ["ham", "ram", "yam"], ["g", "d", "m"]],
  ["v", "van", ["man", "can", "pan"], ["f", "b", "n"]],
  ["y", "yes", ["mess", "less", "guess"], ["w", "j", "s"]],
  ["z", "zip", ["lip", "rip", "tip"], ["p", "j", "g"]],
  ["qu", "quit", ["bit", "fit", "sit"], ["k", "q", "t"]],
];

// [letter at the end, word, three words with the same beginning and a different end]
const END_WORDS = [
  ["t", "cat", ["can", "cap", "car"]],
  ["p", "map", ["mat", "man", "mad"]],
  ["g", "bag", ["bat", "bad", "ban"]],
  ["n", "pin", ["pit", "pig", "pip"]],
  ["d", "bed", ["beg", "bet", "bell"]],
  ["m", "ham", ["hat", "had", "hand"]],
  ["s", "bus", ["but", "bun", "bug"]],
];

const LETTERS = [
  ...LETTER_WORDS.map(([letter, word, rhymes]) => q("letters", "starts-with", letter,
    "Which word starts with " + letter + "?", word, rhymes)),
  ...LETTER_WORDS.map(([letter, word, , others]) => q("letters", "what-letter", word,
    "What letter does " + word + " start with?", letter, others)),
  ...END_WORDS.map(([letter, word, others]) => q("letters", "ends-with", letter + "-" + word,
    "Which word ends with " + letter + "?", word, others)),
];

// ---------- Sounds you hear ----------
// Her August work: recognising spoken alliteration, blending spoken phonemes. This is a
// whole scored domain on the test and the app had almost nothing for it.

const RHYMES = [
  ["cat", "hat", ["cup", "dog", "pen"]],
  ["pig", "big", ["sun", "map", "bed"]],
  ["sun", "fun", ["cat", "leg", "top"]],
  ["bed", "red", ["bug", "map", "fish"]],
  ["hop", "top", ["bag", "pin", "nut"]],
  ["bug", "rug", ["hat", "net", "pig"]],
  ["man", "pan", ["dog", "cup", "bed"]],
  ["ten", "hen", ["map", "bus", "pig"]],
  ["sit", "fit", ["bag", "mop", "den"]],
  ["job", "rob", ["pen", "map", "fig"]],
  ["cake", "lake", ["sock", "bed", "hand"]],
  ["ride", "side", ["sock", "jam", "nest"]],
  ["moon", "spoon", ["cat", "desk", "frog"]],
  ["rain", "train", ["sock", "pig", "hand"]],
];

const SAME_START = [
  ["sun", "sock", ["bug", "map", "tin"]],
  ["map", "mop", ["sun", "bed", "log"]],
  ["bat", "bus", ["cat", "hen", "pig"]],
  ["dog", "duck", ["cat", "pen", "sun"]],
  ["fish", "fan", ["cat", "bed", "log"]],
  ["hat", "hen", ["cat", "map", "sun"]],
  ["pig", "pen", ["bug", "map", "sun"]],
  ["tap", "ten", ["sun", "bed", "map"]],
  ["leg", "log", ["bed", "cat", "sun"]],
  ["net", "nut", ["map", "bed", "sun"]],
  ["rug", "red", ["sun", "map", "bed"]],
  ["win", "wet", ["sun", "map", "bed"]],
];

const BLENDS = [
  [["c", "a", "t"], "cat", ["cut", "cot", "tap"]],
  [["d", "o", "g"], "dog", ["dig", "dug", "got"]],
  [["s", "u", "n"], "sun", ["sat", "sit", "net"]],
  [["p", "i", "g"], "pig", ["peg", "pug", "dig"]],
  [["b", "e", "d"], "bed", ["bad", "bud", "big"]],
  [["h", "o", "p"], "hop", ["hip", "hat", "pot"]],
  [["m", "a", "p"], "map", ["mop", "mud", "tap"]],
  [["f", "i", "sh"], "fish", ["wish", "fist", "dish"]],
  [["sh", "o", "p"], "shop", ["ship", "shut", "chop"]],
  [["st", "o", "p"], "stop", ["step", "shop", "spot"]],
  [["c", "l", "a", "p"], "clap", ["clip", "cap", "flap"]],
  [["f", "r", "o", "g"], "frog", ["from", "fog", "flop"]],
];

const PARTS = [
  ["cat", 1], ["rabbit", 2], ["banana", 3], ["pencil", 2], ["elephant", 3],
  ["dog", 1], ["table", 2], ["computer", 3], ["sun", 1], ["garden", 2],
  ["butterfly", 3], ["hospital", 3], ["window", 2], ["jump", 1],
];

const SOUNDS = [
  ...RHYMES.map(([ask, answer, others]) => q("sounds", "rhyme", ask,
    "Which word rhymes with " + ask + "?", answer, others)),
  ...SAME_START.map(([ask, answer, others]) => q("sounds", "same-start", ask,
    "Which word starts with the same sound as " + ask + "?", answer, others)),
  ...BLENDS.map(([bits, answer, others]) => q("sounds", "blend", answer,
    "Put these sounds together: " + bits.join(" - ") + ". What word is it?", answer, others)),
  ...PARTS.map(([word, n]) => q("sounds", "parts", word,
    "How many parts do you hear in " + word + "?", n,
    [n + 1, n - 1, n + 2, n + 3].filter((x) => x > 0))),
];

// ---------- True pages, and How-to pages ----------
// Comprehension: Informational Text is a scored domain of its own, and the app had
// nothing for it: all 99 of her stories are made-up tales. Her class read procedural
// text in November and spent the term on "understanding neighborhoods" and safety signs,
// so these pages are about her own units and her own vocabulary words.
//
// American spelling and words throughout (curb, sidewalk, mailbox): she is an American
// first grader sitting an American test. The app's own older labels are left alone.

// [id, title, text, [[kind, ask, answer, [three others]], ...]]
const TRUE_PAGES = [
  ["guard", "The Crossing Guard",
    "A crossing guard helps children get across the road. She stands at the corner near the school. She holds up a red sign that says STOP. When the cars stop, she waves the children across. She wears a bright vest so every driver can see her.", [
    ["title", "The title of this page is The Crossing Guard. What will this page tell you about?",
      "a person who helps children cross the road", ["how to drive a car", "a dog at the school", "a game children play"]],
    ["about", "What is this page mostly about?", "what a crossing guard does",
      ["what color vests are", "how to make a sign", "a trip to the store"]],
    ["fact", "Where does the crossing guard stand?", "at the corner near the school",
      ["inside the school", "at the store", "on the bus"]],
    ["word", "The page says she wears a bright vest. Why is it bright?", "so every driver can see her",
      ["so it keeps her warm", "because she likes red", "so it does not get dirty"]],
  ]],
  ["mail", "The Mail Carrier",
    "A mail carrier brings letters to every house on the street. He puts them in the mailbox by the door. He carries a big bag over his arm. On some days the bag is very heavy. He works even when it rains.", [
    ["title", "The title of this page is The Mail Carrier. What will this page tell you about?",
      "a person who brings letters", ["a kind of bag", "how to write a letter", "a rainy day"]],
    ["about", "What is this page mostly about?", "what a mail carrier does",
      ["what the weather is like", "how to build a house", "a big street"]],
    ["fact", "Where does the mail carrier put the letters?", "in the mailbox by the door",
      ["under the step", "in his bag", "at the school"]],
    ["word", "The page says the bag is heavy. Heavy means", "hard to lift",
      ["soft to touch", "full of rain", "brand new"]],
  ]],
  ["stop", "Stop Signs",
    "A stop sign is red and it has eight sides. Every driver must stop when they see one. You will find stop signs where two streets meet. Look both ways before you step off the sidewalk. Signs keep people safe.", [
    ["title", "The title of this page is Stop Signs. What will this page tell you about?",
      "a sign that tells cars to stop", ["how to paint a sign", "a street with no cars", "a kind of game"]],
    ["about", "What is this page mostly about?", "why stop signs keep people safe",
      ["how to count to eight", "the color red", "how to cross a river"]],
    ["fact", "How many sides does a stop sign have?", "eight", ["four", "three", "six"]],
    ["word", "What must every driver do when they see a stop sign?", "stop",
      ["go faster", "turn around", "honk the horn"]],
  ]],
  ["nurse", "The Nurse",
    "A nurse helps people who are sick or hurt. Some nurses work at the hospital. Some nurses work at your school. A nurse can put a bandage on a cut. If you do not feel well at school, you can go and see the nurse.", [
    ["title", "The title of this page is The Nurse. What will this page tell you about?",
      "a person who helps people who are sick", ["a kind of bandage", "a day at the hospital", "how to run fast"]],
    ["about", "What is this page mostly about?", "what a nurse does",
      ["what a hospital looks like", "how to get a cut", "a school day"]],
    ["fact", "Where do nurses work, the page says?", "at the hospital and at school",
      ["on the bus and at the store", "in the park", "at the fire station"]],
    ["word", "The page says a nurse helps people who are hurt. Hurt means", "has a sore or a cut",
      ["is very happy", "is very fast", "is very hungry"]],
  ]],
  ["bus", "The Bus Driver",
    "The bus driver takes children to school. She stops the bus at the same corner every day. The children wait in a line to get on. The driver counts them to make sure nobody is left behind. Then she drives away.", [
    ["title", "The title of this page is The Bus Driver. What will this page tell you about?",
      "a person who drives children to school", ["how to build a bus", "a long road", "a corner shop"]],
    ["about", "What is this page mostly about?", "what a bus driver does",
      ["how to count children", "what buses are made of", "a walk to school"]],
    ["fact", "Why does the driver count the children?", "to make sure nobody is left behind",
      ["to play a counting game", "to learn her numbers", "to see who is tallest"]],
    ["word", "The children wait in a line. A line means", "one behind the other",
      ["all in a pile", "sitting down", "far apart"]],
  ]],
  ["fire", "The Fire Station",
    "Fire fighters work at the fire station. They keep their big red truck inside. When a bell rings, they run to the truck. The truck has a long hose for water and a tall ladder. They work in the day and in the night.", [
    ["title", "The title of this page is The Fire Station. What will this page tell you about?",
      "a place where fire fighters work", ["how to ring a bell", "a red truck for sale", "a night at home"]],
    ["about", "What is this page mostly about?", "what happens at a fire station",
      ["how to climb a ladder", "the color of trucks", "what bells sound like"]],
    ["fact", "What happens when the bell rings?", "they run to the truck",
      ["they go to sleep", "they eat lunch", "they wash the truck"]],
    ["word", "What does the truck carry to put water on a fire?", "a long hose",
      ["a tall ladder", "a big bell", "a red box"]],
  ]],
];

const HOW_TO_PAGES = [
  ["cross", "How to Cross the Road",
    "You need a grown-up and a safe place to cross. 1. Stop at the curb. 2. Look left, then right, then left again. 3. Listen for cars you cannot see. 4. Walk straight across. Do not run.", [
    ["first", "What do you do first?", "stop at the curb",
      ["walk straight across", "look left and right", "listen for cars"]],
    ["next", "What do you do right after you stop at the curb?", "look left, then right, then left again",
      ["walk straight across", "run to the other side", "stand still and wait"]],
    ["last", "What do you do last?", "walk straight across",
      ["stop at the curb", "listen for cars", "look left and right"]],
    ["need", "What do you need before you start?", "a grown-up and a safe place to cross",
      ["a bike and a helmet", "a red sign", "a bus ticket"]],
  ]],
  ["hands", "How to Wash Your Hands",
    "You need soap, water and a towel. 1. Turn on the tap. 2. Rub soap on both hands. 3. Count slowly to twenty while you rub. 4. Rinse the soap off. 5. Dry your hands on the towel.", [
    ["first", "What do you do first?", "turn on the tap",
      ["rub soap on both hands", "dry your hands", "count to twenty"]],
    ["next", "What do you do right after you turn on the tap?", "rub soap on both hands",
      ["rinse the soap off", "dry your hands", "turn the tap off"]],
    ["last", "What do you do last?", "dry your hands on the towel",
      ["rinse the soap off", "count to twenty", "turn on the tap"]],
    ["need", "What do you need before you start?", "soap, water and a towel",
      ["a cup and a plate", "a brush", "a bowl of water"]],
  ]],
  ["seed", "How to Plant a Seed",
    "You need a pot, some soil, a seed and water. 1. Fill the pot with soil. 2. Push the seed down into the soil. 3. Pour a little water on top. 4. Put the pot where the sun shines. Then wait, and watch it grow.", [
    ["first", "What do you do first?", "fill the pot with soil",
      ["push the seed into the soil", "pour water on top", "put the pot in the sun"]],
    ["next", "What do you do right after you push the seed into the soil?", "pour a little water on top",
      ["fill the pot with soil", "put the pot in the sun", "pick the flower"]],
    ["last", "What do you do last?", "put the pot where the sun shines",
      ["fill the pot with soil", "pour water on top", "push the seed down"]],
    ["need", "What do you need before you start?", "a pot, some soil, a seed and water",
      ["a spade and a bucket", "a bag of leaves", "a watering can only"]],
  ]],
  ["sandwich", "How to Make a Sandwich",
    "You need two slices of bread, butter and jam. 1. Put the bread on a plate. 2. Spread butter on one slice. 3. Spread jam on the other slice. 4. Press the two slices together. Now you can eat it.", [
    ["first", "What do you do first?", "put the bread on a plate",
      ["spread butter on one slice", "spread jam on a slice", "press the slices together"]],
    ["next", "What do you do right after you spread the butter?", "spread jam on the other slice",
      ["put the bread on a plate", "press the two slices together", "eat it"]],
    ["last", "What do you do last?", "press the two slices together",
      ["put the bread on a plate", "spread the butter", "spread the jam"]],
    ["need", "What do you need before you start?", "two slices of bread, butter and jam",
      ["a pot and a spoon", "bread and cheese", "a plate and a cup"]],
  ]],
  ["school", "How to Get Ready for School",
    "You need your clothes, your bag and your shoes. 1. Get out of bed. 2. Put on your clothes. 3. Eat your breakfast. 4. Brush your teeth. 5. Put on your shoes and pick up your bag.", [
    ["first", "What do you do first?", "get out of bed",
      ["put on your clothes", "eat your breakfast", "brush your teeth"]],
    ["next", "What do you do right after you put on your clothes?", "eat your breakfast",
      ["brush your teeth", "get out of bed", "put on your shoes"]],
    ["last", "What do you do last?", "put on your shoes and pick up your bag",
      ["eat your breakfast", "brush your teeth", "get out of bed"]],
    ["need", "What do you need before you start?", "your clothes, your bag and your shoes",
      ["your lunch and a pen", "a coat and a hat", "your books only"]],
  ]],
];

/** Every question on a page carries that page, so it can never be shown without it. */
const fromPages = (domain, pages) => pages.flatMap(([key, title, text, qs]) =>
  qs.map(([kind, ask, answer, others]) =>
    q(domain, kind, key, ask, answer, others, { passage: { title, text } })));

const TRUE_ITEMS = fromPages("truepage", TRUE_PAGES);
const HOWTO_ITEMS = fromPages("howto", HOW_TO_PAGES);

// ---------- Story questions ----------
// Her class worked on characters, settings and major events in August, retelling and
// settings in September, stories about compassion for a neighbor in October. The 99
// stories in the app ask only who and what, so these are new stories, and the 99 are
// left exactly as they are.

const STORY_PAGES = [
  ["cap", "The Lost Cap",
    "Sam went to the park with his dad. He put his red cap on the bench so he could climb. When it was time to go, the cap was gone. Sam looked under the bench. Then he looked under the slide, and there it was. The wind had blown it there.", [
    ["who", "Who is this story about?", "Sam", ["Sam's dad", "a dog at the park", "the wind"]],
    ["where", "Where does this story happen?", "at the park", ["at school", "in a store", "at home"]],
    ["order", "What happened first?", "Sam put his cap on the bench",
      ["Sam found his cap", "Sam looked under the slide", "it was time to go"]],
    ["evidence", "How do you know the wind moved the cap?",
      "the story says the wind had blown it there",
      ["Sam saw it fly away", "his dad told him", "it was raining"]],
  ]],
  ["rain", "Rain on the Trip",
    "Our class was going to the farm. We were all on the bus when the rain started. It came down so hard that the driver stopped. Our teacher said the farm would be too muddy. So we went to the library instead, and we each picked a book.", [
    ["who", "Who is this story about?", "a class of children",
      ["one farmer", "the bus driver only", "a librarian"]],
    ["where", "Where did the class end up?", "at the library", ["at the farm", "at school", "at home"]],
    ["order", "What happened right after the rain started?", "the driver stopped the bus",
      ["they each picked a book", "they got on the bus", "they walked round the farm"]],
    ["evidence", "How do you know they did not go to the farm?",
      "the teacher said it would be too muddy",
      ["the bus broke down", "the farm was closed", "it was too far away"]],
  ]],
  ["newgirl", "The New Girl",
    "There was a new girl in our class. Her name was Mia. At lunch she sat by herself at the end of the table. Ana saw her and went over. Ana asked Mia if she wanted to play. After that they ate lunch together every day.", [
    ["who", "Who asked Mia to play?", "Ana", ["Mia", "the teacher", "a boy in the class"]],
    ["where", "Where was Mia sitting?", "by herself at the end of the table",
      ["next to Ana", "on the floor", "outside on the grass"]],
    ["order", "What happened last?", "they ate lunch together every day",
      ["Mia sat by herself", "Ana went over to her", "Mia joined the class"]],
    ["evidence", "How do you know Ana was kind to Mia?",
      "she went over and asked Mia to play",
      ["she sat at the end of the table", "she was new too", "she ate her lunch quickly"]],
  ]],
  ["garden", "Grandpa's Garden",
    "Every Saturday I help Grandpa in his garden. He shows me how to pull the weeds without pulling the plants. Last week we picked beans and put them in a basket. Grandpa let me carry the basket inside. Grandma made them for dinner.", [
    ["who", "Who does the storyteller help?", "Grandpa", ["Grandma", "a teacher", "a brother"]],
    ["where", "Where does this story happen?", "in Grandpa's garden",
      ["at the store", "at school", "in a park"]],
    ["order", "What happened right after they picked the beans?", "they put them in a basket",
      ["Grandma cooked them", "they pulled the weeds", "they went to sleep"]],
    ["evidence", "How do you know this happens often?", "the story says every Saturday",
      ["the beans were ready", "Grandma was at home", "the basket was full"]],
  ]],
  ["tooth", "The Loose Tooth",
    "My front tooth had been loose for a week. I could wiggle it with my tongue. At dinner I bit into an apple and the tooth came out. There was no blood at all. I put the tooth under my pillow before I went to sleep.", [
    ["who", "Who is telling this story?", "a child with a loose tooth",
      ["a dentist", "a mom", "a friend from school"]],
    ["where", "When did the tooth come out?", "at dinner",
      ["at school", "in bed", "at the dentist"]],
    ["order", "What happened last?", "the tooth went under the pillow",
      ["the tooth came out", "the tooth felt loose", "the apple got bitten"]],
    ["evidence", "How do you know it did not hurt?", "the story says there was no blood at all",
      ["the apple was soft", "it was loose for a week", "the child went to sleep"]],
  ]],
  ["snow", "The Big Snow",
    "It snowed all night. In the morning the cars had white hats of snow on them. Mom turned on the radio and we heard that school was closed. My brother and I ran outside before breakfast. We built a snowman as tall as me.", [
    ["who", "Who ran outside?", "the storyteller and the brother",
      ["Mom only", "the whole school", "the neighbors"]],
    ["where", "Where did they hear that school was closed?", "on the radio",
      ["at school", "from a friend", "in a letter"]],
    ["order", "What happened first?", "it snowed all night",
      ["they built a snowman", "Mom turned on the radio", "they ran outside"]],
    ["evidence", "How do you know a lot of snow fell?",
      "the cars had white hats of snow on them",
      ["it was cold outside", "school was closed", "they had breakfast"]],
  ]],
];

const STORY_ITEMS = fromPages("story", STORY_PAGES);

// ---------- Word meanings ----------
// Her class's own vocabulary: group, settle, type, various, block, corner, send, street
// (September), and left, right, guard, cross, work from the safety-signs unit (November).
// Then the six words she has been taught to read on sight that the app never had.

const MEANINGS = [
  ["group", "The children sat in a group on the rug. Group means", "a set of them all together",
    ["one child on his own", "far away from each other", "standing in a doorway"]],
  ["settle", "The teacher asked us to settle down. Settle means", "get calm and quiet",
    ["run around fast", "shout out answers", "stand up tall"]],
  ["type", "What type of dog is that? Type means", "kind or sort",
    ["a loud noise", "a long street", "a small box"]],
  ["various", "There are various hats in the box. Various means", "many different ones",
    ["only one", "none at all", "very big ones"]],
  ["block", "We walked all the way around the block. Block means", "the streets around where you live",
    ["a kind of hat", "a tall tree", "a wooden toy"]],
  ["corner", "The store is on the corner. Corner means", "where two streets meet",
    ["the top of a hill", "the middle of a room", "the end of a line"]],
  ["send", "I will send a letter to Grandma. Send means", "make it go to someone",
    ["read it out loud", "tear it up", "keep it in a drawer"]],
  ["street", "Cars drive down our street. Street means", "a road with houses on it",
    ["a tall building", "a small box", "a kind of tree"]],
  ["left", "Which word means the opposite of left?", "right", ["wrong", "up", "down"]],
  ["right", "Before you cross you look left, then right, then left again. How many times do you look left?",
    "two", ["one", "three", "none"]],
  ["guard", "A guard stands by the door. Guard means", "someone who watches and keeps people safe",
    ["a kind of car", "a loud bell", "a big sign"]],
  ["cross", "We cross the street at the corner. Cross means", "go from one side to the other",
    ["stay very still", "turn around", "sit down and wait"]],
  ["work", "My mom goes to work in the morning. Work means", "the job she does",
    ["a game she plays", "a place to sleep", "a kind of food"]],
];

// Gap sentences, in the same shape her lessons already use for words she reads on sight:
// the word, and three near misses that do not fit.
const GAPS = [
  ["do", "What ___ you want to eat?", ["go", "so", "no"]],
  ["like", "I ___ to run fast.", ["lake", "lick", "lock"]],
  ["one", "I only have ___ hat.", ["on", "own", "oven"]],
  ["we", "___ are both in first grade.", ["Me", "He", "Be"]],
  ["that", "I want ___ red one, not the blue one.", ["than", "what", "chat"]],
  ["up", "The balloon went ___ into the sky.", ["us", "cup", "pup"]],
];

const MEANING_ITEMS = [
  ...MEANINGS.map(([word, ask, answer, others]) => q("meanings", "word", word, ask, answer, others)),
  ...GAPS.map(([word, ask, others]) => q("meanings", "gap", word,
    ask + " Which word goes in the gap?", word, others)),
];

// ---------- Naming and doing words ----------
// Her class: nouns, verbs and adjectives in November, articles and adjectives in October,
// present tense in September. The app already tags every word it teaches as a thing, an
// action, a describing word or a little word, so these questions come out of data that
// is already there. content.js is only read here, never changed.

// Hand-checked lists, NOT derived from the tags in content.js. Deriving them looked
// tidy and was wrong: a third of the sight words are verbs ("is", "was", "have",
// "look"), and "little" is an adjective, so "which one is a doing word" came out with
// two right answers. Every word below is one the app already teaches her, and is only
// ever one part of speech in a first grader's world. The lists are disjoint, so exactly
// one choice is ever the kind being asked for.
const G_NOUNS = ["cat", "hat", "bag", "pig", "dog", "sun", "cup", "bed", "pen", "leg",
  "duck", "sock", "nest", "tent", "cake", "kite", "bone", "nose", "tree", "boat",
  "car", "star", "fork", "corn", "sister", "river", "bird", "girl", "moon", "book"];
const G_VERBS = ["sit", "dig", "win", "zip", "eat", "read", "grow", "climb", "write",
  "knock", "see", "hide", "remember", "unlock", "undo"];
const G_ADJECTIVES = ["sad", "big", "hot", "wet", "rich", "thin", "cute", "slow", "loud",
  "happy", "gentle", "large", "careful", "helpful", "playful", "important", "wonderful"];
const G_FUNCTION = ["the", "and", "to", "you", "for", "he", "she", "they", "what", "with",
  "this", "of", "from", "her", "because", "which", "your", "their"];

/** Exported so a test can prove the four lists never overlap. */
export const GRAMMAR_WORDS = {
  nouns: G_NOUNS, verbs: G_VERBS, adjectives: G_ADJECTIVES, functionWords: G_FUNCTION,
};

const at = (list, i) => list[i % list.length];
// Two from each of the other three lists, so three different ones always survive the
// builder dropping any repeat.
const spread = (i, a, b, c) => [at(a, i), at(b, i), at(c, i), at(a, i + 7), at(b, i + 7), at(c, i + 7)];

const GRAMMAR = [
  ...Array.from({ length: 12 }, (_, i) => q("grammar", "naming", String(i),
    "Which one is a naming word, a noun?", at(G_NOUNS, i * 2), spread(i, G_VERBS, G_ADJECTIVES, G_FUNCTION))),
  ...Array.from({ length: 12 }, (_, i) => q("grammar", "doing", String(i),
    "Which one is a doing word, a verb?", at(G_VERBS, i), spread(i + 2, G_NOUNS, G_ADJECTIVES, G_FUNCTION))),
  ...Array.from({ length: 12 }, (_, i) => q("grammar", "describing", String(i),
    "Which one is a describing word, an adjective?", at(G_ADJECTIVES, i), spread(i + 4, G_NOUNS, G_VERBS, G_FUNCTION))),
];

// ---------- the whole set ----------

export const DOMAINS = [
  { id: "numbers", name: "Big numbers" },
  { id: "letters", name: "Letter sounds" },
  { id: "sounds", name: "Sounds you hear" },
  { id: "truepage", name: "True pages" },
  { id: "howto", name: "How-to pages" },
  { id: "story", name: "Story questions" },
  { id: "meanings", name: "Word meanings" },
  { id: "grammar", name: "Naming and doing words" },
];

export const ITEMS = [...NUMBERS, ...LETTERS, ...SOUNDS, ...TRUE_ITEMS, ...HOWTO_ITEMS,
  ...STORY_ITEMS, ...MEANING_ITEMS, ...GRAMMAR];

const BY_DOMAIN = {};
for (const it of ITEMS) (BY_DOMAIN[it.domain] = BY_DOMAIN[it.domain] || []).push(it);

export function itemsOf(domainId) { return BY_DOMAIN[domainId] || []; }
export function domainName(id) {
  const d = DOMAINS.find((x) => x.id === id);
  return d ? d.name : id;
}
