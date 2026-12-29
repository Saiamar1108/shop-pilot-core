import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { loadApp, rootDir } from "./helpers.mjs";

let app;
let payment;
before(async () => {
  app = await loadApp("http://127.0.0.1:1");
  payment = await app.load("/src/lib/invoice/messages.ts");
});
after(() => app?.close());

const shop = {
  storeName: "Fresh Mart",
  upiId: "",
  phone: "9876543210",
  address: "",
  gstNumber: "",
};
const unpaid = {
  id: "INV-1",
  invoiceNumber: "INV-1",
  customer: "Asha",
  status: "pending",
  lineItems: [],
  amount: 1268,
  total: 1268,
  subtotal: 1268,
  tax: 0,
  taxRate: 0,
  paidAmount: 0,
  pendingAmount: 1268,
  discount: 0,
  createdAt: "2026-01-05T10:00:00.000Z",
};

test("a shop without a UPI ID never gets an invented one", () => {
  assert.equal(payment.paymentLinkFor(unpaid, shop), "");
  assert.doesNotMatch(
    payment.generateInvoiceWhatsAppMessage({ invoice: unpaid, business: shop }),
    /upi:\/\/|@upi/,
  );
});

test("the payment link asks for what is still owed, and nothing once paid", () => {
  const withUpi = { ...shop, upiId: "fresh@example" };

  assert.equal(
    payment.paymentLinkFor(
      { ...unpaid, status: "partial", paidAmount: 268, pendingAmount: 1000 },
      withUpi,
    ),
    "upi://pay?pa=fresh@example&pn=Fresh%20Mart&am=1000.00&tn=INV-1&tr=INV-1&cu=INR",
  );
  assert.equal(payment.paymentLinkFor({ ...unpaid, status: "paid" }, withUpi), "");
});

test("a bill without added tax does not mention 0% tax", () => {
  assert.doesNotMatch(
    payment.generateInvoiceWhatsAppMessage({ invoice: unpaid, business: shop }),
    /Tax|GST \(/,
  );
});

test("QR codes are drawn in the app, not by another website", async () => {
  const { qrModules } = await app.load("/src/lib/invoice/qr.ts");
  const { size, dark } = qrModules("upi://pay?pa=fresh@example&am=1.00&cu=INR");

  assert.ok(size >= 21);
  assert.ok(dark(0, 0) && dark(size - 1, 0) && dark(0, size - 1), "finder patterns are missing");
  assert.throws(() => execFileSync("grep", ["-rl", "api.qrserver.com", `${rootDir}src`]));
});

test("a reminder asks for everything a person owes, in one message", () => {
  const text = payment.debtReminder(
    { customer: "Asha Rao", amount: 600, invoiceIds: ["INV-1", "INV-3"] },
    { ...shop, upiId: "fresh@example" },
  );

  assert.match(text, /Asha/);
  assert.match(text, /₹600/);
  assert.match(text, /INV-1, INV-3/);
  assert.match(text, /fresh@example/);
  assert.doesNotMatch(
    payment.debtReminder({ customer: "Asha", amount: 1, invoiceIds: ["A"] }, shop),
    /UPI/,
  );
});

test("a QR code with no amount leaves it out, so the payer can type one", async () => {
  const { buildUpiPaymentUrl } = await app.load("/src/lib/invoice/messages.ts");
  const link = buildUpiPaymentUrl({ upiId: "shop@bank", payeeName: "My Shop", amount: 0 });
  assert.match(link, /pa=shop(@|%40)bank/);
  assert.doesNotMatch(link, /[?&]am=/);
});
