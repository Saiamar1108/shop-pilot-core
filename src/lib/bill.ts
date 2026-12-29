import type { Invoice, Product } from "@/lib/api";
import type { ParsedVoiceInvoice } from "@/lib/voice-invoice";

export type BillLine = { productId: string; name: string; qty: number; price: number };

/** Something only the shopkeeper can settle. Each is answered with one tap. */
export type Question =
  | { kind: "customer"; options: Array<{ id: string; name: string }> }
  | {
      kind: "product";
      said: string;
      qty: number;
      note?: string;
      options: Array<{ productId: string; name: string }>;
    }
  | { kind: "stock"; productId: string; name: string; left: number }
  /** Someone else bought it while this bill was being made. */
  | { kind: "short"; productId: string; name: string; left: number }
  | { kind: "unknown"; said: string };

export const billTotal = (lines: BillLine[]) =>
  Number(lines.reduce((sum, line) => sum + line.qty * line.price, 0).toFixed(2));

export function addProduct(
  lines: BillLine[],
  productId: string,
  qty: number,
  products: Product[],
): { lines: BillLine[]; question?: Question } {
  const product = products.find((item) => item.id === productId);
  if (!product) return { lines };

  const existing = lines.find((line) => line.productId === productId);
  const left = Math.max(0, product.stock - (existing?.qty ?? 0));
  if (qty > left) {
    return { lines, question: { kind: "stock", productId, name: product.name, left } };
  }

  if (existing) {
    return {
      lines: lines.map((line) => (line === existing ? { ...line, qty: line.qty + qty } : line)),
    };
  }
  return { lines: [...lines, { productId, name: product.name, qty, price: product.price }] };
}

export function addOrder(lines: BillLine[], order: ParsedVoiceInvoice, products: Product[]) {
  const questions: Question[] = [];
  if (order.customerChoices.length > 0) {
    questions.push({ kind: "customer", options: order.customerChoices });
  }

  let next = lines;
  for (const item of order.lines) {
    const result = addProduct(next, item.productId, item.qty, products);
    next = result.lines;
    if (result.question) questions.push(result.question);
  }
  for (const suggestion of order.suggestions) {
    questions.push({
      kind: "product",
      said: suggestion.originalSegment,
      qty: suggestion.qty,
      note: suggestion.note,
      options: suggestion.candidates.map(({ productId, productName }) => ({
        productId,
        name: productName,
      })),
    });
  }
  for (const said of order.clarifications) questions.push({ kind: "unknown", said });

  return { lines: next, questions };
}

/** What this customer has bought more than once, most often first. Skips empty shelves. */
export function usualItems(customerId: string, invoices: Invoice[], products: Product[]) {
  const bought = new Map<string, { times: number; qty: number }>();
  const own = invoices
    .filter((invoice) => invoice.customerId === customerId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  for (const invoice of own) {
    for (const item of invoice.lineItems) {
      const entry = bought.get(item.productId) ?? { times: 0, qty: item.quantity };
      entry.times += 1;
      bought.set(item.productId, entry);
    }
  }

  return [...bought.entries()]
    .filter(([, entry]) => entry.times > 1)
    .sort(([, a], [, b]) => b.times - a.times)
    .flatMap(([productId, entry]) => {
      const product = products.find((item) => item.id === productId);
      return product && product.stock > 0
        ? [{ productId, name: product.name, qty: Math.min(entry.qty, product.stock) }]
        : [];
    })
    .slice(0, 4);
}
