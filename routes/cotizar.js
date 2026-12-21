const express = require("express");
const Insumo = require("../models/Insumo");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const insumos = await Insumo.find().sort({ precio: 1, nombre: 1, _id: 1 }).lean();
    res.render("cotizar", { insumos, error: null });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
