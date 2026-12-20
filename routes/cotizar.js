const express = require("express");
const mongoose = require("mongoose");
const Insumo = require("../models/Insumo");
const Cotizacion = require("../models/Cotizacion");
const Counter = require("../models/Counter");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();
router.use(requireAuth);

function numero(v) {
  if (v === undefined || v === null || v === "") return 0;
  return Number(v);
}
async function render(req, res, error = null, status = 200) {
  const [insumos, cotizaciones] = await Promise.all([
    Insumo.find().sort({ precio: 1, nombre: 1, _id: 1 }).lean(),
    Cotizacion.find().sort({ createdAt: -1 }).limit(30).lean()
  ]);
  res.status(status).render("cotizar", { insumos, cotizaciones, error });
}
router.get("/", async (req, res, next) => { try { await render(req, res); } catch (e) { next(e); } });
router.post("/guardar-calculo", async (req, res, next) => {
  try {
    let filas;
    try { filas = JSON.parse(String(req.body.items || "[]")); }
    catch { return res.status(400).send("Los datos del cálculo no son válidos."); }
    const manoObraPct = numero(req.body.manoObraPct);
    if (!Array.isArray(filas) || !filas.length || filas.length > 50 || !Number.isFinite(manoObraPct) || manoObraPct < 0 || manoObraPct > 500) {
      req.session.toast = { type: "error", message: "Completá al menos un material con medidas válidas." };
      return res.redirect("/cotizar");
    }
    const ids = [...new Set(filas.map(fila => String(fila.materialId || "")))];
    if (ids.some(id => !mongoose.isValidObjectId(id))) {
      req.session.toast = { type: "error", message: "Uno de los materiales seleccionados no es válido." };
      return res.redirect("/cotizar");
    }
    const insumos = await Insumo.find({ _id: { $in: ids } }).lean();
    const porId = new Map(insumos.map(insumo => [String(insumo._id), insumo]));
    const items = [];
    for (const fila of filas) {
      const insumo = porId.get(String(fila.materialId));
      const ancho = numero(fila.width);
      const alto = numero(fila.height);
      if (!insumo || !Number.isFinite(ancho) || !Number.isFinite(alto) || ancho <= 0 || alto <= 0 || !Number.isFinite(insumo.anchoCm) || insumo.anchoCm <= 0 || !Number.isFinite(insumo.cantidad) || insumo.cantidad <= 0 || !Number.isFinite(insumo.precioTotal) || insumo.precioTotal < 0) {
        req.session.toast = { type: "error", message: "Revisá los materiales y sus medidas. No se guardó el cálculo." };
        return res.redirect("/cotizar");
      }
      const cantidad = ancho * alto;
      const precioUnitario = insumo.precioTotal / (insumo.anchoCm * 100 * insumo.cantidad);
      items.push({ insumoId: insumo._id, nombre: insumo.nombre + (fila.type === "transfer" ? " (transfer)" : ""), cantidad, unidad: "cm²", precioUnitario, subtotal: cantidad * precioUnitario });
    }
    const materialesTotal = items.reduce((total, item) => total + item.subtotal, 0);
    const manoObra = materialesTotal * manoObraPct / 100;
    const costoTotal = materialesTotal + manoObra;
    const counter = await Counter.findOneAndUpdate({ _id: "cotizaciones" }, { $inc: { seq: 1 } }, { returnDocument: "after", upsert: true, setDefaultsOnInsert: false });
    await Cotizacion.create({ numero: counter.seq, cliente: "Cotizador de corte", descripcion: "Cálculo guardado desde la calculadora de corte.", items, materialesTotal, manoObraPct, manoObra, envio: 0, otros: 0, costoTotal, gananciaPct: 0, ganancia: 0, precioFinal: costoTotal });
    req.session.toast = { type: "success", message: "Cálculo guardado como cotización #" + String(counter.seq).padStart(5, "0") + ". Ya podés vincularlo a un pedido desde Finanzas." };
    res.redirect("/cotizar");
  } catch (error) { next(error); }
});

router.post("/:id/eliminar", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      req.session.toast = { type: "error", message: "La cotización seleccionada no es válida." };
      return res.redirect("/cotizar");
    }
    const cotizacion = await Cotizacion.findByIdAndDelete(req.params.id);
    if (!cotizacion) {
      req.session.toast = { type: "error", message: "La cotización ya no existe o fue eliminada." };
      return res.redirect("/cotizar");
    }
    req.session.toast = { type: "success", message: "Cotización #" + String(cotizacion.numero).padStart(5, "0") + " eliminada correctamente." };
    return res.redirect("/cotizar");
  } catch (e) { next(e); }
});

router.post("/", async (req, res, next) => {
  try {
    const cliente = String(req.body.cliente || "").trim();
    const descripcion = String(req.body.descripcion || "").trim();
    const ids = Array.isArray(req.body.insumoId) ? req.body.insumoId : [req.body.insumoId].filter(Boolean);
    const cantidades = Array.isArray(req.body.cantidad) ? req.body.cantidad : [req.body.cantidad].filter(Boolean);
    const manoObraPct = numero(req.body.manoObraPct);
    const envio = numero(req.body.envio);
    const otros = numero(req.body.otros);
    const gananciaPct = numero(req.body.gananciaPct);

    if (cliente.length > 120 || descripcion.length > 1000) return render(req, res, "El cliente o la descripción superan el largo permitido.", 400);
    if (![manoObraPct, envio, otros, gananciaPct].every(Number.isFinite) ||
        manoObraPct < 0 || manoObraPct > 500 || gananciaPct < 0 || gananciaPct > 1000 || envio < 0 || otros < 0) {
      return render(req, res, "Revisá los porcentajes y gastos ingresados.", 400);
    }

    const items = [];
    for (let i = 0; i < ids.length; i++) {
      if (!ids[i]) continue;
      if (!mongoose.isValidObjectId(ids[i])) return render(req, res, "Uno de los insumos seleccionados no es válido.", 400);
      const cantidad = numero(cantidades[i]);
      if (!Number.isInteger(cantidad) || cantidad <= 0) return render(req, res, "La cantidad de cada insumo debe ser un número entero mayor a cero.", 400);
      const insumo = await Insumo.findById(ids[i]).lean();
      if (!insumo) return render(req, res, "Uno de los insumos ya no existe. Actualizá la página.", 400);
      const subtotal = cantidad * insumo.precio;
      items.push({
        insumoId: insumo._id,
        nombre: insumo.nombre,
        cantidad,
        unidad: insumo.unidad,
        precioUnitario: insumo.precio,
        subtotal
      });
    }
    if (!items.length) return render(req, res, "Agregá al menos un insumo para calcular la cotización.", 400);

    const materialesTotal = items.reduce((s, item) => s + item.subtotal, 0);
    const manoObra = materialesTotal * manoObraPct / 100;
    const costoTotal = materialesTotal + manoObra + envio + otros;
    const ganancia = costoTotal * gananciaPct / 100;
    const precioFinal = costoTotal + ganancia;
    const counter = await Counter.findOneAndUpdate(
      { _id: "cotizaciones" }, { $inc: { seq: 1 } },
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: false }
    );
    await Cotizacion.create({
      numero: counter.seq, cliente, descripcion, items, materialesTotal,
      manoObraPct, manoObra, envio, otros, costoTotal, gananciaPct, ganancia, precioFinal
    });
    req.session.toast = { type: "success", message: "Cotización #" + String(counter.seq).padStart(5, "0") + " guardada correctamente." };
    res.redirect("/cotizar");
  } catch (e) { next(e); }
});
module.exports = router;
