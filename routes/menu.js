const express = require("express");
const PreferenciasMenu = require("../models/PreferenciasMenu");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();
const MENU_IDS = ["pedidos", "finanzas", "insumos", "proveedores", "compras", "objetivos", "paquetes", "cotizar"];

router.post("/orden", requireAuth, async (req, res, next) => {
  try {
    let orden;
    try {
      orden = JSON.parse(String(req.body.orden || ""));
    } catch {
      return res.status(400).json({ error: "El orden enviado no es válido." });
    }

    if (!Array.isArray(orden) ||
        orden.length !== MENU_IDS.length ||
        new Set(orden).size !== MENU_IDS.length ||
        !orden.every((id) => MENU_IDS.includes(id))) {
      return res.status(400).json({ error: "La lista de opciones no es válida." });
    }

    await PreferenciasMenu.findOneAndUpdate(
      { userId: req.session.user.id },
      { $set: { orden } },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );

    res.json({ ok: true, mensaje: "Orden del menú guardado." });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
