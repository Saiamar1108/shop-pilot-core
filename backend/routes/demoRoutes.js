const express = require("express");
const { protect } = require("../middlewares/protectApi");
const asyncHandler = require("../middlewares/asyncHandler");
const { isDemoShop, resetDemoShop } = require("../utils/demoAccountSeeder");

const router = express.Router();

router.use(protect);

router.post(
  "/reset",
  asyncHandler(async (req, res) => {
    if (!(await isDemoShop(req.shopId))) {
      res.status(403);
      throw new Error("Only the demo shop can be reset");
    }
    await resetDemoShop();
    res.json({ success: true, data: { reset: true } });
  }),
);

module.exports = router;
