import type { Product, PurchaseOrder, Supplier } from "@/lib/api";

/** What to order, by product id. */
export type Basket = Record<string, { qty: number; supplierId?: string }>;

export type OrderLine = { productId: string; name: string; qty: number; cost: number };
export type SupplierOrder = { supplier: Supplier; lines: OrderLine[]; total: number };

const DEFAULT_TARGET = 50;
const WAITING = ["Draft", "Sent", "Confirmed", "Partially Received"];

type Ref = string | { id?: string; _id?: string } | null | undefined;
export const idOf = (ref: Ref) =>
  String((typeof ref === "object" ? ref?._id || ref?.id : ref) ?? "");

export const suggestedQty = (product: Product) =>
  Math.max(1, (product.targetStock ?? DEFAULT_TARGET) - product.stock);

/** The usual supplier, or else whoever it was last bought from. */
export function supplierFor(product: Product, suppliers: Supplier[]) {
  const find = (id: string) => suppliers.find((supplier) => idOf(supplier) === id);
  const last = [...(product.purchaseHistory ?? [])].sort((a, b) =>
    String(b.purchaseDate).localeCompare(String(a.purchaseDate)),
  )[0];
  return find(idOf(product.defaultSupplier)) ?? find(idOf(last?.supplier));
}

export function groupBySupplier(basket: Basket, products: Product[], suppliers: Supplier[]) {
  const orders = new Map<string, SupplierOrder>();
  const missing: Product[] = [];
  for (const [productId, { qty, supplierId }] of Object.entries(basket)) {
    const product = products.find((item) => item.id === productId);
    if (!product) continue;
    const supplier =
      suppliers.find((item) => idOf(item) === supplierId) ?? supplierFor(product, suppliers);
    if (!supplier) {
      missing.push(product);
      continue;
    }
    const order = orders.get(idOf(supplier)) ?? { supplier, lines: [], total: 0 };
    const cost = product.costPrice || product.price;
    order.lines.push({ productId, name: product.name, qty, cost });
    order.total = Number((order.total + qty * cost).toFixed(2));
    orders.set(idOf(supplier), order);
  }
  return { orders: [...orders.values()], missing };
}

const signature = (lines: Array<{ id: string; qty: number }>) =>
  lines
    .map((line) => `${line.id}:${line.qty}`)
    .sort()
    .join();

/**
 * Finds an order the server saved although its reply never arrived, so that a retry
 * does not order everything twice. `known` holds the orders from before the attempt.
 */
export function findSaved(
  order: { supplier: Supplier; lines: Array<{ productId: string; qty: number }> },
  saved: PurchaseOrder[],
  known: Set<string>,
) {
  const wanted = signature(order.lines.map((line) => ({ id: line.productId, qty: line.qty })));
  return saved.find(
    (item) =>
      !known.has(idOf(item)) &&
      idOf(item.supplier) === idOf(order.supplier) &&
      signature(item.items.map((line) => ({ id: idOf(line.product), qty: line.quantity }))) ===
        wanted,
  );
}

/** How many of each product are ordered and have not arrived. */
export function onOrder(orders: PurchaseOrder[]) {
  const waiting = new Map<string, number>();
  for (const order of orders) {
    if (!WAITING.includes(order.status)) continue;
    for (const item of order.items) {
      const left = item.quantity - (item.receivedQuantity ?? 0);
      const id = idOf(item.product);
      if (left > 0) waiting.set(id, (waiting.get(id) ?? 0) + left);
    }
  }
  return waiting;
}

/** Many suppliers use one number for calls and WhatsApp. */
export const whatsAppOf = (supplier?: Supplier) =>
  supplier?.whatsAppNumber || supplier?.mobileNumber || "";

export function orderMessage(
  order: { number: string; contact?: string; lines: Array<{ name: string; qty: number }> },
  shopName: string,
) {
  const hello = order.contact ? `Hello ${order.contact.split(" ")[0]}` : "Hello";
  return [
    `${hello}, an order from ${shopName} (${order.number}):`,
    "",
    ...order.lines.map((line) => `${line.qty} x ${line.name}`),
    "",
    "Please confirm the price and the delivery day. Thank you.",
  ].join("\n");
}

// Kept while moving between pages, so a half-made order is not lost.
let kept: Basket = {};
export const keptBasket = () => kept;
export const keepBasket = (basket: Basket) => void (kept = basket);
