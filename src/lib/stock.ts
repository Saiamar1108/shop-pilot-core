import { getProducts, updateProduct, type Product } from "@/lib/api";
import { invalidateCache } from "@/lib/apiCache";

export type StockMode = "add" | "count";
type Movement = { type: string; quantity: number };

export const nextStock = (current: number, mode: StockMode, amount: number) =>
  mode === "add" ? current + amount : amount;

/** Whether this change is among the movements recorded since the first attempt. */
export const wasSaved = (knownMovements: number, movements: Movement[], change: number) =>
  movements
    .slice(knownMovements)
    .some((movement) => movement.type !== "sold" && movement.quantity === change);

export function stockProblem(typed: string, mode: StockMode) {
  const amount = Number(typed);
  if (!typed.trim() || (mode === "add" && amount === 0)) {
    return mode === "add" ? "Enter how many arrived." : "Enter how many are on the shelf.";
  }
  return Number.isInteger(amount) && amount >= 0 ? null : "Enter a whole number.";
}

/** The first attempt, kept so that a retry can tell whether it went through. */
export type StockAttempt = { movements: number; change: number };

export async function saveStock(
  product: Product,
  mode: StockMode,
  amount: number,
  earlier?: StockAttempt,
  onAttempt?: (attempt: StockAttempt) => void,
) {
  // Something may have been sold since this page loaded, so start from the newest count.
  invalidateCache("products");
  const fresh = (await getProducts()).find((item) => item.id === product.id) ?? product;
  const movements: Movement[] = fresh.stockMovements ?? [];
  if (earlier && wasSaved(earlier.movements, movements, earlier.change)) return fresh;

  const stock = nextStock(fresh.stock, mode, amount);
  if (stock === fresh.stock) return fresh;
  onAttempt?.({ movements: movements.length, change: stock - fresh.stock });
  return updateProduct(product.id, { stock });
}
