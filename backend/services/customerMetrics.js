const Customer = require("../models/Customer");
const Invoice = require("../models/Invoice");
const { getOutstandingAmount } = require("../utils/invoiceAmounts");

const VIP_SPEND_THRESHOLD = 20000;
const NEW_SPEND_THRESHOLD = 5000;

function roundCurrency(value) {
  const parsed = Number(value || 0);
  return parseFloat((Number.isFinite(parsed) ? parsed : 0).toFixed(2));
}

function getCustomerType(totalSpent) {
  if (totalSpent >= VIP_SPEND_THRESHOLD) return "VIP";
  if (totalSpent < NEW_SPEND_THRESHOLD) return "New";
  return "Regular";
}

function getLegacyStatus(customerType) {
  if (customerType === "VIP") return "vip";
  if (customerType === "Regular") return "regular";
  return "new";
}

function getFavoriteProduct(invoices) {
  const productStats = new Map();

  for (const invoice of invoices) {
    for (const item of invoice.lineItems || []) {
      const name = item.productName || "Unknown product";
      const current = productStats.get(name) || { quantity: 0, revenue: 0 };

      productStats.set(name, {
        quantity: current.quantity + Number(item.quantity || 0),
        revenue: current.revenue + Number(item.lineTotal || 0),
      });
    }
  }

  let favorite = "";
  let best = { quantity: 0, revenue: 0 };

  for (const [name, stats] of productStats.entries()) {
    if (
      stats.quantity > best.quantity ||
      (stats.quantity === best.quantity && stats.revenue > best.revenue)
    ) {
      favorite = name;
      best = stats;
    }
  }

  return favorite;
}

const INVOICE_FIELDS =
  "customer lineItems.productName lineItems.quantity lineItems.lineTotal status total amount paidAmount pendingAmount paidAt createdAt";

async function calculateCustomerMetrics(customerId) {
  const [customer, invoices] = await Promise.all([
    Customer.findById(customerId).select("createdAt lastOrder").lean(),
    Invoice.find({ customer: customerId }).select(INVOICE_FIELDS).sort({ createdAt: 1 }).lean(),
  ]);
  return summarize(customer, invoices);
}

// `invoices` are one customer's, oldest first.
function summarize(customer, invoices) {
  const totalPurchases = invoices.length;
  const totalBilled = roundCurrency(
    invoices.reduce((sum, invoice) => sum + Number(invoice.total ?? invoice.amount ?? 0), 0),
  );
  const totalSpent = roundCurrency(
    invoices.reduce((sum, invoice) => sum + Number(invoice.paidAmount || 0), 0),
  );
  const pendingAmount = roundCurrency(
    invoices.reduce((sum, invoice) => sum + getOutstandingAmount(invoice), 0),
  );
  const fallbackDate = customer?.lastOrder || customer?.createdAt || new Date();
  const lastPurchaseDate = invoices.length
    ? invoices[invoices.length - 1].createdAt || fallbackDate
    : fallbackDate;
  const favoriteProduct = getFavoriteProduct(invoices);
  const paidInvoices = invoices
    .filter((invoice) => invoice.status === "paid")
    .sort((a, b) => new Date(b.paidAt || b.createdAt) - new Date(a.paidAt || a.createdAt));
  const lastPaymentDate = paidInvoices[0]?.paidAt || paidInvoices[0]?.createdAt || null;
  const customerType = getCustomerType(totalSpent);

  return {
    totalPurchases,
    totalBilled,
    totalSpent,
    lastPurchaseDate,
    favoriteProduct,
    pendingAmount,
    lastPaymentDate,
    customerType,
    orders: totalPurchases,
    billed: totalBilled,
    spent: totalSpent,
    due: pendingAmount,
    pendingPayments: pendingAmount,
    lastOrder: lastPurchaseDate,
    status: getLegacyStatus(customerType),
  };
}

async function recalculateCustomerMetrics(customerId) {
  const metrics = await calculateCustomerMetrics(customerId);
  return Customer.findByIdAndUpdate(
    customerId,
    { $set: metrics },
    { new: true, runValidators: true },
  );
}

const same = (a, b) =>
  a instanceof Date || b instanceof Date ? +new Date(a) === +new Date(b) : a === b;

// Reads everything at once and saves only what changed. Going customer by customer
// took over ten seconds on a small server. Pass a shop to leave the others alone.
async function recalculateAllCustomerMetrics(filter = {}) {
  const customers = await Customer.find(filter).select("-orderHistory").lean();
  const invoices = await Invoice.find({ customer: { $in: customers.map(({ _id }) => _id) } })
    .select(INVOICE_FIELDS)
    .sort({ createdAt: 1 })
    .lean();

  const byCustomer = new Map();
  for (const invoice of invoices) {
    const key = String(invoice.customer);
    if (!byCustomer.has(key)) byCustomer.set(key, []);
    byCustomer.get(key).push(invoice);
  }

  const updates = [];
  for (const customer of customers) {
    const metrics = summarize(customer, byCustomer.get(String(customer._id)) || []);
    const changed = Object.entries(metrics).filter(
      ([field, value]) => field in Customer.schema.paths && !same(customer[field], value),
    );
    if (changed.length) {
      updates.push({
        updateOne: { filter: { _id: customer._id }, update: { $set: Object.fromEntries(changed) } },
      });
    }
  }
  if (updates.length) await Customer.bulkWrite(updates, { ordered: false });
}

module.exports = {
  calculateCustomerMetrics,
  recalculateAllCustomerMetrics,
  recalculateCustomerMetrics,
};
