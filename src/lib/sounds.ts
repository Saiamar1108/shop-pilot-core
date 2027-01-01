// Compares words by how they sound. Speech recognition writes "call gate" for Colgate
// and "namaq" for namak, so spelling says very little about what was meant.

const CONSONANTS: Record<string, string> = {
  क: "k",
  ख: "kh",
  ग: "g",
  घ: "gh",
  ङ: "n",
  च: "ch",
  छ: "ch",
  ज: "j",
  झ: "jh",
  ञ: "n",
  ट: "t",
  ठ: "th",
  ड: "d",
  ढ: "dh",
  ण: "n",
  त: "t",
  थ: "th",
  द: "d",
  ध: "dh",
  न: "n",
  प: "p",
  फ: "ph",
  ब: "b",
  भ: "bh",
  म: "m",
  य: "y",
  र: "r",
  ल: "l",
  व: "v",
  श: "sh",
  ष: "sh",
  स: "s",
  ह: "h",
  ळ: "l",
};
const VOWELS: Record<string, string> = {
  अ: "a",
  आ: "aa",
  इ: "i",
  ई: "ee",
  उ: "u",
  ऊ: "oo",
  ए: "e",
  ऐ: "ai",
  ओ: "o",
  औ: "au",
  ऑ: "o",
  ऋ: "ri",
};
const SIGNS: Record<string, string> = {
  "ा": "aa",
  "ि": "i",
  "ी": "ee",
  "ु": "u",
  "ू": "oo",
  "े": "e",
  "ै": "ai",
  "ो": "o",
  "ौ": "au",
  "ॉ": "o",
  "ृ": "ri",
};
const NASAL = new Set(["ं", "ँ"]);
const SILENT = new Set(["़", "ः", "\u200c", "\u200d"]);
const HALANT = "्";

/** Hindi script in English letters: "मैगी" becomes "maigee". Other text is left as it is. */
export function romanize(text: string): string {
  const letters = [...text.normalize("NFD").normalize("NFC")];
  let out = "";
  for (let i = 0; i < letters.length; i += 1) {
    const letter = letters[i];
    if (CONSONANTS[letter]) {
      out += CONSONANTS[letter];
      let next = letters[i + 1];
      if (next === "़") next = letters[(i += 1) + 1];
      // A bare consonant carries a short "a", which is not said at the end of a word.
      if (next && (CONSONANTS[next] || VOWELS[next] || NASAL.has(next))) out += "a";
      if (next === HALANT) i += 1;
    } else if (VOWELS[letter]) out += VOWELS[letter];
    else if (SIGNS[letter]) out += SIGNS[letter];
    else if (NASAL.has(letter)) out += "n";
    else if (letter >= "०" && letter <= "९") out += String(letter.charCodeAt(0) - 0x0966);
    else if (letter === "।") out += ",";
    else if (!SILENT.has(letter)) out += letter;
  }
  return out;
}

/** The sound of a word, with the spelling differences between English and Hindi ironed out. */
export function soundOf(word: string): string {
  return word
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .replace(/a+/g, "a")
    .replace(/([aeiou])h$/, "$1")
    .replace(/([^aeiou])y(?=[aeiou])/g, "$1i")
    .replace(/c(?=[eiy])/g, "s")
    .replace(/a([^aeiou])e$/, "e$1")
    .replace(/(ay|ai|ei|ey)/g, "e")
    .replace(/(ee|ea|ie|y$)/g, "i")
    .replace(/(oo|ou)/g, "u")
    .replace(/(au|aw|oa)/g, "o")
    .replace(/ph/g, "f")
    .replace(/x/g, "ks")
    .replace(/ch/g, "C")
    .replace(/(ck|q|c)/g, "k")
    .replace(/C/g, "c")
    .replace(/w/g, "v")
    .replace(/z/g, "s")
    .replace(/([stdbkgj])h/g, "$1")
    .replace(/(.)\1+/g, "$1")
    .replace(/(.{2,})e$/, "$1");
}

const isVowel = (letter: string) => "aeiou".includes(letter);

/** From 0 to 1: how alike two sounds are. A different vowel counts half. */
export function soundsAlike(a: string, b: string): number {
  if (a === b) return 1;
  if (!a || !b) return 0;
  // Recognition hardly ever gets the first consonant wrong, and this rules out most nonsense.
  if (a[0] !== b[0] && !(isVowel(a[0]) && isVowel(b[0]))) return 0;
  const cost = (letter: string) => (isVowel(letter) ? 0.5 : 1);
  let row = [0];
  for (const letter of b) row.push(row[row.length - 1] + cost(letter));
  for (const from of a) {
    const next = [row[0] + cost(from)];
    for (let j = 1; j <= b.length; j += 1) {
      const to = b[j - 1];
      const swap = from === to ? 0 : isVowel(from) && isVowel(to) ? 0.5 : 1;
      next.push(Math.min(row[j - 1] + swap, row[j] + cost(from), next[j - 1] + cost(to)));
    }
    row = next;
  }
  return 1 - row[b.length] / Math.max(a.length, b.length);
}
