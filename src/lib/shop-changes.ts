export type StockChange = { productId: string; name: string; before: number; after: number };

export type ShopChanges = {
  /** Money received, and the bills it was for. */
  paid: number;
  paidIds: string[];
  /** Money billed, whether or not it has been paid since. */
  billed: number;
  stock: StockChange[];
};

const nothing = (): ShopChanges => ({ paid: 0, paidIds: [], billed: 0, stock: [] });

// What happened at the counter since the Overview was last open, so that it can
// show the shop catching up instead of just showing different numbers.
let changes = nothing();

export function noteSale(sale: { invoiceId: string; amount: number; stock: StockChange[] }) {
  changes.billed += sale.amount;
  for (const change of sale.stock) {
    const known = changes.stock.find((item) => item.productId === change.productId);
    if (known) known.after = change.after;
    else changes.stock.push({ ...change });
  }
}

export function notePayment(invoiceId: string, amount: number) {
  changes.paid += amount;
  changes.paidIds.push(invoiceId);
}

export function takeChanges(): ShopChanges | null {
  const taken = changes;
  changes = nothing();
  return taken.billed > 0 || taken.paid > 0 ? taken : null;
}

export const forgetChanges = () => void takeChanges();
