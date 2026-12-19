const express = require("express");
const mongoose = require("mongoose");
const Insumo = require("../models/Insumo");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();
router.use(requireAuth);

function datos(body) {
  return {
    nombre: String(body.nombre || "").trim(),
    categoria: String(body.categoria || "General").trim(),
    unidad: String(body.unidad || "").trim(),
    precio: Number(body.precio),
    proveedor: String(body.proveedor || "").trim(),
    notas: String(body.notas || "").trim()
  };
}
function validar(d) {
  if (!d.nombre || d.nombre.length > 120) return "Ingresá un nombre de hasta 120 caracteres.";
  if (!d.unidad || d.unidad.length > 30) return "Ingresá una unidad de medida.";
  if (!Number.isFinite(d.precio) || d.precio < 0) return "Ingresá un precio válido.";
  if (d.categoria.length > 80 || d.proveedor.length > 120 || d.notas.length > 1000) return "Revisá la longitud de los campos.";
  return null;
}
async function render(req, res, insumo = null, error = null, status = 200) {
  const insumos = await Insumo.find().sort({ nombre: 1 }).lean();
  res.status(status).render("insumos", { insumos, insumo: insumo || {}, mostrarFormulario: insumo !== null, error });
}
router.get("/", async (req, res, next) => {
  try { await render(req, res); } catch (e) { next(e); }
});
router.get("/nuevo", (req, res, next) => render(req, res, {}).catch(next));
router.post("/", async (req, res, next) => {
  try {
    const d = datos(req.body), error = validar(d);
    if (error) return render(req, res, d, error, 400);
    await Insumo.create(d);
    req.session.toast = { type: "success", message: "Insumo agregado correctamente." };
    res.redirect("/insumos");
  } catch (e) { next(e); }
});
router.get("/:id/editar", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Insumo no encontrado.");
    const insumo = await Insumo.findById(req.params.id).lean();
    if (!insumo) return res.status(404).send("Insumo no encontrado.");
    await render(req, res, insumo);
  } catch (e) { next(e); }
});
router.post("/:id/editar", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Insumo no encontrado.");
    const d = datos(req.body), error = validar(d);
    if (error) return render(req, res, { ...d, _id: req.params.id }, error, 400);
    const insumo = await Insumo.findByIdAndUpdate(req.params.id, d, { runValidators: true });
    if (!insumo) return res.status(404).send("Insumo no encontrado.");
    req.session.toast = { type: "success", message: "Insumo actualizado correctamente." };
    res.redirect("/insumos");
  } catch (e) { next(e); }
});
router.post("/:id/eliminar", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Insumo no encontrado.");
    const insumo = await Insumo.findByIdAndDelete(req.params.id);
    if (!insumo) return res.status(404).send("Insumo no encontrado.");
    req.session.toast = { type: "success", message: "Insumo eliminado correctamente." };
    res.redirect("/insumos");
  } catch (e) { next(e); }
});
module.exports = router;
