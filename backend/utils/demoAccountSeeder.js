const User = require("../models/User");
const Shop = require("../models/Shop");
const Supplier = require("../models/Supplier");
const Product = require("../models/Product");
const Customer = require("../models/Customer");
const Invoice = require("../models/Invoice");
const PurchaseOrder = require("../models/PurchaseOrder");
const Setting = require("../models/Setting");
const Notification = require("../models/Notification");
const env = require("../config/env");

const DEMO_EMAIL = "demo@shoppilot.ai";
const DEMO_PASSWORD = "Demo@123";
const DEMO_SLUG = "freshmart-grocery";
const DAY_MS = 24 * 60 * 60 * 1000;

// Judges tap Call, WhatsApp and Pay for real. No Indian mobile number starts with
// 0 and no UPI handle is called "example", so by default nobody can be reached.
const CONTACT = env.demoPhone || "+91 00000 00000";
const UPI_ID = env.demoUpiId || "freshmart@example";

const SHOP_DETAILS = {
  shopName: "FreshMart Grocery",
  name: "FreshMart Grocery",
  businessType: "Grocery & Supermarket",
  phone: CONTACT,
  email: "freshmart@example.com",
  address: "Benz Circle, Vijayawada, Andhra Pradesh",
  gstNumber: "37AAAAA1111A1Z1",
  upiId: UPI_ID,
  currency: "INR",
  timezone: "Asia/Kolkata",
  invoicePrefix: "FM",
  logoDataUrl: "",
};

const SUPPLIERS = [
  { name: "Lakshmi Rice Traders", person: "Ramanuja Rao", phone: CONTACT, email: "orders1@example.com", address: "Grains Market Road, Nellore" },
  { name: "Fresh Farms Orchard", person: "Kiran Kumar", phone: CONTACT, email: "orders2@example.com", address: "Apple Valley Road, Madanapalle" },
  { name: "Royal Vegetables & Greens", person: "Siva Prasad", phone: CONTACT, email: "orders3@example.com", address: "Sabzi Mandi Yard 4, Vijayawada" },
  { name: "Dairy Fresh Co.", person: "Anil Milkwala", phone: CONTACT, email: "orders4@example.com", address: "Industrial Estate, Chittoor" },
  { name: "Metro Foods Packaging", person: "Rajesh Jain", phone: CONTACT, email: "orders5@example.com", address: "Auto Nagar Lane 3, Guntur" },
  { name: "Sunlight Soap Distributors", person: "Prakash Gupta", phone: CONTACT, email: "orders6@example.com", address: "Main Bazaar Road, Tenali" },
  { name: "Greenfield Tea Estates", person: "Meenakshi Iyer", phone: CONTACT, email: "orders7@example.com", address: "Assam Row Gardens, Visakhapatnam" },
  { name: "Masala Spices Ltd", person: "Venkat Reddy", phone: CONTACT, email: "orders8@example.com", address: "Chilli Yard Gate, Warangal" },
  { name: "Organic Harvest", person: "Siddharth Sen", phone: CONTACT, email: "orders9@example.com", address: "Eco Park Road, Hyderabad" },
  { name: "Quality Flour Mills", person: "Guru Singh", phone: CONTACT, email: "orders10@example.com", address: "Kurnool Mill Hub, Kurnool" },
  { name: "Everest Beverage Corp", person: "Sandeep Nair", phone: CONTACT, email: "orders11@example.com", address: "SIPCOT Industrial Complex, Tirupati" },
  { name: "Ocean Harvest Seafoods", person: "Devi Prasad", phone: CONTACT, email: "orders12@example.com", address: "Fishing Harbour Block B, Kakinada" }
];

const PRODUCTS = [
  // Groceries
  { sku: "GRO-RICE-10", name: "Sona Masoori Rice Bag 10kg", price: 820, costPrice: 615, category: "Groceries", supplier: "Lakshmi Rice Traders", minStock: 25 },
  { sku: "GRO-RICE-ORGANIC", name: "Organic Basmati Rice 5kg", price: 650, costPrice: 490, category: "Groceries", supplier: "Lakshmi Rice Traders", minStock: 15 },
  { sku: "GRO-DAL-TOOR", name: "Premium Toor Dal 1kg", price: 170, costPrice: 125, category: "Groceries", supplier: "Lakshmi Rice Traders", minStock: 30 },
  { sku: "GRO-DAL-MOONG", name: "Organic Moong Dal 1kg", price: 155, costPrice: 115, category: "Groceries", supplier: "Lakshmi Rice Traders", minStock: 20 },
  { sku: "GRO-ATTA-5", name: "Aashirvaad Shudh Atta 5kg", price: 320, costPrice: 245, category: "Groceries", supplier: "Quality Flour Mills", minStock: 25 },
  { sku: "GRO-MAIDA-1", name: "Quality Maida Flour 1kg", price: 65, costPrice: 48, category: "Groceries", supplier: "Quality Flour Mills", minStock: 15 },
  { sku: "GRO-OIL-SUN", name: "Fortune Sunflower Oil 1L", price: 165, costPrice: 128, category: "Groceries", supplier: "Metro Foods Packaging", minStock: 40 },
  { sku: "GRO-SALT-1", name: "Tata Iodized Salt 1kg", price: 28, costPrice: 20, category: "Groceries", supplier: "Metro Foods Packaging", minStock: 50 },
  { sku: "GRO-SUGAR-1", name: "Fine Sugar Crystals 1kg", price: 52, costPrice: 38, category: "Groceries", supplier: "Metro Foods Packaging", minStock: 40 },
  { sku: "GRO-SUJI-1", name: "Suji Semolina 1kg", price: 60, costPrice: 45, category: "Groceries", supplier: "Quality Flour Mills", minStock: 20 },
  // Dairy & Eggs
  { sku: "DAI-MILK-1", name: "Amul Gold Milk Pasteurized 1L", price: 74, costPrice: 58, category: "Dairy & Eggs", supplier: "Dairy Fresh Co.", minStock: 60 },
  { sku: "DAI-BUTTER-500", name: "Amul Butter Salted 500g", price: 275, costPrice: 215, category: "Dairy & Eggs", supplier: "Dairy Fresh Co.", minStock: 15 },
  { sku: "DAI-CHEESE-200", name: "Britannia Cheese Slices 200g", price: 150, costPrice: 118, category: "Dairy & Eggs", supplier: "Dairy Fresh Co.", minStock: 15 },
  { sku: "DAI-EGGS-30", name: "Farm Fresh Large Eggs 30pcs", price: 190, costPrice: 145, category: "Dairy & Eggs", supplier: "Dairy Fresh Co.", minStock: 20 },
  { sku: "DAI-PANEER-200", name: "Amul Fresh Paneer 200g", price: 92, costPrice: 70, category: "Dairy & Eggs", supplier: "Dairy Fresh Co.", minStock: 25 },
  { sku: "DAI-CURD-500", name: "Thick Curd Pouch 500g", price: 38, costPrice: 28, category: "Dairy & Eggs", supplier: "Dairy Fresh Co.", minStock: 40 },
  // Snacks & Confectionery
  { sku: "SNA-PARLEG-800", name: "Parle-G Glucose Biscuit 800g", price: 95, costPrice: 74, category: "Snacks", supplier: "Metro Foods Packaging", minStock: 30 },
  { sku: "SNA-MAGGI-560", name: "Maggi 2-Min Noodles 560g", price: 120, costPrice: 90, category: "Snacks", supplier: "Metro Foods Packaging", minStock: 45 },
  { sku: "SNA-LAYS-CLASSIC", name: "Lays Potato Chips Salted 50g", price: 30, costPrice: 22, category: "Snacks", supplier: "Everest Beverage Corp", minStock: 50 },
  { sku: "SNA-KURKURE-MUNCH", name: "Kurkure Masala Munch 90g", price: 30, costPrice: 22, category: "Snacks", supplier: "Everest Beverage Corp", minStock: 50 },
  { sku: "SNA-MILK-150", name: "Cadbury Dairy Milk Silk 150g", price: 125, costPrice: 95, category: "Snacks", supplier: "Dairy Fresh Co.", minStock: 20 },
  { sku: "SNA-BRITANNIA-CAKE", name: "Britannia Fruit Cake 120g", price: 40, costPrice: 30, category: "Snacks", supplier: "Metro Foods Packaging", minStock: 25 },
  { sku: "SNA-MIX-MIX", name: "Haldirams Bhujia Sev 350g", price: 110, costPrice: 84, category: "Snacks", supplier: "Metro Foods Packaging", minStock: 20 },
  // Home Care
  { sku: "HOM-DET-SURF", name: "Surf Excel Easy Wash 1kg", price: 240, costPrice: 185, category: "Home Care", supplier: "Sunlight Soap Distributors", minStock: 15 },
  { sku: "HOM-VIM-GEL", name: "Vim Liquid Lemon Gel 500ml", price: 115, costPrice: 88, category: "Home Care", supplier: "Sunlight Soap Distributors", minStock: 20 },
  { sku: "HOM-HARPIC-500", name: "Harpic Toilet Cleaner 500ml", price: 105, costPrice: 80, category: "Home Care", supplier: "Sunlight Soap Distributors", minStock: 15 },
  { sku: "HOM-PHENYL-1", name: "Lizol Floor Cleaner Citrus 1L", price: 215, costPrice: 165, category: "Home Care", supplier: "Sunlight Soap Distributors", minStock: 15 },
  { sku: "HOM-ODONIL-50", name: "Odonil Air Freshener 50g", price: 65, costPrice: 48, category: "Home Care", supplier: "Sunlight Soap Distributors", minStock: 30 },
  // Personal Care
  { sku: "PER-DETTOL-HW", name: "Dettol Liquid Handwash 250ml", price: 99, costPrice: 75, category: "Personal Care", supplier: "Sunlight Soap Distributors", minStock: 25 },
  { sku: "PER-COLGATE-150", name: "Colgate MaxFresh Gel 150g", price: 112, costPrice: 84, category: "Personal Care", supplier: "Sunlight Soap Distributors", minStock: 30 },
  { sku: "PER-LIFEBUOY-125", name: "Lifebuoy Total Soap 125g", price: 42, costPrice: 31, category: "Personal Care", supplier: "Sunlight Soap Distributors", minStock: 40 },
  { sku: "PER-PEARS-125", name: "Pears Pure & Gentle Soap 125g", price: 88, costPrice: 66, category: "Personal Care", supplier: "Sunlight Soap Distributors", minStock: 25 },
  { sku: "PER-PEPSODENT-150", name: "Pepsodent Germi Check 150g", price: 95, costPrice: 70, category: "Personal Care", supplier: "Sunlight Soap Distributors", minStock: 25 },
  { sku: "PER-CLINIC-PLUS", name: "Clinic Plus Shampoo 340ml", price: 185, costPrice: 142, category: "Personal Care", supplier: "Sunlight Soap Distributors", minStock: 20 },
  // Beverages
  { sku: "BEV-TEA-RED", name: "Brooke Bond Red Label Tea 1kg", price: 410, costPrice: 315, category: "Beverages", supplier: "Greenfield Tea Estates", minStock: 15 },
  { sku: "BEV-COFFEE-NES", name: "Nescafe Classic Coffee Jar 100g", price: 325, costPrice: 248, category: "Beverages", supplier: "Greenfield Tea Estates", minStock: 15 },
  { sku: "BEV-COKE-2", name: "Coca Cola Soft Drink 2L", price: 95, costPrice: 70, category: "Beverages", supplier: "Everest Beverage Corp", minStock: 30 },
  { sku: "BEV-JUICE-ORANGE", name: "Tropicana 100% Orange Juice 1L", price: 120, costPrice: 90, category: "Beverages", supplier: "Everest Beverage Corp", minStock: 20 },
  { sku: "BEV-SODA-7UP", name: "7Up Fizzy Can 330ml", price: 40, costPrice: 28, category: "Beverages", supplier: "Everest Beverage Corp", minStock: 40 },
  { sku: "BEV-WATER-20", name: "Kinley Mineral Water Jar 20L", price: 90, costPrice: 50, category: "Beverages", supplier: "Everest Beverage Corp", minStock: 30 },
  // Spices & Condiments
  { sku: "SPI-GARAM-100", name: "MTR Garam Masala Powder 100g", price: 110, costPrice: 82, category: "Spices", supplier: "Masala Spices Ltd", minStock: 20 },
  { sku: "SPI-TURMERIC-500", name: "Organic Turmeric Powder 500g", price: 135, costPrice: 100, category: "Spices", supplier: "Masala Spices Ltd", minStock: 25 },
  { sku: "SPI-CHILLI-500", name: "Everest Guntur Chilli 500g", price: 210, costPrice: 155, category: "Spices", supplier: "Masala Spices Ltd", minStock: 25 },
  { sku: "SPI-CORIANDER-500", name: "Coriander Dhania Powder 500g", price: 120, costPrice: 88, category: "Spices", supplier: "Masala Spices Ltd", minStock: 20 },
  // Organic & Healthy
  { sku: "ORG-QUINOA-500", name: "Organic Quinoa Grain 500g", price: 290, costPrice: 215, category: "Organic Harvest", supplier: "Organic Harvest", minStock: 10 },
  { sku: "ORG-CHIA-250", name: "Organic Chia Seeds 250g", price: 180, costPrice: 130, category: "Organic Harvest", supplier: "Organic Harvest", minStock: 10 },
  { sku: "ORG-OATS-1", name: "Quaker Rolled Oats Tub 1kg", price: 220, costPrice: 165, category: "Organic Harvest", supplier: "Organic Harvest", minStock: 20 },
  // Fresh Greens & Veggies
  { sku: "VEG-TOMATO-1", name: "Fresh Red Tomato 1kg", price: 45, costPrice: 28, category: "Groceries", supplier: "Royal Vegetables & Greens", minStock: 30, expiryOffset: -3 },
  { sku: "VEG-POTATO-1", name: "Premium Fresh Potato 1kg", price: 35, costPrice: 20, category: "Groceries", supplier: "Royal Vegetables & Greens", minStock: 35, expiryOffset: 25 },
  { sku: "VEG-ONION-1", name: "Fresh Red Onion 1kg", price: 60, costPrice: 38, category: "Groceries", supplier: "Royal Vegetables & Greens", minStock: 40, expiryOffset: 45 },
  { sku: "VEG-APPLE-1", name: "Fresh Shimla Apple 1kg", price: 220, costPrice: 150, category: "Groceries", supplier: "Fresh Farms Orchard", minStock: 15, expiryOffset: 15 },
  { sku: "VEG-MANGO-1", name: "Sweet Alphonso Mangoes 1kg", price: 350, costPrice: 235, category: "Groceries", supplier: "Fresh Farms Orchard", minStock: 15, expiryOffset: -1 },
  { sku: "VEG-SPINACH-250", name: "Fresh Green Palak Bunch 250g", price: 20, costPrice: 10, category: "Groceries", supplier: "Royal Vegetables & Greens", minStock: 15, expiryOffset: 2 },
  { sku: "VEG-CARROT-500", name: "Ooty Orange Carrot 500g", price: 40, costPrice: 24, category: "Groceries", supplier: "Royal Vegetables & Greens", minStock: 20, expiryOffset: 12 },
  { sku: "SEA-FISH-CAN", name: "Canned Tuna in Olive Oil 180g", price: 195, costPrice: 145, category: "Groceries", supplier: "Ocean Harvest Seafoods", minStock: 15 }
];

// Made-up people. Only one Rahul, so the demo order needs no extra question.
const CUSTOMERS = [
  "Rahul Kumar", "Sneha Patel", "Arjun Reddy", "Priya Sharma", "Lakshmi Iyer", "Imran Sheikh",
  "Kavya Nair", "Suresh Babu", "Divya Teja", "Manoj Verma", "Fatima Begum", "Ganesh Hegde",
  "Pooja Desai", "Ramesh Gupta", "Swathi Menon", "Vinod Yadav", "Joseph Mathew", "Bhavana Prasad",
  "Harish Chowdary", "Nandini Rao", "Deepak Joshi", "Meena Kumari", "Farhan Ali", "Padma Devi",
  "Karthik Raju", "Anitha Reddy", "Sunil Mehta", "Revathi Pillai", "Naveen Shetty", "Usha Rani",
];
const WALK_IN = "Walk-in customer";

// The rest of the shop starts between 24 and 90 packs. These are the ones people see.
const SHELF_STOCK = {
  "GRO-ATTA-5": 14,
  "GRO-SALT-1": 31,
  "SNA-MAGGI-560": 11,
  "GRO-RICE-10": 4,
  "DAI-MILK-1": 6,
  "BEV-TEA-RED": 3,
  "DAI-EGGS-30": 0,
};

const RAHULS_USUAL = [["GRO-ATTA-5", 2], ["GRO-SALT-1", 1], ["SNA-MAGGI-560", 5]];
const UNPAID = [
  { name: "Sneha Patel", daysAgo: 9, items: [["GRO-RICE-10", 3], ["GRO-OIL-SUN", 4], ["BEV-TEA-RED", 1]] },
  { name: "Arjun Reddy", daysAgo: 6, items: [["GRO-RICE-ORGANIC", 2], ["HOM-DET-SURF", 2], ["PER-DETTOL-HW", 1]] },
  { name: "Lakshmi Iyer", daysAgo: 4, items: [["GRO-DAL-TOOR", 3], ["GRO-SUGAR-1", 4]] },
  { name: "Imran Sheikh", daysAgo: 2, items: [["BEV-COFFEE-NES", 1], ["SNA-MILK-150", 2]] },
];

// The same shop every time: a demo that changes between rehearsals is not a rehearsal.
function createRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const money = (value) => Number(value.toFixed(2));

function buildDemoShop(shopId, now = new Date()) {
  const random = createRandom(20260);
  const between = (min, max) => min + Math.floor(random() * (max - min + 1));
  const pick = (list) => list[between(0, list.length - 1)];
  const year = now.getFullYear();

  const suppliers = SUPPLIERS.map(
    (supplier) =>
      new Supplier({
        shopId,
        supplierName: supplier.name,
        contactPerson: supplier.person,
        mobileNumber: supplier.phone,
        whatsAppNumber: supplier.phone,
        email: supplier.email,
        address: supplier.address,
        city: "Vijayawada",
        state: "Andhra Pradesh",
        pincode: "520008",
        isActive: true,
      }),
  );
  const supplierIds = new Map(suppliers.map((supplier) => [supplier.supplierName, supplier._id]));

  const products = PRODUCTS.map(
    (spec) =>
      new Product({
        shopId,
        sku: spec.sku,
        name: spec.name,
        category: spec.category,
        price: spec.price,
        costPrice: spec.costPrice,
        stock: SHELF_STOCK[spec.sku] ?? between(24, 90),
        minStock: 10,
        targetStock: 60,
        defaultSupplier: supplierIds.get(spec.supplier) || null,
        expiryDate:
          spec.expiryOffset === undefined ? null : new Date(now.getTime() + spec.expiryOffset * DAY_MS),
      }),
  );
  const bySku = new Map(products.map((product) => [product.sku, product]));

  const customers = [...CUSTOMERS, WALK_IN].map(
    (name) =>
      new Customer({
        shopId,
        name,
        email: `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@example.com`,
        phone: name === WALK_IN ? "" : CONTACT,
        address: name === WALK_IN ? "" : "Benz Circle, Vijayawada",
      }),
  );
  const byName = new Map(customers.map((customer) => [customer.name, customer]));

  const sales = [];
  const addSale = (name, date, items, paid = true) => sales.push({ name, date, items, paid });
  const randomItems = () => {
    const skus = new Set();
    const count = between(1, 4);
    while (skus.size < count) skus.add(pick(products).sku);
    return [...skus].map((sku) => [sku, between(1, 3)]);
  };
  const atShopHours = (daysAgo) => {
    const date = new Date(now.getTime() - daysAgo * DAY_MS);
    date.setHours(between(9, 20), between(0, 59), 0, 0);
    return date;
  };

  for (let daysAgo = 120; daysAgo >= 1; daysAgo -= 1) {
    for (let sale = between(1, 3); sale > 0; sale -= 1) {
      addSale(pick([...CUSTOMERS.slice(1), WALK_IN]), atShopHours(daysAgo), randomItems());
    }
  }
  for (const daysAgo of [38, 27, 16, 7]) addSale("Rahul Kumar", atShopHours(daysAgo), RAHULS_USUAL);
  for (const bill of UNPAID) addSale(bill.name, atShopHours(bill.daysAgo), bill.items, false);

  // Today so far. Never in the future, and never before midnight.
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  for (let sale = 9; sale >= 1; sale -= 1) {
    const time = Math.max(midnight, now.getTime() - sale * 23 * 60 * 1000);
    addSale(sale % 2 ? WALK_IN : pick(CUSTOMERS.slice(1)), new Date(time), randomItems());
  }

  sales.sort((a, b) => a.date - b.date);

  const invoices = sales.map(({ name, date, items, paid }, index) => {
    const invoiceNumber = `FM-${year}-${String(index + 1).padStart(4, "0")}`;
    const lineItems = items.map(([sku, quantity]) => {
      const product = bySku.get(sku);
      product.sold += quantity;
      product.stockMovements.push({
        type: "sold",
        quantity: -quantity,
        note: `Sold on invoice ${invoiceNumber}`,
        createdAt: date,
      });
      return {
        product: product._id,
        productName: product.name,
        sku,
        quantity,
        unitPrice: product.price,
        costPrice: product.costPrice,
        sellingPrice: product.price,
        lineTotal: money(quantity * product.price),
      };
    });
    const total = money(lineItems.reduce((sum, item) => sum + item.lineTotal, 0));
    const paymentMethod = paid ? pick(["UPI", "UPI", "Cash"]) : "";
    const customer = byName.get(name);

    return new Invoice({
      shopId,
      invoiceNumber,
      customer: customer._id,
      customerName: name,
      lineItems,
      subtotal: total,
      taxRate: 0,
      tax: 0,
      total,
      status: paid ? "paid" : "pending",
      paidAmount: paid ? total : 0,
      pendingAmount: paid ? 0 : total,
      paidAt: paid ? date : undefined,
      paymentMethod,
      paymentHistory: paid
        ? [{ amount: total, method: paymentMethod, paidAt: date, note: "Paid in full" }]
        : [],
      dueDate: new Date(date.getTime() + 7 * DAY_MS),
      createdAt: date,
      updatedAt: date,
    });
  });

  for (const customer of customers) {
    const own = invoices.filter((invoice) => invoice.customer.equals(customer._id));
    const last = own.at(-1);
    customer.orderHistory = own.map((invoice) => invoice._id);
    if (last) {
      customer.lastPurchaseDate = last.createdAt;
      customer.lastOrder = last.createdAt;
    }
  }

  const purchaseOrders = suppliers
    .map((supplier, index) => {
      const items = products
        .filter((product) => product.defaultSupplier?.equals(supplier._id))
        .slice(0, 3)
        .map((product) => ({
          product: product._id,
          productName: product.name,
          sku: product.sku,
          quantity: between(20, 60),
          purchasePrice: product.costPrice,
          receivedQuantity: 0,
        }));
      if (items.length === 0) return null;

      const daysAgo = index * 6 + 2;
      const status = index === 0 ? "Draft" : index < 3 ? "Sent" : "Received";
      if (status === "Received") items.forEach((item) => (item.receivedQuantity = item.quantity));
      const date = new Date(now.getTime() - daysAgo * DAY_MS);

      return new PurchaseOrder({
        shopId,
        purchaseOrderNumber: `PO-${year}-${String(suppliers.length - index).padStart(4, "0")}`,
        supplier: supplier._id,
        supplierName: supplier.supplierName,
        items,
        status,
        totalAmount: money(items.reduce((sum, item) => sum + item.quantity * item.purchasePrice, 0)),
        expectedDeliveryDate: new Date(date.getTime() + 7 * DAY_MS),
        receivedDate: status === "Received" ? new Date(date.getTime() + 5 * DAY_MS) : undefined,
        createdAt: date,
        updatedAt: date,
      });
    })
    .filter(Boolean);

  return { suppliers, products, customers, invoices, purchaseOrders };
}

async function fillDemoShop(shop) {
  // Built before anything is deleted, so a mistake here cannot leave an empty shop.
  const data = buildDemoShop(shop._id);

  await Shop.updateOne({ _id: shop._id }, { $set: SHOP_DETAILS });
  for (const model of [Invoice, PurchaseOrder, Notification, Product, Customer, Supplier, Setting]) {
    await model.deleteMany({ shopId: shop._id });
  }

  await Setting.create({ key: "default", shopId: shop._id });
  await Supplier.insertMany(data.suppliers);
  await Product.insertMany(data.products);
  await Customer.insertMany(data.customers);
  await Invoice.insertMany(data.invoices);
  await PurchaseOrder.insertMany(data.purchaseOrders);
}

let resetInProgress = null;

// Puts the demo shop back to its starting state, including today's sales.
function resetDemoShop() {
  resetInProgress ??= (async () => {
    const shop = await Shop.findOne({ slug: DEMO_SLUG });
    if (!shop) throw new Error("The demo shop does not exist");
    await fillDemoShop(shop);
  })().finally(() => {
    resetInProgress = null;
  });
  return resetInProgress;
}

async function isDemoShop(shopId) {
  return Boolean(await Shop.exists({ _id: shopId, slug: DEMO_SLUG }));
}

async function seedDemoAccount() {
  try {
    // Visitors share this account, so nothing one of them did may keep the rest out.
    const existing = await User.updateOne(
      { email: DEMO_EMAIL },
      { dashboardLockEnabled: false, pinHash: null, failedLoginAttempts: 0, lockUntil: null },
    );
    if (existing.matchedCount > 0) return;

    const shop = await Shop.create({ ...SHOP_DETAILS, slug: DEMO_SLUG });
    const user = await User.create({
      name: "Demo Store Owner",
      email: DEMO_EMAIL,
      passwordHash: await User.hashPassword(DEMO_PASSWORD),
      role: "owner",
      shopId: shop._id,
      isVerified: true,
    });
    shop.ownerId = user._id;
    await shop.save();
    await fillDemoShop(shop);
    console.log("[Seeder] Demo account ready");
  } catch (error) {
    console.error("[Seeder] Failed to seed demo account:", error);
  }
}

module.exports = { DEMO_EMAIL, isDemoShop, resetDemoShop, seedDemoAccount };
