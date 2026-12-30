import type { Customer, Invoice, Product } from "@/lib/api";
import { billTotal, type BillLine } from "@/lib/bill";

// A small shop that lives only in the visitor's browser, so billing can be tried for
// real before signing up. It uses the same names and prices as the demo shop.
export const EXAMPLES = ["Rahul, two atta, one salt, five Maggi", "Priya, two milk, three onion"];

/** Ways people really say an order. The last one is unclear on purpose. */
export const PHRASES = [
  "do atta, ek namak",
  "Sneha, teen tel, ek Maggi",
  "char pyaz",
  "Arjun, ek chai, do doodh",
];

/** Products to tap, by the names people use for them. */
export const QUICK: Array<[id: string, name: string]> = [
  ["maggi", "Maggi"],
  ["atta", "Atta"],
  ["salt", "Salt"],
  ["milk", "Milk"],
];

type Bill = { id: string; customerId: string; amount: number; paid: boolean };
export type SampleShop = { products: Product[]; customers: Customer[]; bills: Bill[] };

const COLLECTED_EARLIER = 8864;
const product = (id: string, name: string, price: number, stock: number, minStock = 10) =>
  ({ id, name, price, stock, minStock, sku: `GRO-${id}-01`, category: "Grocery" }) as Product;
const customer = (id: string, name: string) => ({ id, name, phone: "", email: "" }) as Customer;

export const sampleShop = (): SampleShop => ({
  products: [
    product("maggi", "Maggi 2-Min Noodles 560g", 120, 11),
    product("atta", "Aashirvaad Shudh Atta 5kg", 320, 14),
    product("salt", "Tata Iodized Salt 1kg", 28, 31),
    product("milk", "Amul Gold Milk Pasteurized 1L", 74, 6),
    product("silk", "Cadbury Dairy Milk Silk 150g", 125, 81),
    product("onion", "Fresh Red Onion 1kg", 48, 36),
    product("oil", "Fortune Sunflower Oil 1L", 165, 65),
    product("tea", "Brooke Bond Red Label Tea 1kg", 410, 3),
  ],
  customers: [
    customer("rahul", "Rahul Kumar"),
    customer("priya", "Priya Sharma"),
    customer("sneha", "Sneha Patel"),
    customer("arjun", "Arjun Reddy"),
    customer("walkin", "Walk-in customer"),
  ],
  bills: [
    { id: "FM-0233", customerId: "arjun", amount: 1879, paid: false },
    { id: "FM-0223", customerId: "sneha", amount: 3530, paid: false },
  ],
});

export function makeBill(shop: SampleShop, customerId: string, lines: BillLine[]) {
  const total = billTotal(lines);
  const bill: Bill = {
    id: `FM-0${254 + shop.bills.length}`,
    customerId,
    amount: total,
    paid: false,
  };
  const name = shop.customers.find((item) => item.id === customerId)?.name ?? "";
  const next: SampleShop = {
    ...shop,
    products: shop.products.map((item) => {
      const sold = lines.find((line) => line.productId === item.id)?.qty ?? 0;
      return sold > 0 ? { ...item, stock: item.stock - sold } : item;
    }),
    bills: [...shop.bills, bill],
  };
  const invoice = {
    id: bill.id,
    customerId,
    customer: name,
    status: "pending",
    amount: total,
    total,
    paidAmount: 0,
    pendingAmount: total,
    createdAt: new Date().toISOString(),
    lineItems: [],
  } as unknown as Invoice;
  return { shop: next, invoice };
}

export function payBill(shop: SampleShop, id: string, method: string) {
  const bill = shop.bills.find((item) => item.id === id);
  const name = shop.customers.find((item) => item.id === bill?.customerId)?.name ?? "";
  const amount = bill?.amount ?? 0;
  return {
    shop: {
      ...shop,
      bills: shop.bills.map((item) => (item.id === id ? { ...item, paid: true } : item)),
    },
    invoice: {
      id,
      customer: name,
      status: "paid",
      amount,
      total: amount,
      paidAmount: amount,
      pendingAmount: 0,
      paymentMethod: method,
    } as unknown as Invoice,
  };
}

export function moneyOf(shop: SampleShop) {
  const add = (paid: boolean) =>
    shop.bills.filter((bill) => bill.paid === paid).reduce((sum, bill) => sum + bill.amount, 0);
  return { collected: COLLECTED_EARLIER + add(true), owed: add(false) };
}

export function debtsOf(shop: SampleShop) {
  const debts = new Map<string, number>();
  for (const bill of shop.bills) {
    if (!bill.paid) debts.set(bill.customerId, (debts.get(bill.customerId) ?? 0) + bill.amount);
  }
  return [...debts]
    .map(([id, amount]) => ({
      id,
      amount,
      name: shop.customers.find((item) => item.id === id)?.name ?? "",
    }))
    .sort((a, b) => b.amount - a.amount);
}
