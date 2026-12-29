import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "./helpers.mjs";

let app;
before(async () => {
  app = await loadApp("http://127.0.0.1:1");
});
after(() => app?.close());

test("amounts on a PDF bill use letters its font has, because it has no rupee sign", async () => {
  const { generateInvoicePDF } = await app.load("/src/lib/invoice/pdf.ts");
  const pdf = await generateInvoicePDF({
    invoice: {
      id: "FM-1",
      customer: "Asha",
      createdAt: "2026-06-17T10:00:00Z",
      status: "pending",
      amount: 1300,
      total: 1300,
      subtotal: 1300,
      tax: 0,
      taxRate: 0,
      paidAmount: 0,
      pendingAmount: 1300,
      lineItems: [{ productName: "Rice 5kg", quantity: 2, unitPrice: 650, lineTotal: 1300 }],
    },
    business: { storeName: "FreshMart", upiId: "shop@bank", gstNumber: "", phone: "", address: "" },
    customerName: "Asha",
  });
  const text = pdf.output();
  assert.match(text, /\(Rs\. 650\) Tj/);
  assert.match(text, /\(Rs\. 1,300\) Tj/);
});
