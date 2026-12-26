const express = require("express");
const mongoose = require("mongoose");
const Pedido = require("../models/Pedido");
const Insumo = require("../models/Insumo");
const Objetivo = require("../models/Objetivo");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();
router.use(requireAuth);

function hoyArgentinaUTC() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const d = Object.fromEntries(parts.map(p => [p.type, p.value]));
  const [y,m,day] = [Number(d.year), Number(d.month), Number(d.day)];
  return new Date(Date.UTC(y, m - 1, day));
}

function dentroDelPeriodo(fecha, periodo, hoy) {
  const date = new Date(fecha);
  if (Number.isNaN(date.getTime())) return false;
  const key = date.toISOString().slice(0, 10);
  const todayKey = hoy.toISOString().slice(0, 10);
  if (periodo === "unico") return true;
  if (periodo === "anual") return key.slice(0, 4) === todayKey.slice(0, 4);
  if (periodo === "mensual") return key.slice(0, 7) === todayKey.slice(0, 7);
  const inicio = new Date(hoy);
  inicio.setUTCDate(inicio.getUTCDate() - ((inicio.getUTCDay() + 6) % 7));
  return date >= inicio && date <= new Date(hoy.getTime() + 86400000 - 1);
}

async function metricasActuales() {
  const [pedidos, insumos] = await Promise.all([
    Pedido.find({ estado: { $ne: "Cancelado" } }).lean(),
    Insumo.find().select("_id precio").lean()
  ]);
  const precioPorId = new Map(insumos.map(i => [String(i._id), Number(i.precio || 0)]));
  const hoy = hoyArgentinaUTC();
  const cache = {};
  const calcular = periodo => {
    if (cache[periodo]) return cache[periodo];
    const seleccionados = pedidos.filter(p => dentroDelPeriodo(p.fechaPedido, periodo, hoy));
    let facturacion = 0, costo = 0;
    for (const pedido of seleccionados) {
      facturacion += Number(pedido.precio || 0);
      const usados = new Set();
      for (const vinilo of pedido.vinilos || []) {
        const key = String(vinilo.insumoId || "") + "::" + String(vinilo.colorCategoria || "") + "::" + String(vinilo.colorNombre || "");
        if (!vinilo.insumoId || !vinilo.colorNombre || usados.has(key)) continue;
        usados.add(key);
        costo += precioPorId.get(String(vinilo.insumoId)) || 0;
      }
      for (const componente of pedido.insumos || []) {
        const cantidad = Number(componente.cantidad || 0);
        if (componente.insumoId && Number.isFinite(cantidad) && cantidad > 0) {
          costo += (precioPorId.get(String(componente.insumoId)) || 0) * cantidad;
        }
      }
    }
    cache[periodo] = { facturacion, pedidos: seleccionados.length, ganancia: facturacion - costo };
    return cache[periodo];
  };
  return calcular;
}

router.get("/", async (req, res, next) => {
  try {
    const [objetivos, calcular] = await Promise.all([
      Objetivo.find({ userId: req.session.user.id }).sort({ createdAt: -1 }).lean(),
      metricasActuales()
    ]);
    const objetivosVista = objetivos.map(objetivo => {
      const datos = objetivo.tipo === "ahorro"
        ? { valor: Number(objetivo.avanceManual || 0) }
        : { valor: Number(calcular(objetivo.periodo)[objetivo.tipo] || 0) };
      const avance = Math.max(0, datos.valor);
      return { ...objetivo, actual: avance, porcentaje: Math.min(100, avance / objetivo.meta * 100) };
    });
    res.render("objetivos", { objetivos: objetivosVista });
  } catch (error) { next(error); }
});

router.post("/", async (req, res, next) => {
  try {
    const titulo = String(req.body.titulo || "").trim().replace(/\s+/g, " ");
    const tipo = String(req.body.tipo || "");
    const periodo = String(req.body.periodo || "mensual");
    const meta = Number(req.body.meta);
    if (!titulo || titulo.length > 80 || !["ganancia", "facturacion", "pedidos", "ahorro"].includes(tipo) ||
        !["semanal", "mensual", "anual", "unico"].includes(periodo) || !Number.isFinite(meta) || meta <= 0 || (tipo === "pedidos" && !Number.isInteger(meta))) {
      req.session.toast = { type: "error", message: "Revisá el nombre, tipo, período y valor de la meta." };
      return res.redirect("/objetivos");
    }
    await Objetivo.create({ userId: req.session.user.id, titulo, tipo, periodo: tipo === "ahorro" ? "unico" : periodo, meta });
    req.session.toast = { type: "success", message: "Objetivo creado correctamente." };
    res.redirect("/objetivos");
  } catch (error) { next(error); }
});

router.post("/:id/avance", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Objetivo no encontrado.");
    const avance = Number(req.body.avanceManual);
    if (!Number.isFinite(avance) || avance < 0 || avance > 1000000000) {
      req.session.toast = { type: "error", message: "Ingresá un avance válido." };
      return res.redirect("/objetivos");
    }
    const objetivo = await Objetivo.findOneAndUpdate(
      { _id: req.params.id, userId: req.session.user.id, tipo: "ahorro" },
      { $set: { avanceManual: avance } }, { new: true, runValidators: true }
    );
    if (!objetivo) return res.status(404).send("Objetivo no encontrado.");
    req.session.toast = { type: "success", message: "Avance del ahorro actualizado." };
    res.redirect("/objetivos");
  } catch (error) { next(error); }
});

router.post("/:id/eliminar", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Objetivo no encontrado.");
    const objetivo = await Objetivo.findOneAndDelete({ _id: req.params.id, userId: req.session.user.id });
    if (!objetivo) return res.status(404).send("Objetivo no encontrado.");
    req.session.toast = { type: "success", message: "Objetivo eliminado." };
    res.redirect("/objetivos");
  } catch (error) { next(error); }
});

module.exports = router;
