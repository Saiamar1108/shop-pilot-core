import type { PurchaseOrder } from "@/lib/api";
import { idOf } from "@/lib/reorder";

const DAY_MS = 24 * 60 * 60 * 1000;

export type OrderState = {
  kind: "draft" | "coming" | "part" | "done" | "cancelled";
  label: string;
  late: boolean;
};

const midnight = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const daysFrom = (from: string, to: Date) =>
  Math.round((midnight(to).getTime() - midnight(new Date(from)).getTime()) / DAY_MS);
const count = (days: number) => (days === 1 ? "1 day" : `${days} days`);

/** Where an order is, in the words a shopkeeper would use. */
export function stateOf(order: PurchaseOrder, now: Date): OrderState {
  if (order.status === "Received") return { kind: "done", label: "Arrived", late: false };
  if (order.status === "Cancelled") return { kind: "cancelled", label: "Cancelled", late: false };
  if (order.status === "Draft") return { kind: "draft", label: "Not sent yet", late: false };

  const kind = order.status === "Partially Received" ? "part" : "coming";
  if (order.expectedDeliveryDate) {
    const over = daysFrom(order.expectedDeliveryDate, now);
    if (over > 0) return { kind, label: `${count(over)} late`, late: true };
    if (kind === "coming") {
      const due = over === 0 ? "today" : over === -1 ? "tomorrow" : `in ${count(-over)}`;
      return { kind, label: `Due ${due}`, late: false };
    }
  }
  if (kind === "part") return { kind, label: "Part arrived", late: false };
  const ago = daysFrom(order.sentAt ?? order.createdAt ?? now.toISOString(), now);
  return { kind, label: ago <= 0 ? "Sent today" : `Sent ${count(ago)} ago`, late: false };
}

export const isOpen = (order: PurchaseOrder) => !["Received", "Cancelled"].includes(order.status);

/** Orders that still need something, the most pressing first. */
export function openOrders(orders: PurchaseOrder[], now: Date) {
  const rank = (order: PurchaseOrder) => {
    const state = stateOf(order, now);
    return state.late ? 0 : state.kind === "draft" ? 1 : 2;
  };
  return orders
    .filter(isOpen)
    .sort(
      (a, b) =>
        rank(a) - rank(b) || String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")),
    );
}

export function stillToCome(order: PurchaseOrder) {
  if (!isOpen(order)) return 0;
  const value = order.items.reduce(
    (sum, item) => sum + (item.quantity - (item.receivedQuantity ?? 0)) * item.purchasePrice,
    0,
  );
  return Number(value.toFixed(2));
}

export type Arrival = { qty: number; price: string; batch?: string; expiry?: string };
export type DeliveryItem = {
  product: string;
  receivedQuantity: number;
  purchasePrice?: number;
  batchNumber?: string;
  expiryDate?: string;
};

export function deliveryItems(
  order: PurchaseOrder,
  arrivals: Record<string, Arrival>,
): DeliveryItem[] {
  return order.items.flatMap((item) => {
    const product = idOf(item.product);
    const arrival = arrivals[product];
    if (!arrival || arrival.qty <= 0) return [];
    const price = Number(arrival.price);
    return [
      {
        product,
        receivedQuantity: arrival.qty,
        ...(price > 0 && { purchasePrice: price }),
        ...(arrival.batch?.trim() && { batchNumber: arrival.batch.trim() }),
        ...(arrival.expiry && { expiryDate: new Date(arrival.expiry).toISOString() }),
      },
    ];
  });
}

/** Whether the server already has this delivery, although its reply never came. */
export function wasDelivered(before: PurchaseOrder, sent: DeliveryItem[], latest: PurchaseOrder) {
  const received = (order: PurchaseOrder, product: string) =>
    order.items.find((item) => idOf(item.product) === product)?.receivedQuantity ?? 0;
  return sent.every(
    (item) =>
      received(latest, item.product) >= received(before, item.product) + item.receivedQuantity,
  );
}

/** Average days from sending an order to it arriving. Null until one has arrived. */
export function usualDays(orders: PurchaseOrder[]) {
  const times = orders.flatMap((order) => {
    const from = order.sentAt ?? order.createdAt;
    return order.status === "Received" && order.receivedDate && from
      ? [Math.max(0, daysFrom(from, new Date(order.receivedDate)))]
      : [];
  });
  return times.length > 0
    ? Math.round(times.reduce((sum, days) => sum + days, 0) / times.length)
    : null;
}
