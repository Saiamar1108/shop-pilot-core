const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const compression = require("compression");
const mongoose = require("mongoose");

const connectDB = require("./config/db");
const env = require("./config/env");
const Setting = require("./models/Setting");
const { notFound, errorHandler } = require("./middlewares/errorHandler");
const { runTenancyMigration } = require("./utils/migrateTenancy");
const { seedDemoAccount } = require("./utils/demoAccountSeeder");

const authRoutes = require("./routes/authRoutes");
const productRoutes = require("./routes/productRoutes");
const customerRoutes = require("./routes/customerRoutes");
const invoiceRoutes = require("./routes/invoiceRoutes");
const analyticsRoutes = require("./routes/analyticsRoutes");
const aiRoutes = require("./routes/aiRoutes");
const settingsRoutes = require("./routes/settingsRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const inventoryIntelligenceRoutes = require("./routes/inventoryIntelligenceRoutes");
const supplierRoutes = require("./routes/supplierRoutes");
const purchaseOrderRoutes = require("./routes/purchaseOrderRoutes");
const demoRoutes = require("./routes/demoRoutes");
const statsRoutes = require("./routes/statsRoutes");

const app = express();

// true once the database is connected and startup tasks have finished
let ready = false;

// trust proxy (needed for Render / HTTPS)
app.set("trust proxy", 1);

// security
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  }),
);

// compression
app.use(compression());

function isAllowedOrigin(origin) {
  if (!origin) return true;
  return env.corsOrigin.includes(origin);
}

// CORS
app.use(
  cors({
    origin(origin, callback) {
      if (isAllowedOrigin(origin)) return callback(null, true);
      return callback(new Error(`CORS blocked origin: ${origin}`));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);

// cookie parser
app.use(cookieParser());

// body parsers
app.use(express.json({ limit: "3mb" }));
app.use(express.urlencoded({ extended: true }));

// logger
if (env.nodeEnv === "development") {
  app.use(morgan("dev"));
}

// health check
app.get("/health", (req, res) => {
  res.json({
    success: true,
    message: "ShopPilot AI API is running",
    database: ready && mongoose.connection.readyState === 1 ? "connected" : "unavailable",
  });
});

// answer straight away while the database is unavailable
app.use((req, res, next) => {
  if (ready && mongoose.connection.readyState === 1) return next();
  res.set("Retry-After", "10");
  return res.status(503).json({
    success: false,
    message: "ShopPilot is starting up or its database is unavailable. Please try again shortly.",
  });
});

// routes
app.use("/auth", authRoutes);
app.use("/products", productRoutes);
app.use("/customers", customerRoutes);
app.use("/invoices", invoiceRoutes);
app.use("/analytics", analyticsRoutes);
app.use("/ai", aiRoutes);
app.use("/settings", settingsRoutes);
app.use("/notifications", notificationRoutes);
app.use("/inventory-intelligence", inventoryIntelligenceRoutes);
app.use("/suppliers", supplierRoutes);
app.use("/purchase-orders", purchaseOrderRoutes);
app.use("/demo", demoRoutes);
app.use("/stats", statsRoutes);

// error handlers
app.use(notFound);
app.use(errorHandler);

// Connect and prepare the database, retrying until it succeeds. The server is
// already listening by now, so an outage gives clear 503s, not hung requests.
async function initDatabase() {
  for (let attempt = 1; !ready; attempt += 1) {
    try {
      await connectDB();
      await Setting.syncIndexes();
      await runTenancyMigration();
      await seedDemoAccount();
      ready = true;
      console.log("Database ready");
    } catch (err) {
      const delayMs = Math.min(attempt * 5000, 30000);
      console.error(
        `Database startup failed (attempt ${attempt}): ${err.message}. Retrying in ${delayMs / 1000}s`,
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

// start server
if (!env.smtpHost || !env.smtpUser || !env.smtpPass) {
  console.warn(
    "SMTP is not configured, so password reset emails will fail. Set SMTP_HOST, SMTP_USER and SMTP_PASS.",
  );
}

app.listen(env.port, () => {
  console.log(`ShopPilot AI API listening on port ${env.port} [${env.nodeEnv}]`);
  initDatabase();
});
