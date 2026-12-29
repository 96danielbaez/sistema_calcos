const express = require("express");
const mongoose = require("mongoose");
const Paquete = require("../models/Paquete");
const Insumo = require("../models/Insumo");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();
router.use(requireAuth);

function datos(body) {
  const unidades = body.unidades === "" || body.unidades === undefined ? null : Number(body.unidades);
  const d = {
    nombre: String(body.nombre || "").trim(),
    descripcion: String(body.descripcion || "").trim(),
    unidades,
    caracteristicas: String(body.caracteristicas || "").trim(),
    precio: Number(body.precio),
    insumos: []
  };
  try {
    const raw = JSON.parse(String(body.insumosJson || "[]"));
    if (!Array.isArray(raw) || raw.length > 100) throw new Error();
    d.insumos = raw.map(item => ({ insumoId: String(item.insumoId || ""), cantidad: Number(item.cantidad) }));
  } catch {
    d.insumos = null;
  }
  return d;
}
function validar(d) {
  if (!d.nombre || d.nombre.length > 140) return "Ingresá un nombre de hasta 140 caracteres.";
  if (!Number.isFinite(d.precio) || d.precio < 0) return "Ingresá un precio válido.";
  if (d.unidades !== null && (!Number.isInteger(d.unidades) || d.unidades < 1)) return "La cantidad de unidades debe ser un entero mayor a cero.";
  if (d.descripcion.length > 2000 || d.caracteristicas.length > 1000) return "Revisá la longitud de la descripción o características.";
  if (!Array.isArray(d.insumos) || d.insumos.length > 100) return "Revisá los insumos agregados al paquete.";
  if (d.insumos.some(item => !mongoose.isValidObjectId(item.insumoId) || !Number.isFinite(item.cantidad) || item.cantidad <= 0)) return "Cada insumo debe tener una selección válida y una cantidad mayor a cero.";
  return null;
}
async function render(req, res, paquete = null, error = null, status = 200) {
  const [paquetes, insumos] = await Promise.all([
    Paquete.find().sort({ orden: 1, createdAt: 1, _id: 1 }).lean(),
    Insumo.find().sort({ categoria: 1, grupo: 1, orden: 1, nombre: 1 }).lean()
  ]);
  const costosPorId = new Map(insumos.map(item => [String(item._id), Number(item.precio) || 0]));
  const paquetesConGanancia = paquetes.map(p => {
    const costo = (p.insumos || []).reduce((total, item) => {
      const precioUnitario = costosPorId.get(String(item.insumoId)) ?? 0;
      return total + precioUnitario * (Number(item.cantidad) || 0);
    }, 0);
    return { ...p, ganancia: (Number(p.precio) || 0) - costo };
  });
  res.status(status).render("paquetes", { paquetes: paquetesConGanancia, insumos, paquete: paquete || {}, mostrarFormulario: paquete !== null, error });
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
    const ids = [...new Set(d.insumos.map(item => item.insumoId))];
    const catalogo = await Insumo.find({ _id: { $in: ids } }).lean();
    if (catalogo.length !== ids.length) return render(req, res, d, "Uno o más insumos ya no existen en el catálogo.", 400);
    const porId = new Map(catalogo.map(item => [String(item._id), item]));
    d.insumos = d.insumos.map(item => ({ ...item, nombre: porId.get(item.insumoId).nombre, unidad: porId.get(item.insumoId).unidad }));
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
      precio: original.precio,
      insumos: original.insumos || []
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
    const ids = [...new Set(d.insumos.map(item => item.insumoId))];
    const catalogo = await Insumo.find({ _id: { $in: ids } }).lean();
    if (catalogo.length !== ids.length) return render(req, res, { ...d, _id: req.params.id }, "Uno o más insumos ya no existen en el catálogo.", 400);
    const porId = new Map(catalogo.map(item => [String(item._id), item]));
    d.insumos = d.insumos.map(item => ({ ...item, nombre: porId.get(item.insumoId).nombre, unidad: porId.get(item.insumoId).unidad }));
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
    req.session.toast = { type: "error", message: "Paquete eliminado correctamente." };
    res.redirect("/paquetes");
  } catch (e) { next(e); }
});
module.exports = router;
