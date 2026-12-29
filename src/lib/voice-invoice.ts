import type { Customer, Product } from "@/lib/api";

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
  fifteen: 15,
  twenty: 20,
  dozen: 12,
  dozens: 12,
  double: 2,
  triple: 3,
  // Hindi, as speech recognition writes it in Latin letters
  aadha: 0.5,
  ek: 1,
  do: 2,
  teen: 3,
  char: 4,
  chaar: 4,
  panch: 5,
  paanch: 5,
  chhe: 6,
  che: 6,
  saat: 7,
  aath: 8,
  nau: 9,
  das: 10,
  darjan: 12,
};

// Weights and volumes: "5 kg" is either how much, or which pack.
const MEASURES: Record<string, { short: string; inKilos: number | null }> = {
  kg: { short: "kg", inKilos: 1 },
  kgs: { short: "kg", inKilos: 1 },
  kilo: { short: "kg", inKilos: 1 },
  kilos: { short: "kg", inKilos: 1 },
  g: { short: "g", inKilos: 0.001 },
  gm: { short: "g", inKilos: 0.001 },
  gram: { short: "g", inKilos: 0.001 },
  grams: { short: "g", inKilos: 0.001 },
  l: { short: "l", inKilos: 1 },
  litre: { short: "l", inKilos: 1 },
  litres: { short: "l", inKilos: 1 },
  liter: { short: "l", inKilos: 1 },
  ml: { short: "ml", inKilos: null },
};

const IGNORED_WORDS = new Set([
  "for",
  "customer",
  "bought",
  "purchased",
  "ordered",
  "bill",
  "of",
  "the",
  "a",
  "an",
  "please",
  "packet",
  "packets",
  "pkt",
  "piece",
  "pieces",
  "pc",
  "pcs",
  "pack",
  "packs",
  "bottle",
  "bottles",
  "give",
  "add",
  "ko",
  "ka",
  "ki",
  "ke",
  "wala",
  "wali",
  "dena",
  "dedo",
  "chahiye",
  "bhi",
]);

const SEPARATORS = new Set(["and", "plus", "then", "aur", "phir"]);

// What people call it at the counter, against what is printed on the pack.
const COUNTER_WORDS: Record<string, string> = {
  aata: "atta",
  namak: "salt",
  doodh: "milk",
  dudh: "milk",
  cheeni: "sugar",
  chini: "sugar",
  shakkar: "sugar",
  chawal: "rice",
  tel: "oil",
  sabun: "soap",
  pyaz: "onion",
  pyaaz: "onion",
  aloo: "potato",
  aaloo: "potato",
  tamatar: "tomato",
  anda: "egg",
  ande: "egg",
  chai: "tea",
  haldi: "turmeric",
  mirchi: "chilli",
  dhaniya: "dhania",
  makkhan: "butter",
  dahi: "curd",
  seb: "apple",
  aam: "mango",
};

const ALIASES: Record<string, string[]> = {
  colgate: ["colgate", "max fresh", "maxfresh", "toothpaste", "col gate"],
  eggs: ["egg", "eggs", "farm fresh large eggs", "farm fresh eggs"],
  milk: ["milk", "dairy", "toned milk", "cow milk", "packet milk"],
  palak: ["palak", "spinach", "fresh green palak", "green palak"],
  potato: ["potato", "potatoes", "premium fresh potato", "potatos"],
  tomato: ["tomato", "tomatoes", "fresh tomato", "tamato", "tomatos"],
  onion: ["onion", "onions", "fresh onion", "orian", "onians"],
  bread: ["bread", "sandwich bread", "white bread", "wheat bread", "breadd"],
  biscuit: ["biscuit", "biscuits", "cookie", "cookies"],
  soap: ["soap", "soaps", "bath soap", "body wash"],
  sugar: ["sugar"],
  rice: ["rice", "basmati rice"],
};

function normalizeText(value: string) {
  return value
    .toLowerCase()
    .replace(/[^\w\s.]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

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
    word.endsWith("es") &&
    !word.endsWith("ses") &&
    !word.endsWith("ches") &&
    !word.endsWith("shes")
  )
    return word.slice(0, -2);
  if (word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

function levenshteinDistance(a: string, b: string): number {
  const matrix = [];
  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          Math.min(matrix[i][j - 1] + 1, matrix[i - 1][j] + 1),
        );
      }
    }
  }
  return matrix[b.length][a.length];
}

export function detectVoiceAction(text: string): VoiceAction {
  const normalized = normalizeText(text);
  if (/\bdownload\s+(?:the\s+)?(?:invoice|bill)\b/.test(normalized)) return "download";
  if (/\bsend\s+(?:the\s+)?(?:invoice|bill)\b/.test(normalized)) return "send";
  if (/\b(?:generate|create|make|print|tear)\s+(?:the\s+)?(?:invoice|bill)\b/.test(normalized))
    return "generate_invoice";
  if (/\bmark\s+(?:as\s+)?paid\b/.test(normalized)) return "mark_paid";
  if (/\bnext\s+customer\b/.test(normalized)) return "next_customer";
  if (/\bclear\s+(?:the\s+)?(?:invoice|bill)\b/.test(normalized)) return "clear";
  return null;
}

type Word = { raw: string; text: string };
type Token =
  | { kind: "break" }
  | { kind: "number"; value: number; raw: string }
  | { kind: "measure"; value: number; unit: string; raw: string }
  | { kind: "word"; raw: string; text: string };

const nameWords = (name: string) =>
  normalizeText(name)
    .split(" ")
    .filter((word) => word.length > 1 && !IGNORED_WORDS.has(word));

function toWords(text: string): Word[] {
  return text
    .replace(/[,;|\n]+/g, " , ")
    .replace(/(\D)\.(?=\s|$)/g, "$1 , ")
    .split(/\s+/)
    .map((raw) => ({
      raw: raw.replace(/^[^\w,]+|[^\w,]+$/g, ""),
      text: raw === "," ? "," : raw.toLowerCase().replace(/[^\w.]/g, ""),
    }))
    .filter((word) => word.text);
}

const toNumber = (text: string) =>
  /^\d+(\.\d+)?$/.test(text) ? Number(text) : (NUMBER_WORDS[text] ?? null);

// Finds who the bill is for, and which words said so.
function findCustomer(words: Word[], customers: Customer[], products: Product[]) {
  const spoken = new Set(words.map((word) => word.text));
  const productWords = new Set(
    products.flatMap((product) => normalizeText(product.name).split(" ")),
  );

  const scored = customers
    .map((customer) => {
      const parts = nameWords(customer.name);
      const heard = parts.filter((part) => spoken.has(part) && !productWords.has(part));
      return { customer, heard, complete: heard.length === parts.length };
    })
    .filter((entry) => entry.heard.length > 0);
  const most = Math.max(0, ...scored.map((entry) => entry.heard.length));
  let best = scored.filter((entry) => entry.heard.length === most);
  const complete = best.filter((entry) => entry.complete);
  if (complete.length === 1) best = complete;

  if (best.length > 0) {
    return {
      matches: best.map((entry) => entry.customer),
      certain: best.length === 1,
      used: new Set(best.flatMap((entry) => entry.heard)),
    };
  }

  // Nobody by that name. A name comes before the first number, so look there for a near miss.
  const opening = words.slice(
    0,
    words.findIndex((word) => word.text === "," || toNumber(word.text) !== null),
  );
  for (const { text } of opening) {
    if (text.length < 4 || productWords.has(text) || COUNTER_WORDS[text]) continue;
    const near = customers.filter((customer) =>
      nameWords(customer.name).some(
        (part) => part.length >= 4 && levenshteinDistance(text, part) <= (text.length > 6 ? 2 : 1),
      ),
    );
    if (near.length > 0) return { matches: near, certain: false, used: new Set([text]) };
  }

  return { matches: [], certain: false, used: new Set<string>() };
}

function tokenize(words: Word[]): Token[] {
  const tokens: Token[] = [];

  for (let i = 0; i < words.length; i += 1) {
    const { raw, text } = words[i];
    const next = words[i + 1];

    if (text === "," || SEPARATORS.has(text)) {
      tokens.push({ kind: "break" });
      continue;
    }

    const joined = text.match(/^(\d+(?:\.\d+)?)([a-z]+)$/);
    if (joined && MEASURES[joined[2]]) {
      tokens.push({ kind: "measure", value: Number(joined[1]), unit: joined[2], raw });
      continue;
    }

    const value = toNumber(text);
    if (value !== null) {
      if (next && /^(dozens?|darjan)$/.test(next.text)) {
        tokens.push({ kind: "number", value: value * 12, raw: `${raw} ${next.raw}` });
        i += 1;
      } else if (next && MEASURES[next.text]) {
        tokens.push({ kind: "measure", value, unit: next.text, raw: `${raw} ${next.raw}` });
        i += 1;
      } else {
        tokens.push({ kind: "number", value, raw });
      }
      continue;
    }

    if (!IGNORED_WORDS.has(text)) tokens.push({ kind: "word", raw, text });
  }

  return tokens;
}

type Segment = {
  words: Array<{ raw: string; text: string }>;
  count: number | null;
  measure: { value: number; unit: string } | null;
  raw: string[];
};

// Cuts "two atta one salt" into "two atta" and "one salt". Also reads it the other
// way round, "atta two salt one", which is just as common at a counter.
function toSegments(tokens: Token[]): Segment[] {
  const segments: Segment[] = [];
  let chunk: Exclude<Token, { kind: "break" }>[] = [];

  const closeChunk = () => {
    if (chunk.length === 0) return;
    const numberLast = chunk[0].kind === "word" && chunk[chunk.length - 1].kind === "number";
    const fresh = (): Segment => ({ words: [], count: null, measure: null, raw: [] });
    let current = fresh();
    const push = () => {
      if (current.raw.length > 0) segments.push(current);
      current = fresh();
    };

    for (const token of chunk) {
      if (token.kind === "word") {
        current.words.push(token);
        current.raw.push(token.raw);
      } else if (numberLast) {
        current.raw.push(token.raw);
        if (token.kind === "number") {
          current.count = token.value;
          push();
        } else {
          current.measure = token;
        }
      } else {
        // "atta 5 kg": the weight describes the atta already named
        const describesPack = token.kind === "measure" && current.words.length > 0;
        if (!describesPack && current.words.length > 0) push();
        current.raw.push(token.raw);
        if (token.kind === "number") current.count = token.value;
        else current.measure = token;
      }
    }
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

// At or above this, every word said is on the pack. Below it, it is only a resemblance.
const CLEAR_MATCH = 90;
const POSSIBLE_MATCH = 60;

function scoreProductMatch(spoken: string[], product: Product): number {
  const phrase = spoken.join(" ");
  if (!phrase) return 0;

  const name = normalizeText(product.name);
  const nameTokens = name.split(" ").map(normalizePlural);

  if (name === phrase || normalizeText(product.sku) === phrase) return 100;
  if (spoken.every((word) => nameTokens.includes(word))) {
    return nameTokens[0] === spoken[0] ? 95 : CLEAR_MATCH;
  }
  if (name.includes(phrase)) return 80;

  for (const [key, aliases] of Object.entries(ALIASES)) {
    if ((key === phrase || aliases.includes(phrase)) && name.includes(key)) return 85;
  }

  // A resemblance: some words match, or were heard one or two letters off.
  const long = spoken.filter((word) => word.length > 2);
  const alike = long.filter((word) =>
    nameTokens.some(
      (token) =>
        token.length > 3 &&
        (token === word || levenshteinDistance(word, token) <= (word.length > 5 ? 2 : 1)),
    ),
  );
  return long.length > 0 ? Math.floor((alike.length / long.length) * 70) : 0;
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

  const words = toWords(heard);
  const who = findCustomer(words, customers, products);
  if (who.certain) {
    result.customerId = who.matches[0].id;
    result.customerName = who.matches[0].name;
  } else {
    result.customerChoices = who.matches.slice(0, 4).map(({ id, name }) => ({ id, name }));
  }

  const rest = words.filter((word) => !who.used.has(word.text));

  for (const segment of toSegments(tokenize(rest))) {
    const original = segment.raw.join(" ");
    if (segment.words.length === 0) {
      result.clarifications.push(original);
      continue;
    }

    const spoken = segment.words.map(({ text: word }) =>
      normalizePlural(COUNTER_WORDS[word] ?? word),
    );
    let ranked = products
      .map((product) => ({ product, score: scoreProductMatch(spoken, product) }))
      .filter((entry) => entry.score >= POSSIBLE_MATCH)
      .sort((a, b) => b.score - a.score);

    // "atta 5 kg" means the 5kg pack if there is one, otherwise 5 kilos.
    let qty = segment.count ?? 1;
    if (segment.measure) {
      const { value, unit } = segment.measure;
      const size = `${value}${MEASURES[unit].short}`;
      const inThatSize = ranked.filter(({ product }) =>
        normalizeText(product.name).split(" ").includes(size),
      );
      if (inThatSize.length > 0) ranked = inThatSize;
      else if (segment.count === null) qty = value * (MEASURES[unit].inKilos ?? 1 / value);
    }

    if (ranked.length === 0) {
      result.clarifications.push(segment.words.map((word) => word.raw).join(" "));
      continue;
    }

    const clear = ranked.filter((entry) => entry.score >= CLEAR_MATCH);
    const exact = ranked.filter((entry) => entry.score === 100);
    const sure = exact.length === 1 ? exact[0] : clear.length === 1 ? clear[0] : null;
    const whole = Number.isInteger(qty) && qty >= 1;

    if (sure && whole) {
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
      originalSegment: original,
      qty: billable,
      candidates: (sure ? [sure] : clear.length > 1 ? clear : ranked)
        .slice(0, 4)
        .map(({ product, score }) => ({
          productId: product.id,
          productName: product.name,
          price: product.price,
          confidence: score,
        })),
      ...(whole ? {} : { note: `Only whole packs can be billed, so this adds ${billable}.` }),
    });
  }

  return result;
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
