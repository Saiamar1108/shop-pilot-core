import { customers, products } from "./shop.mjs";

const idOf = (start) => {
  const found = products.filter((product) => product.name.startsWith(start));
  if (found.length !== 1) throw new Error(`"${start}" names ${found.length} products`);
  return found[0].id;
};

/**
 * right: the bill is exactly what was said, or asks about exactly what was unclear.
 * asked: nothing wrong is on the bill, but the shopkeeper has to tap to finish it.
 * wrong: something wrong is on the bill, or something is missing and nobody is told.
 */
export function judge(parse, [heard, who, items, asks = 0]) {
  const order = parse(heard, customers, products);
  const wanted = Object.fromEntries(Object.entries(items).map(([name, qty]) => [idOf(name), qty]));
  const got = Object.fromEntries(order.lines.map((line) => [line.productId, line.qty]));
  const questions = order.suggestions.length + order.clarifications.length;
  const names = order.customerChoices.map((customer) => customer.name);

  const extra = Object.entries(got).some(([id, qty]) => wanted[id] !== qty);
  const missing = Object.keys(wanted).some((id) => got[id] === undefined);
  const wrongPerson = order.customerName !== null && order.customerName !== who;
  if (order.action || extra || wrongPerson || (missing && questions === 0)) return "wrong";

  // A name that was heard wrong should be offered with one tap, not assumed.
  const personRight =
    asks === "name"
      ? order.customerName === who || names[0] === who
      : order.customerName === who && names.length === 0;
  const askedRight = questions === (asks === "name" ? 0 : asks);
  return !missing && personRight && askedRight ? "right" : "asked";
}

export function score(parse, groups) {
  const rows = Object.entries(groups).map(([group, cases]) => {
    const results = cases.map((item) => ({ heard: item[0], result: judge(parse, item) }));
    const count = (kind) => results.filter(({ result }) => result === kind).length;
    return {
      group,
      total: cases.length,
      right: count("right"),
      asked: count("asked"),
      wrong: count("wrong"),
      results,
    };
  });
  const sum = (key) => rows.reduce((total, row) => total + row[key], 0);
  return {
    rows,
    total: sum("total"),
    right: sum("right"),
    asked: sum("asked"),
    wrong: sum("wrong"),
  };
}
