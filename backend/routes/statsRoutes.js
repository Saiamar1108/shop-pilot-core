const express = require("express");
const asyncHandler = require("../middlewares/asyncHandler");
const User = require("../models/User");
const { DEMO_EMAIL } = require("../utils/demoAccountSeeder");

const router = express.Router();

const CACHE_MS = Number(process.env.STATS_CACHE_MS ?? 15000);

let counted = null;

async function count() {
  const shops = await User.distinct("shopId", { email: { $ne: DEMO_EMAIL } });
  return { shops: shops.length };
}

// Open to everyone, for the landing page: one total, and nothing about any shop.
// Everyone who asks within a few seconds shares one answer.
router.get(
  "/",
  asyncHandler(async (req, res) => {
    if (!counted || Date.now() - counted.at >= CACHE_MS) {
      const entry = { at: Date.now(), totals: count() };
      entry.totals.catch(() => {
        if (counted === entry) counted = null;
      });
      counted = entry;
    }
    res.json({ success: true, data: await counted.totals });
  }),
);

module.exports = router;
