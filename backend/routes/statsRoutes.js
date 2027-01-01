const express = require("express");
const asyncHandler = require("../middlewares/asyncHandler");
const RefreshToken = require("../models/RefreshToken");
const User = require("../models/User");
const { DEMO_EMAIL } = require("../utils/demoAccountSeeder");

const router = express.Router();

const CACHE_MS = Number(process.env.STATS_CACHE_MS ?? 15000);
// A signed-in page renews its session every 15 minutes, so this covers each one.
const ACTIVE_MS = 20 * 60 * 1000;

let counted = null;

async function count() {
  const [shops, activeNow] = await Promise.all([
    User.distinct("shopId", { email: { $ne: DEMO_EMAIL } }),
    RefreshToken.countDocuments({
      revokedAt: null,
      createdAt: { $gte: new Date(Date.now() - ACTIVE_MS) },
    }),
  ]);
  return { shops: shops.length, activeNow };
}

// Open to everyone, for the landing page: two totals, and nothing about any shop.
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
