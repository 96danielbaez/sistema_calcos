const express = require("express");
const mongoose = require("mongoose");
const Paquete = require("../models/Paquete");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();
router.use(requireAuth);

function datos(body) {
  const unidades = body.unidades === "" || body.unidades === undefined ? null : Number(body.unidades);
  return {
    nombre: String(body.nombre || "").trim(),
    descripcion: String(body.descripcion || "").trim(),
    unidades,
    caracteristicas: String(body.caracteristicas || "").trim(),
    precio: Number(body.precio)
  };
}
function validar(d) {
  if (!d.nombre || d.nombre.length > 140) return "Ingresá un nombre de hasta 140 caracteres.";
  if (!Number.isFinite(d.precio) || d.precio < 0) return "Ingresá un precio válido.";
  if (d.unidades !== null && (!Number.isInteger(d.unidades) || d.unidades < 1)) return "La cantidad de unidades debe ser un entero mayor a cero.";
  if (d.descripcion.length > 2000 || d.caracteristicas.length > 1000) return "Revisá la longitud de la descripción o características.";
  return null;
}
async function render(req, res, paquete = null, error = null, status = 200) {
  const paquetes = await Paquete.find().sort({ orden: 1, createdAt: 1, _id: 1 }).lean();
  res.status(status).render("paquetes", { paquetes, paquete: paquete || {}, mostrarFormulario: paquete !== null, error });
}
router.post("/orden", async (req, res, next) => {
  try {
    let orden;
    try { orden = JSON.parse(String(req.body.orden || "[]")); } catch { return res.status(400).json({ ok: false, error: "El orden recibido no es válido." }); }
    if (!Array.isArray(orden) || orden.length > 1000 || orden.some((item) => !mongoose.isValidObjectId(item.id) || !Number.isInteger(item.orden) || item.orden < 0)) {
      return res.status(400).json({ ok: false, error: "La lista de orden es inválida." });
    }
    const ids = orden.map(item => String(item.id));
    if (new Set(ids).size !== ids.length) return res.status(400).json({ ok: false, error: "Hay paquetes repetidos en el orden." });
    const existentes = await Paquete.countDocuments({ _id: { $in: ids } });
    if (existentes !== ids.length) return res.status(400).json({ ok: false, error: "Uno o más paquetes ya no existen." });
    if (orden.length) {
      await Paquete.bulkWrite(orden.map(item => ({
        updateOne: { filter: { _id: item.id }, update: { $set: { orden: item.orden } } }
      })));
    }
    res.json({ ok: true, actualizados: orden.length });
  } catch (e) { next(e); }
});
router.get("/", async (req, res, next) => { try { await render(req, res); } catch (e) { next(e); } });
router.get("/nuevo", (req, res, next) => render(req, res, {}).catch(next));
router.post("/", async (req, res, next) => {
  try {
    const d = datos(req.body), error = validar(d);
    if (error) return render(req, res, d, error, 400);
    const ultimo = await Paquete.findOne().sort({ orden: -1 }).select("orden").lean();
    await Paquete.create({ ...d, orden: (ultimo?.orden ?? -1) + 1 });
    req.session.toast = { type: "success", message: "Paquete o servicio agregado correctamente." };
    res.redirect("/paquetes");
  } catch (e) { next(e); }
});
router.get("/:id/duplicar", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Paquete no encontrado.");
    const original = await Paquete.findById(req.params.id).lean();
    if (!original) return res.status(404).send("Paquete no encontrado.");

    const ultimo = await Paquete.findOne().sort({ orden: -1 }).select("orden").lean();
    await Paquete.create({
      orden: (ultimo?.orden ?? -1) + 1,
      nombre: `Copia de ${original.nombre}`.slice(0, 140),
      descripcion: original.descripcion || "",
      unidades: original.unidades ?? null,
      caracteristicas: original.caracteristicas || "",
      precio: original.precio
    });

    req.session.toast = { type: "success", message: "Paquete duplicado correctamente. Ya podés editar la copia." };
    res.redirect("/paquetes");
  } catch (e) { next(e); }
});
router.get("/:id/editar", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Paquete no encontrado.");
    const paquete = await Paquete.findById(req.params.id).lean();
    if (!paquete) return res.status(404).send("Paquete no encontrado.");
    await render(req, res, paquete);
  } catch (e) { next(e); }
});
router.post("/:id/editar", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Paquete no encontrado.");
    const d = datos(req.body), error = validar(d);
    if (error) return render(req, res, { ...d, _id: req.params.id }, error, 400);
    const p = await Paquete.findByIdAndUpdate(req.params.id, d, { runValidators: true });
    if (!p) return res.status(404).send("Paquete no encontrado.");
    req.session.toast = { type: "success", message: "Paquete actualizado correctamente." };
    res.redirect("/paquetes");
  } catch (e) { next(e); }
});
router.post("/:id/eliminar", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Paquete no encontrado.");
    const p = await Paquete.findByIdAndDelete(req.params.id);
    if (!p) return res.status(404).send("Paquete no encontrado.");
    req.session.toast = { type: "success", message: "Paquete eliminado correctamente." };
    res.redirect("/paquetes");
  } catch (e) { next(e); }
});
module.exports = router;
