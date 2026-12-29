const rateLimit = require("express-rate-limit");
const { ipKeyGenerator } = require("express-rate-limit");

// Only refused sign-ins count, because a whole shop or event can share one wifi.
const failedLogins = (options) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many wrong sign-ins. Try again in 15 minutes.",
    },
    ...options,
  });

const loginRateLimiter = [
  // Trying one password on many accounts
  failedLogins({ max: 30 }),
  // Trying many passwords on one account
  failedLogins({
    max: 5,
    keyGenerator: (req) =>
      `${ipKeyGenerator(req.ip)} ${String(req.body?.email || "").trim().toLowerCase()}`,
  }),
];

const registerRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many new accounts from this network. Try again in 15 minutes.",
  },
});

const authActionRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests. Please wait and try again.",
  },
});

const passwordUpdateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many password update attempts. Please try again in 15 minutes.",
  },
});

module.exports = {
  loginRateLimiter,
  registerRateLimiter,
  authActionRateLimiter,
  passwordUpdateLimiter,
};
