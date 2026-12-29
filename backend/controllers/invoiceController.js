const Invoice = require("../models/Invoice");
const Customer = require("../models/Customer");
const Product = require("../models/Product");
const mongoose = require("mongoose");
const env = require("../config/env");
const asyncHandler = require("../middlewares/asyncHandler");

const {
  calculateInvoiceTotals,
  buildLineItems,
  generateInvoiceNumber,
} = require("../utils/calculateInvoice");
const { numberOrZero } = require("../utils/invoiceAmounts");

const { recalculateCustomerMetrics } = require("../services/customerMetrics");
const { ensureDemoData } = require("../utils/demoData");
const { createNotification } = require("../services/notificationService");
const { calculateFinancialSummary } = require("../services/financialSummary");

async function refreshOverdueInvoices(shopId) {
  await Invoice.updateMany(
    {
      status: { $in: ["pending", "sent"] },
      dueDate: { $lt: new Date() },
      shopId,
    },
    {
      $set: { status: "overdue" },
    },
  );
}

exports.getInvoices = asyncHandler(async (req, res) => {
  await refreshOverdueInvoices(req.shopId);

  const { status, customer } = req.query;
  const filter = { shopId: req.shopId };

  if (status) filter.status = status;
  if (customer) filter.customer = customer;

  const invoices = await Invoice.find(filter)
    .populate("customer", "name email phone address gstNumber")
    .sort({ createdAt: -1 });

  res.json({
    success: true,
    count: invoices.length,
    data: invoices,
  });
});

exports.getInvoiceSummary = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const filter = status ? { status, shopId: req.shopId } : { shopId: req.shopId };

  const summary = await calculateFinancialSummary(filter);

  res.json({
    success: true,
    data: summary,
  });
});

const POPULATED_CUSTOMER_FIELDS = "name email phone address gstNumber";
const MAX_NUMBER_ATTEMPTS = 10;

async function releaseStock(lineItems, shopId) {
  for (const item of lineItems) {
    await Product.updateOne(
      { _id: item.product, shopId },
      { $inc: { stock: item.quantity, sold: -item.quantity } },
    );
  }
}

// Takes stock only if enough is left at that instant, so two counters selling the
// last pack together cannot both succeed.
async function reserveStock(lineItems, shopId) {
  const reserved = [];

  for (const item of lineItems) {
    const result = await Product.updateOne(
      { _id: item.product, shopId, stock: { $gte: item.quantity } },
      { $inc: { stock: -item.quantity, sold: item.quantity } },
    );

    if (result.modifiedCount === 0) {
      await releaseStock(reserved, shopId);
      const product = await Product.findOne({ _id: item.product, shopId }).select("stock").lean();
      const available = Number(product?.stock ?? 0);
      const error = new Error(`Only ${available} units available for ${item.productName}`);
      error.statusCode = 400;
      error.code = "INSUFFICIENT_STOCK";
      error.details = {
        requested: item.quantity,
        available,
        productId: String(item.product),
        productName: item.productName,
      };
      throw error;
    }

    reserved.push(item);
  }
}

// Two bills made together can pick the same next number; the later one tries again.
async function insertWithNextNumber(fields, shopId) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await Invoice.create({ ...fields, invoiceNumber: await generateInvoiceNumber(shopId) });
    } catch (err) {
      const numberTaken = err.code === 11000 && err.keyPattern?.invoiceNumber;
      if (!numberTaken || attempt === MAX_NUMBER_ATTEMPTS) throw err;
      await new Promise((resolve) => setTimeout(resolve, Math.random() * 20 * attempt));
    }
  }
}

exports.createInvoice = asyncHandler(async (req, res) => {
  const { customer: customerId, lineItems: rawItems, status, taxRate } = req.body;
  const requestId =
    typeof req.body.requestId === "string" ? req.body.requestId.trim().slice(0, 100) : "";

  const findEarlierBill = () =>
    requestId
      ? Invoice.findOne({ shopId: req.shopId, requestId }).populate(
          "customer",
          POPULATED_CUSTOMER_FIELDS,
        )
      : null;

  const earlierBill = await findEarlierBill();
  if (earlierBill) {
    return res.json({ success: true, data: earlierBill });
  }

  if (!customerId || !rawItems?.length) {
    res.status(400);
    throw new Error("Customer and at least one line item are required");
  }

  const customer = await Customer.findOne({ _id: customerId, shopId: req.shopId });

  if (!customer) {
    res.status(404);
    throw new Error("Customer not found");
  }

  const lineItems = await buildLineItems(rawItems, req.shopId);

  const rate = numberOrZero(taxRate ?? env.taxRate);
  const { subtotal, tax, total } = calculateInvoiceTotals(lineItems, rate);

  await reserveStock(lineItems, req.shopId);

  let invoice;
  try {
    invoice = await insertWithNextNumber(
      {
        ...(requestId ? { requestId } : {}),
        customer: customer._id,
        customerName: customer.name,
        lineItems,
        subtotal,
        taxRate: rate,
        tax,
        total,
        paidAmount: status === "paid" ? total : 0,
        pendingAmount: status === "paid" ? 0 : total,
        paidAt: status === "paid" ? new Date() : null,
        status: status || "pending",
        dueDate: req.body.dueDate
          ? new Date(req.body.dueDate)
          : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        shopId: req.shopId,
      },
      req.shopId,
    );
  } catch (err) {
    await releaseStock(lineItems, req.shopId);
    // The same bill arrived twice at once and the other copy was saved first.
    if (err.code === 11000 && err.keyPattern?.requestId) {
      return res.json({ success: true, data: await findEarlierBill() });
    }
    throw err;
  }

  await Product.bulkWrite(
    lineItems.map((item) => ({
      updateOne: {
        filter: { _id: item.product, shopId: req.shopId },
        update: {
          $push: {
            stockMovements: {
              type: "sold",
              quantity: -item.quantity,
              note: `Sold on invoice ${invoice.invoiceNumber}`,
              createdAt: new Date(),
            },
          },
        },
      },
    })),
  );

  const updatedProductIds = lineItems.map((item) => item.product);
  const updatedProducts = await Product.find({
    _id: { $in: updatedProductIds },
    shopId: req.shopId,
  }).lean();

  const lowStockNotifications = updatedProducts
    .filter((product) => Number(product.stock) <= env.lowStockThreshold)
    .map((product) => ({
      type: "low_stock",
      message: `Low stock: ${product.name} only ${product.stock} left`,
      relatedId: String(product._id),
      key: `low-stock-${String(product._id)}`,
      shopId: req.shopId,
    }));

  // The sale is already saved, so a failed alert must not be reported as a failed
  // sale: the cashier would retry and bill the customer twice.
  for (const notification of lowStockNotifications) {
    try {
      await createNotification(notification);
    } catch (err) {
      console.error("Low stock alert failed:", err.message);
    }
  }

  customer.orderHistory = Array.isArray(customer.orderHistory) ? customer.orderHistory : [];

  customer.orderHistory.push(invoice._id);

  await customer.save();
  await recalculateCustomerMetrics(customer._id);

  const populated = await Invoice.findById(invoice._id).populate(
    "customer",
    "name email phone address gstNumber",
  );

  await createNotification({
    type: "invoice_created",
    message: `Invoice ${invoice.invoiceNumber} created`,
    relatedId: invoice.invoiceNumber,
    key: `invoice-${invoice.invoiceNumber}`,
    shopId: req.shopId,
  });

  res.status(201).json({
    success: true,
    data: populated,
  });
});

exports.updateInvoicePayment = asyncHandler(async (req, res) => {
  const { status, paidAmount, paymentMethod } = req.body;

  const identifier = String(req.params.id || "").trim();

  const lookup = [{ invoiceNumber: identifier }];

  if (mongoose.Types.ObjectId.isValid(identifier)) {
    lookup.unshift({ _id: identifier });
  }

  // Invoice numbers repeat across shops, so every lookup must include the shop.
  let invoice = await Invoice.findOne({
    shopId: req.shopId,
    $or: lookup,
  });

  if (!invoice) {
    const legacy = await Invoice.collection.findOne({
      id: identifier,
      shopId: req.shopId,
    });

    if (legacy?._id) {
      invoice = await Invoice.findById(legacy._id);
    }
  }

  if (!invoice) {
    res.status(404);
    throw new Error("Invoice not found");
  }

  const recalculated = calculateInvoiceTotals(
    invoice.lineItems || [],
    numberOrZero(invoice.taxRate),
  );
  const total = recalculated.total;

  invoice.subtotal = recalculated.subtotal;
  invoice.tax = recalculated.tax;
  invoice.total = total;

  const method = typeof paymentMethod === "string" ? paymentMethod.trim() : "";

  if (status === "paid") {
    const previousPaid = numberOrZero(invoice.paidAmount);
    const paymentDelta = Math.max(0, total - previousPaid);

    invoice.status = "paid";
    invoice.paidAmount = total;
    invoice.pendingAmount = 0;
    invoice.paidAt = new Date();

    if (method) {
      invoice.paymentMethod = method;
    }

    if (paymentDelta > 0) {
      invoice.paymentHistory = invoice.paymentHistory || [];
      invoice.paymentHistory.push({
        amount: paymentDelta,
        method: method || invoice.paymentMethod || "Cash",
        paidAt: new Date(),
        note: "Full payment received",
      });
    }
  } else if (status === "partial") {
    const amount = Number(paidAmount ?? 0);

    if (!Number.isFinite(amount) || amount <= 0 || amount >= total) {
      res.status(400);
      throw new Error("Partial payment must be greater than 0 and less than invoice total");
    }

    // paidAmount is the total so far. The history keeps what arrived this time.
    const received = Number((amount - numberOrZero(invoice.paidAmount)).toFixed(2));

    invoice.status = "partial";
    invoice.paidAmount = amount;
    invoice.pendingAmount = Math.max(0, total - amount);
    invoice.paidAt = new Date();

    if (method) {
      invoice.paymentMethod = method;
    }

    if (received > 0) {
      invoice.paymentHistory = invoice.paymentHistory || [];
      invoice.paymentHistory.push({
        amount: received,
        method: method || "Partial",
        paidAt: new Date(),
        // Entries noted "Partial payment received" are older and hold the total so far.
        note: "Part payment received",
      });
    }
  } else if (status === "pending") {
    invoice.status = "pending";
    invoice.paidAmount = 0;
    invoice.pendingAmount = total;
    invoice.paidAt = null;

    if (method) {
      invoice.paymentMethod = method;
    }
  } else {
    res.status(400);
    throw new Error("Invalid payment status");
  }

  await invoice.save();

  await recalculateCustomerMetrics(invoice.customer);

  if (invoice.status === "paid") {
    await createNotification({
      type: "payment_received",
      message: `Payment received ₹${Math.round(total).toLocaleString(
        "en-IN",
      )} from ${invoice.customerName}`,
      relatedId: invoice.invoiceNumber,
      key: `payment-${invoice.invoiceNumber}`,
      shopId: req.shopId,
    });
  }

  const populated = await Invoice.findById(invoice._id).populate(
    "customer",
    "name email phone address gstNumber",
  );

  res.json({
    success: true,
    data: populated,
  });
});
