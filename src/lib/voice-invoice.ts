import type { Customer, Product } from "@/lib/api";
import { FLAVOURS, GROCERY_WORDS } from "@/lib/grocery-words";
import { romanize, soundOf, soundsAlike } from "@/lib/sounds";

export type VoiceAction =
  "download" | "send" | "generate_invoice" | "mark_paid" | "next_customer" | "clear" | null;

export type ParsedVoiceLine = {
  productId: string;
  productName: string;
  qty: number;
  price: number;
};

export type VoiceSuggestion = {
  originalSegment: string;
  qty: number;
  candidates: Array<{
    productId: string;
    productName: string;
    price: number;
    confidence: number;
  }>;
  /** Shown with the question when the amount said cannot be billed as it is. */
  note?: string;
};

export type ParsedVoiceInvoice = {
  heard: string;
  customerId: string | null;
  customerName: string | null;
  /** Several people fit the name, or it was heard slightly wrong: ask, do not pick. */
  customerChoices: Array<{ id: string; name: string }>;
  lines: ParsedVoiceLine[];
  suggestions: VoiceSuggestion[];
  clarifications: string[];
  action: VoiceAction;
};

const NUMBER_WORDS: Record<string, number> = {
  half: 0.5,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  dozen: 12,
  dozens: 12,
  double: 2,
  triple: 3,
  // Hindi, in the spellings speech recognition uses
  aadha: 0.5,
  aadhi: 0.5,
  ek: 1,
  do: 2,
  teen: 3,
  char: 4,
  chaar: 4,
  panch: 5,
  paanch: 5,
  chhe: 6,
  che: 6,
  chah: 6,
  chhah: 6,
  chhaha: 6,
  chhh: 6,
  saat: 7,
  aath: 8,
  nau: 9,
  das: 10,
  dus: 10,
  gyarah: 11,
  barah: 12,
  baarah: 12,
  terah: 13,
  chaudah: 14,
  pandrah: 15,
  solah: 16,
  satrah: 17,
  atharah: 18,
  unnis: 19,
  bees: 20,
  pachees: 25,
  pachchees: 25,
  tees: 30,
  chalis: 40,
  pachas: 50,
  sau: 100,
  dedh: 1.5,
  dhai: 2.5,
  darjan: 12,
};
const TENS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

// Ordinary words that recognition writes when a number was said. They count as a number
// only when something the shop sells comes next: "to atta" is two, "for Rahul" is not four.
const SOUNDS_LIKE_A_NUMBER: Record<string, number> = {
  won: 1,
  to: 2,
  too: 2,
  tu: 2,
  tree: 3,
  free: 3,
  tin: 3,
  for: 4,
  fore: 4,
  car: 4,
  punch: 5,
  paunch: 5,
  paach: 5,
  pach: 5,
  sex: 6,
  sics: 6,
  sat: 7,
  saath: 7,
  ate: 8,
  art: 8,
  aat: 8,
};
// "the" is a misheard "do", but only from someone who is speaking Hindi.
const HINDI_ONLY: Record<string, number> = { the: 2, doh: 2, though: 2, dough: 2 };

// Weights and volumes: "5 kg" is either how much, or which pack.
type Measure = { kind: "weight" | "volume"; size: number };
const MEASURES: Record<string, Measure> = {
  kg: { kind: "weight", size: 1000 },
  kgs: { kind: "weight", size: 1000 },
  kilo: { kind: "weight", size: 1000 },
  kilos: { kind: "weight", size: 1000 },
  kilogram: { kind: "weight", size: 1000 },
  kilograms: { kind: "weight", size: 1000 },
  g: { kind: "weight", size: 1 },
  gm: { kind: "weight", size: 1 },
  gms: { kind: "weight", size: 1 },
  gram: { kind: "weight", size: 1 },
  grams: { kind: "weight", size: 1 },
  l: { kind: "volume", size: 1000 },
  litre: { kind: "volume", size: 1000 },
  litres: { kind: "volume", size: 1000 },
  liter: { kind: "volume", size: 1000 },
  liters: { kind: "volume", size: 1000 },
  ml: { kind: "volume", size: 1 },
};

const IGNORED_WORDS = new Set(
  (
    "customer bought purchased ordered bill of the a an please packet packets pkt piece pieces pc " +
    "pcs pack packs bottle bottles give add me my i we want wants need needs get can could take " +
    "also more so okay ok yes haan han ji uh um umm hmm er thank you thanks is it with for to " +
    "ko ka ki ke liye wala wali dena dedo de dijiye chahiye bhi mujhe hume bhai bhaiya didi " +
    "patti g hello hi namaste took take put make made write note bring send good morning evening " +
    "sir madam lo lena le likho likh kar karo bana banao laga lagao daalo rakho chalo accha theek"
  ).split(" "),
);

const SEPARATORS = new Set(["and", "plus", "then", "aur", "phir"]);

// What people call it at the counter, against the word printed on the pack.
const COUNTER_WORDS: Record<string, string[]> = {
  aata: ["atta"],
  namak: ["salt"],
  doodh: ["milk"],
  dudh: ["milk"],
  cheeni: ["sugar"],
  shakkar: ["sugar"],
  chawal: ["rice"],
  tel: ["oil"],
  sabun: ["soap"],
  pyaz: ["onion"],
  pyaj: ["onion"],
  aloo: ["potato"],
  tamatar: ["tomato"],
  anda: ["egg"],
  ande: ["egg"],
  chai: ["tea"],
  haldi: ["turmeric"],
  mirchi: ["chilli"],
  mirch: ["chilli"],
  dhaniya: ["dhania", "coriander"],
  makkhan: ["butter"],
  makhan: ["butter"],
  dahi: ["curd"],
  seb: ["apple"],
  aam: ["mango"],
  gajar: ["carrot"],
  sooji: ["suji"],
  spinach: ["palak"],
  pani: ["water"],
  coke: ["coca"],
  toothpaste: ["colgate", "pepsodent"],
  cookie: ["biscuit"],
  detergent: ["surf"],
};

// Words after the thing itself: "Rice Bag" and "Chilli Powder" are rice and chilli.
const CONTAINERS = new Set("bag pouch jar tub bunch can bottle pack packet box powder".split(" "));

function normalizePlural(word: string): string {
  const plurals: Record<string, string> = {
    onions: "onion",
    eggs: "egg",
    potatoes: "potato",
    tomatoes: "tomato",
    biscuits: "biscuit",
    soaps: "soap",
    packets: "packet",
    buns: "bun",
    chocolates: "chocolate",
    apples: "apple",
    bananas: "banana",
    oranges: "orange",
    chips: "chip",
    sodas: "soda",
    mangoes: "mango",
  };
  if (plurals[word]) return plurals[word];
  if (word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (
    word.length > 6 &&
    word.endsWith("es") &&
    !word.endsWith("ses") &&
    !word.endsWith("ches") &&
    !word.endsWith("shes")
  )
    return word.slice(0, -2);
  if (word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

export function detectVoiceAction(text: string): VoiceAction {
  const normalized = plainWords(text).join(" ");
  if (/\bdownload\s+(?:the\s+)?(?:invoice|bill)\b/.test(normalized)) return "download";
  if (/\bsend\s+(?:the\s+)?(?:invoice|bill)\b/.test(normalized)) return "send";
  if (/\b(?:generate|create|make|print|tear)\s+(?:the\s+)?(?:invoice|bill)\b/.test(normalized))
    return "generate_invoice";
  if (/\bmark\s+(?:as\s+)?paid\b/.test(normalized)) return "mark_paid";
  if (/\bnext\s+customer\b/.test(normalized)) return "next_customer";
  if (/\bclear\s+(?:the\s+)?(?:invoice|bill)\b/.test(normalized)) return "clear";
  return null;
}

const toNumber = (text: string): number | null =>
  /^\d+(\.\d+)?$/.test(text) ? Number(text) : (NUMBER_WORDS[text] ?? TENS[text] ?? null);

/** At or above SURE the word is taken as heard. Between the two, the shopkeeper is asked. */
const SURE = 0.84;
const MAYBE = 0.72;

type Shelf = {
  entries: Array<{ word: string; sounds: string[]; means: string[] }>;
  items: Array<{ product: Product; words: Set<string>; head: string; grams: Measure | null }>;
  known: Set<string>;
};

const plainWords = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, " ")
    .split(" ")
    .filter(Boolean);

const soundsOf = (word: string) => [...new Set([soundOf(word), soundOf(normalizePlural(word))])];

function readShelf(products: Product[]): Shelf {
  const entries = new Map<string, Set<string>>();
  const learn = (word: string, means: string) => {
    if (!entries.has(word)) entries.set(word, new Set());
    entries.get(word)!.add(means);
  };

  const items = products.map((product) => {
    const size = product.name.toLowerCase().match(/(\d+(?:\.\d+)?)\s*(kg|gm|g|ml|l)\b/);
    const all = plainWords(product.name);
    // "Tuna in Olive Oil" is tuna, not oil.
    const end = all.findIndex((word) => word === "in" || word === "with");
    const said = (end > 0 ? all.slice(0, end) : all).filter(
      (word) => !/^\d+(\.\d+)?(kg|gm|g|ml|l|pcs|pc)?$/.test(word),
    );
    const words = said.map(normalizePlural);
    words.forEach((word, index) => {
      if (word.length > 1) learn(word, word);
      if (said[index] !== word) learn(said[index], word);
      // "maxfresh" and "max fresh", "cocacola" and "coca cola"
      if (words[index + 1]) learn(word + words[index + 1], word);
    });
    const things = words.filter((word) => !CONTAINERS.has(word));
    return {
      product,
      words: new Set(words),
      head: things[things.length - 1] ?? "",
      grams: size
        ? { kind: MEASURES[size[2]].kind, size: Number(size[1]) * MEASURES[size[2]].size }
        : null,
    };
  });

  const printed = new Set(items.flatMap((item) => [...item.words]));
  for (const [said, meant] of Object.entries(COUNTER_WORDS)) {
    if (printed.has(said)) continue;
    for (const word of meant) if (printed.has(word)) learn(said, word);
  }
  return {
    items,
    known: new Set(entries.keys()),
    entries: [...entries].map(([word, means]) => ({
      word,
      sounds: soundsOf(word),
      means: [...means],
    })),
  };
}

type Word = { raw: string; text: string; name?: boolean };
type Found = { means: string[]; alike: number; used: number };
type Token =
  | { kind: "break" }
  | { kind: "number"; value: number; raw: string }
  | { kind: "measure"; value: number; measure: Measure; raw: string }
  | { kind: "product"; means: string[]; alike: number; raw: string }
  | { kind: "unknown"; raw: string };

function toWords(text: string, shelf: Shelf): Word[] {
  const words = text
    .replace(/[,;|\n।]+/g, " , ")
    .replace(/(\D)\.(?=\s|$)/g, "$1 , ")
    .replace(/[-/]+/g, " ")
    .split(/\s+/)
    .flatMap((raw): Word[] => {
      if (raw === ",") return [{ raw, text: "," }];
      const shown = raw.replace(/^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, "");
      const plain = romanize(shown)
        .toLowerCase()
        .replace(/[^a-z0-9.]/g, "");
      // "2atta" is two words, "7up" and "5kg" are one
      const glued = plain.match(/^(\d+(?:\.\d+)?)([a-z]{2,})$/);
      if (glued && !MEASURES[glued[2]] && !shelf.known.has(plain)) {
        return [
          { raw: glued[1], text: glued[1] },
          { raw: glued[2], text: glued[2] },
        ];
      }
      return [{ raw: shown, text: plain }];
    })
    .filter((word) => word.text);

  // "seven up" and "7 up"
  return words.reduce<Word[]>((all, word) => {
    const before = all[all.length - 1];
    const joined = before && `${toNumber(before.text)}${word.text}`;
    if (joined && shelf.known.has(joined)) {
      all[all.length - 1] = { raw: `${before.raw} ${word.raw}`, text: joined };
    } else all.push(word);
    return all;
  }, []);
}

/** What on the shelf the words starting here sound like, if anything. */
function listenFor(words: Word[], start: number, shelf: Shelf): Found | null {
  let best = null as Found | null;
  for (let used = 1; used <= 3; used += 1) {
    const part = words.slice(start, start + used);
    if (part.length < used || part.some((word) => word.text === "," || word.name)) break;
    // A number, or a word that is clear by itself, is not glued onto its neighbour.
    const alone = ({ text }: Word) => toNumber(text) !== null || shelf.known.has(text);
    if (used > 1 && (IGNORED_WORDS.has(part[0].text) || part.slice(1).some(alone))) break;
    const said = part.map((word) => word.text).join("");
    if (used === 1 && (toNumber(said) !== null || (IGNORED_WORDS.has(said) && said !== "g")))
      continue;

    const exact = shelf.entries.find(({ word }) => word === said || word === normalizePlural(said));
    if (exact) {
      // "haldi ram" is Haldiram, not turmeric and somebody called Ram.
      const next = words[start + 1];
      const both =
        next && next.text !== "," && !next.name && !shelf.known.has(next.text)
          ? said + next.text
          : "";
      const split =
        used === 1 && both && toNumber(next.text) === null && !IGNORED_WORDS.has(next.text)
          ? shelf.entries.find((entry) => entry.sounds.includes(soundOf(both)))
          : undefined;
      return split
        ? { means: split.means, alike: 1, used: 2 }
        : { means: exact.means, alike: 1, used };
    }

    const sounds = soundsOf(said);
    for (const entry of shelf.entries) {
      const alike = Math.max(
        ...sounds.flatMap((a) =>
          entry.sounds.map((b) => {
            const close = soundsAlike(a, b);
            // Short words are too easy to mix up.
            return Math.min(a.length, b.length) <= 3 && close < SURE ? 0 : close;
          }),
        ),
      );
      if (alike < MAYBE) continue;
      const clearly = best ? alike - best.alike : 1;
      if (clearly > 0.04) best = { means: entry.means, alike, used };
      else if (best && best.used === used && Math.abs(clearly) <= 0.04)
        best = { ...best, means: [...new Set([...best.means, ...entry.means])] };
    }
    // Another real product. It can be asked about, but never billed as this one.
    if (used === 1 && (GROCERY_WORDS.has(said) || GROCERY_WORDS.has(normalizePlural(said)))) {
      return best && best.alike >= SURE ? { ...best, alike: MAYBE } : null;
    }
    if (best && best.used === 1 && best.alike >= SURE) break;
  }
  return best;
}

const nameWords = (name: string) =>
  plainWords(romanize(name)).filter((word) => word.length > 1 && !IGNORED_WORDS.has(word));

/** The sound without an "h" in the middle: Rahul is often heard as Raul. */
const softly = (word: string) => soundOf(word.replace(/([aeiou])h(?=[aeiou])/g, "$1"));

// Finds who the bill is for, and marks the words that said so.
function findCustomer(words: Word[], customers: Customer[], shelf: Shelf) {
  const isName = ({ text }: Word) =>
    text.length > 1 && !shelf.known.has(text) && toNumber(text) === null;

  const scored = customers
    .map((customer) => {
      const parts = nameWords(customer.name);
      const heard = words.filter(
        (word) => isName(word) && parts.some((part) => soundOf(part) === soundOf(word.text)),
      );
      return { customer, heard, complete: heard.length >= parts.length };
    })
    .filter((entry) => entry.heard.length > 0);
  const most = Math.max(0, ...scored.map((entry) => entry.heard.length));
  let best = scored.filter((entry) => entry.heard.length === most);
  const complete = best.filter((entry) => entry.complete);
  if (complete.length === 1) best = complete;

  if (best.length > 0) {
    for (const word of best.flatMap((entry) => entry.heard)) word.name = true;
    return { matches: best.map((entry) => entry.customer), certain: best.length === 1 };
  }

  // Nobody by that name. Look for a near miss where a name is said: before the first
  // number or product, or after "for".
  const stop = words.findIndex(
    (word, index) =>
      word.text === "," ||
      toNumber(word.text) !== null ||
      (listenFor(words, index, shelf)?.alike ?? 0) === 1,
  );
  const opening = words.filter(
    (word, index) => index < (stop < 0 ? words.length : stop) || words[index - 1]?.text === "for",
  );
  for (const word of opening) {
    if (!isName(word) || word.text.length < 4 || IGNORED_WORDS.has(word.text)) continue;
    const near = customers
      .map((customer) => ({
        customer,
        alike: Math.max(
          0,
          ...nameWords(customer.name)
            .filter((part) => part.length >= 4)
            .map((part) =>
              Math.max(
                soundsAlike(soundOf(word.text), soundOf(part)),
                soundsAlike(softly(word.text), softly(part)),
              ),
            ),
        ),
      }))
      .filter(({ alike }) => alike >= 0.78)
      .sort((a, b) => b.alike - a.alike);
    if (near.length > 0) {
      word.name = true;
      return { matches: near.map(({ customer }) => customer), certain: false };
    }
  }

  return { matches: [], certain: false };
}

function tokenize(words: Word[], shelf: Shelf): Token[] {
  const tokens: Token[] = [];
  const hindi = words.some(
    ({ text }) =>
      /^(ek|teen|char|chaar|paanch|panch|saat|aath|aur|dena|dedo|ko|ke)$/.test(text) ||
      (COUNTER_WORDS[text] && text !== "coke" && text !== "toothpaste"),
  );
  const nextMatters = (from: number) => {
    let at = from;
    while (words[at] && IGNORED_WORDS.has(words[at].text) && !words[at].name) at += 1;
    return at;
  };

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const { raw, text } = word;
    if (word.name) continue;
    if (text === "," || SEPARATORS.has(text)) {
      tokens.push({ kind: "break" });
      continue;
    }

    const glued = text.match(/^(\d+(?:\.\d+)?)([a-z]+)$/);
    if (glued && MEASURES[glued[2]]) {
      tokens.push({ kind: "measure", value: Number(glued[1]), measure: MEASURES[glued[2]], raw });
      continue;
    }

    let value = toNumber(text);
    let used = 1;
    // "de do" and "likh do" mean "please give" and "please write"
    if (text === "do" && /^(de|le|likh|kar|bana|laga|rakh)$/.test(words[i - 1]?.text ?? ""))
      continue;
    if (value === null) {
      const guess = SOUNDS_LIKE_A_NUMBER[text] ?? (hindi ? HINDI_ONLY[text] : undefined);
      const after = nextMatters(i + 1);
      const numberBefore = tokens[tokens.length - 1]?.kind === "number";
      if (guess !== undefined && !numberBefore && words[after] && !words[after].name) {
        const sold = (listenFor(words, after, shelf)?.alike ?? 0) >= SURE;
        if (sold || MEASURES[words[after].text]) value = guess;
      }
    }
    if (value !== null) {
      const said = [raw];
      const peek = () => words[i + used]?.text ?? "";
      const units = toNumber(peek());
      if (TENS[text] && units !== null && units >= 1 && units <= 9) {
        value += units;
        said.push(words[i + used].raw);
        used += 1;
      }
      if (peek() === "hundred" || peek() === "sau") {
        value *= 100;
        said.push(words[i + used].raw);
        used += 1;
      }
      if (
        peek() === "and" &&
        words[i + used + 1]?.text === "a" &&
        words[i + used + 2]?.text === "half"
      ) {
        value += 0.5;
        said.push("and a half");
        used += 3;
      }
      if (/^(dozens?|darjan)$/.test(peek())) {
        value *= 12;
        said.push(words[i + used].raw);
        used += 1;
      }
      const measure = MEASURES[peek()];
      if (measure) {
        said.push(words[i + used].raw);
        used += 1;
        tokens.push({ kind: "measure", value, measure, raw: said.join(" ") });
      } else tokens.push({ kind: "number", value, raw: said.join(" ") });
      i += used - 1;
      continue;
    }

    const found = listenFor(words, i, shelf);
    if (found) {
      const said = words.slice(i, i + found.used).map((item) => item.raw);
      tokens.push({ kind: "product", means: found.means, alike: found.alike, raw: said.join(" ") });
      i += found.used - 1;
    } else if (!IGNORED_WORDS.has(text)) tokens.push({ kind: "unknown", raw });
  }

  return tokens;
}

type Segment = {
  words: Array<{ means: string[]; alike: number }>;
  unknown: string[];
  count: number | null;
  measure: { value: number; measure: Measure } | null;
  raw: string[];
};

const fits = (words: Segment["words"], shelf: Shelf) =>
  shelf.items.filter((item) =>
    words.every(({ means }) => means.some((word) => item.words.has(word))),
  );

// Cuts "two atta one salt" into "two atta" and "one salt". Also reads it the other way
// round, "atta two salt one", and with no numbers at all, "atta salt sugar".
function toSegments(tokens: Token[], shelf: Shelf): Segment[] {
  const segments: Segment[] = [];
  let chunk: Exclude<Token, { kind: "break" }>[] = [];

  const closeChunk = () => {
    if (chunk.length === 0) return;
    const named = (token?: Token) => token?.kind === "product" || token?.kind === "unknown";
    const numberLast = named(chunk[0]) && chunk[chunk.length - 1].kind === "number";
    const fresh = (): Segment => ({ words: [], unknown: [], count: null, measure: null, raw: [] });
    let current = fresh();
    const filled = () => current.words.length + current.unknown.length > 0;
    const push = () => {
      if (current.raw.length > 0) segments.push(current);
      current = fresh();
    };

    chunk.forEach((token, index) => {
      if (token.kind === "product") {
        // Two different things said one after the other
        if (filled() && fits([...current.words, token], shelf).length === 0) push();
        current.words.push(token);
      } else if (token.kind === "unknown") {
        if (current.words.length > 0) push();
        current.unknown.push(token.raw);
      } else if (numberLast) {
        if (token.kind === "measure") current.measure = token;
        else {
          current.count = token.value;
          current.raw.push(token.raw);
          push();
          return;
        }
      } else {
        // "atta 5 kg" describes the atta. In "1 kg sugar 2 kg onion" the 2 kg is onion.
        const describes =
          token.kind === "measure" &&
          current.words.length > 0 &&
          !current.measure &&
          !(current.count !== null && named(chunk[index + 1]));
        if (!describes && filled()) push();
        if (token.kind === "number") current.count = token.value;
        else current.measure = token;
      }
      current.raw.push(token.raw);
    });
    push();
    chunk = [];
  };

  for (const token of tokens) {
    if (token.kind === "break") closeChunk();
    else chunk.push(token);
  }
  closeChunk();

  return segments;
}

export function parseVoiceInvoice(
  text: string,
  customers: Customer[],
  products: Product[],
): ParsedVoiceInvoice {
  const heard = text.trim();
  const result: ParsedVoiceInvoice = {
    heard,
    customerId: null,
    customerName: null,
    customerChoices: [],
    lines: [],
    suggestions: [],
    clarifications: [],
    action: detectVoiceAction(heard),
  };
  if (result.action) return result;

  const shelf = readShelf(products);
  const words = toWords(heard, shelf);
  const who = findCustomer(words, customers, shelf);
  if (who.certain) {
    result.customerId = who.matches[0].id;
    result.customerName = who.matches[0].name;
  } else {
    result.customerChoices = who.matches.slice(0, 4).map(({ id, name }) => ({ id, name }));
  }

  for (const segment of toSegments(tokenize(words, shelf), shelf)) {
    // "dosa batter" is not butter: a weak match beside a word nobody knows is no match.
    const weak = segment.words.some((word) => word.alike < SURE);
    if (segment.unknown.length > 0 && weak) {
      result.clarifications.push(segment.raw.join(" "));
      continue;
    }
    // "one mustard oil" is some other oil, so the oil here is offered and not billed.
    const another = segment.unknown.length > 0 && segment.words.length > 0;
    if (segment.unknown.length > 0 && !another) {
      result.clarifications.push(segment.unknown.join(" "));
    }
    if (segment.words.length === 0) {
      if (segment.unknown.length === 0) result.clarifications.push(segment.raw.join(" "));
      continue;
    }

    let found = fits(segment.words, shelf);
    const said = new Set(segment.words.flatMap(({ means }) => means));
    const alike = Math.min(...segment.words.map((word) => word.alike));
    const { measure, count } = segment;

    // "atta 5 kg" means the 5kg pack, if there is one.
    const wanted = measure && measure.value * measure.measure.size;
    const inThatSize = found.filter(
      ({ grams }) => measure && grams?.kind === measure.measure.kind && grams.size === wanted,
    );
    if (inThatSize.length > 0) found = inThatSize;

    // "Oil" is the sunflower oil, and "potato" is not the potato chips.
    const named = found.filter(({ head }) => said.has(head));
    if (named.length > 0) found = [...named, ...found.filter((item) => !named.includes(item))];
    const sure = found.length === 1 || named.length === 1 ? found[0] : null;
    const onlyFlavour = named.length === 0 && [...said].every((word) => FLAVOURS.has(word));

    // "10 kg atta" from 5kg packs is two packs.
    let qty = count ?? 1;
    if (measure && wanted && count === null) {
      const { grams } = found[0];
      qty =
        grams?.kind === measure.measure.kind
          ? wanted / grams.size
          : measure.measure.size === 1000
            ? measure.value
            : 1;
      qty = Math.round(qty * 1000) / 1000;
    }

    const whole = Number.isInteger(qty) && qty >= 1;
    if (sure && whole && alike >= SURE && !onlyFlavour && !another) {
      const existing = result.lines.find((line) => line.productId === sure.product.id);
      if (existing) existing.qty += qty;
      else {
        result.lines.push({
          productId: sure.product.id,
          productName: sure.product.name,
          qty,
          price: sure.product.price,
        });
      }
      continue;
    }

    const billable = Math.max(1, Math.ceil(qty));
    result.suggestions.push({
      originalSegment: segment.raw.join(" "),
      qty: billable,
      candidates: (sure ? [sure] : found).slice(0, 4).map(({ product }) => ({
        productId: product.id,
        productName: product.name,
        price: product.price,
        confidence: Math.round(alike * 100),
      })),
      ...(whole ? {} : { note: `Only whole packs can be billed, so this adds ${billable}.` }),
    });
  }

  return result;
}

/**
 * Browsers offer several guesses at what was said. The first is the most likely English,
 * but another may be the one that makes sense in this shop.
 */
export function bestHearing(guesses: string[], customers: Customer[], products: Product[]): string {
  const sense = (guess: string) => {
    const order = parseVoiceInvoice(guess, customers, products);
    if (order.action) return 3;
    const questions = order.suggestions.length + order.clarifications.length;
    return order.lines.length * 2 + (order.customerId ? 1 : 0) - questions * 2;
  };
  return guesses.reduce((best, guess) => (sense(guess) > sense(best) ? guess : best));
}

export function formatVoiceParseSummary(parsed: ParsedVoiceInvoice) {
  const items =
    parsed.lines.length > 0
      ? parsed.lines.map((line) => `${line.qty}× ${line.productName}`).join(", ")
      : "—";
  const action = parsed.action ? parsed.action.replace(/_/g, " ") : "—";

  return {
    customer: parsed.customerName ?? "—",
    items,
    action,
  };
}

export function isUnpaidInvoiceStatus(status: string) {
  return status === "pending" || status === "partial" || status === "sent" || status === "overdue";
}
