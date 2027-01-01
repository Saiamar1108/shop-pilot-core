// Thousands of made-up orders, to hunt for silent mistakes. Repeatable: same seed, same orders.
import { customers } from "./shop.mjs";

const ITEMS = [
  ["Aashirvaad", "atta", "aata", "ata", "aashirvaad atta", "atta packet"],
  ["Tata", "salt", "namak", "tata salt", "namaak", "solt"],
  ["Maggi", "maggi", "maggie", "magi", "maggy", "maggi noodles"],
  ["Fine Sugar", "sugar", "cheeni", "chini", "shugar", "suger"],
  ["Thick Curd", "curd", "dahi", "card", "dahee"],
  ["Farm Fresh", "eggs", "egg", "ande", "anda", "egs"],
  ["Fresh Red Onion", "onion", "onions", "pyaz", "pyaaz", "pyaj", "onian"],
  ["Premium Fresh Potato", "potato", "potatoes", "aloo", "alu", "potatos"],
  ["Fresh Red Tomato", "tomato", "tomatoes", "tamatar", "tomatos"],
  ["Ooty", "carrot", "carrots", "gajar", "carat"],
  ["Colgate", "colgate", "call gate", "cool gate", "kolgate"],
  ["Nescafe", "nescafe", "coffee", "nescaffe", "nes cafe"],
  ["Brooke", "tea", "chai", "red label", "chai patti"],
  ["Kurkure", "kurkure", "kurkuri", "cur cure", "kurkura"],
  ["Lays", "lays", "lace", "chips", "leys"],
  ["Amul Fresh Paneer", "paneer", "panir", "panner", "amul paneer"],
  ["Amul Butter", "butter", "makkhan", "amul butter", "buttar"],
  ["Britannia Cheese", "cheese", "cheez", "chees"],
  ["Coca Cola", "coca cola", "coke", "coca-cola", "koka kola"],
  ["Parle-G", "parle g", "parle-g", "biscuit", "parley g"],
  ["Harpic", "harpic", "hair pick", "harpik"],
  ["Vim", "vim", "wim"],
  ["Fortune", "sunflower oil", "tel", "fortune oil", "oil"],
  ["Quality Maida", "maida", "mayda", "flour"],
  ["Suji", "suji", "sooji"],
  ["Premium Toor", "toor dal", "tur dal", "toor daal"],
  ["Organic Moong", "moong dal", "mung dal"],
  ["Organic Turmeric", "turmeric", "haldi", "turmaric"],
  ["Clinic", "shampoo", "clinic plus", "shampu"],
  ["Dettol", "dettol", "detol", "handwash"],
];
const NUMBERS = [
  [1, "one", "1", "ek", "won"],
  [2, "two", "2", "do", "to", "too"],
  [3, "three", "3", "teen", "tree"],
  [4, "four", "4", "char", "for"],
  [5, "five", "5", "paanch", "punch"],
  [6, "six", "6", "chhe"],
  [7, "seven", "7", "saat"],
  [8, "eight", "8", "aath", "ate"],
  [9, "nine", "9", "nau"],
  [10, "ten", "10", "das", "dus"],
  [12, "twelve", "12", "barah", "one dozen"],
  [15, "fifteen", "15", "pandrah"],
  [24, "twenty four", "24", "two dozen"],
];
const JOINS = [" ", " ", " ", ", ", " and ", " aur "];

export function manyOrders(count, seed = 7) {
  let state = seed;
  const random = () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
  const pick = (list) => list[Math.floor(random() * list.length)];
  return Array.from({ length: count }, () => {
    const customer =
      random() < 0.6
        ? pick(customers.filter(({ name }) => name !== "Walk-in customer")).name
        : null;
    const wanted = {};
    const said = [];
    for (let size = 1 + Math.floor(random() * 4); size > 0; size -= 1) {
      const [item, ...names] = pick(ITEMS);
      if (wanted[item]) continue;
      const [qty, ...words] = pick(NUMBERS);
      wanted[item] = qty;
      said.push(`${pick(words)} ${pick(names)}`);
    }
    const order = said.reduce((all, part) => all + pick(JOINS) + part);
    return [`${customer ? `${customer.split(" ")[0]} ` : ""}${order}`, customer, wanted];
  });
}
