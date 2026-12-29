const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const fifteenMinutesMs = 15 * 60 * 1000;
const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

// Values anyone can read in this repository, so they must never sign real logins.
const PUBLIC_SECRETS = [
  "dev-access-secret-change-me",
  "dev-refresh-secret-change-me",
  "change-this-access-secret-in-production",
  "change-this-refresh-secret-in-production",
];
const unsafeSecrets = ["JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET"].filter(
  (name) => !process.env[name] || PUBLIC_SECRETS.includes(process.env[name]),
);

if (unsafeSecrets.length > 0) {
  const problem = `${unsafeSecrets.join(" and ")} must be set to a private random value`;
  if (process.env.NODE_ENV === "production") {
    throw new Error(`${problem}. Without it, anyone can forge a login.`);
  }
  console.warn(`${problem} before going live. Using public development secrets for now.`);
}

const env = {
  port: parseInt(process.env.PORT, 10) || 5001,
  nodeEnv: process.env.NODE_ENV || "development",
  mongodbUri: process.env.MONGODB_URI || "mongodb://localhost:27017/shoppilot",
  openaiApiKey: process.env.OPENAI_API_KEY || "",
  corsOrigin: process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(",").map((o) => o.trim())
    : ["http://localhost:5173", "http://localhost:5174", "http://localhost:3000"],
  // Packaged goods sell at MRP, which already includes GST, so nothing is added.
  taxRate: parseFloat(process.env.TAX_RATE) || 0,
  demoPhone: process.env.DEMO_PHONE || "",
  demoUpiId: process.env.DEMO_UPI_ID || "",
  lowStockThreshold: parseInt(process.env.LOW_STOCK_THRESHOLD, 10) || 10,
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || "dev-access-secret-change-me",
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || "dev-refresh-secret-change-me",
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || "15m",
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d",
  jwtRefreshRememberExpiresIn: process.env.JWT_REFRESH_REMEMBER_EXPIRES_IN || "30d",
  refreshCookieName: process.env.REFRESH_COOKIE_NAME || "sp_refresh_token",
  refreshCookieMaxAgeMs: sevenDaysMs,
  refreshRememberCookieMaxAgeMs: thirtyDaysMs,
  googleClientId: process.env.GOOGLE_CLIENT_ID || "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
  smtpHost: process.env.SMTP_HOST || "",
  smtpPort: parseInt(process.env.SMTP_PORT, 10) || 587,
  smtpUser: process.env.SMTP_USER || "",
  smtpPass: process.env.SMTP_PASS || "",
  emailFrom: process.env.EMAIL_FROM || "ShopPilot AI <no-reply@shoppilot.ai>",
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:5173",
};

module.exports = env;
