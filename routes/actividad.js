const express = require("express");
const ActivityLog = require("../models/ActivityLog");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();
router.use(requireAuth);

const SECCIONES = [
  { value: "pedidos", label: "Pedidos" },
  { value: "insumos", label: "Insumos" },
  { value: "compras", label: "Compras" },
  { value: "paquetes", label: "Paquetes" },
  { value: "proveedores", label: "Proveedores" },
  { value: "ajustes", label: "Ajustes" },
  { value: "planificador", label: "Jornada laboral" },
  { value: "finanzas", label: "Finanzas" }
];

function fechaValida(value) {
  return /^\\d{4}-\\d{2}-\\d{2}$/.test(String(value || ""));
}

function construirFiltro(query) {
  const desde = fechaValida(query.desde) ? query.desde : "";
  const hasta = fechaValida(query.hasta) ? query.hasta : "";
  const seccion = SECCIONES.some(item => item.value === query.seccion) ? query.seccion : "";
  const accion = ["creacion", "edicion", "eliminacion", "actualizacion"].includes(query.accion) ? query.accion : "";
  const buscar = String(query.buscar || "").trim().slice(0, 80);
  const filtro = {};

  if (desde || hasta) {
    filtro.createdAt = {};
    if (desde) filtro.createdAt.$gte = new Date(desde + "T00:00:00-03:00");
    if (hasta) filtro.createdAt.$lte = new Date(hasta + "T23:59:59.999-03:00");
  }
  if (seccion) filtro.section = seccion;
  if (accion) filtro.action = accion;
  if (buscar) {
    const escaped = buscar.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&");
    filtro.$or = [
      { summary: { $regex: escaped, $options: "i" } },
      { entityId: { $regex: escaped, $options: "i" } },
      { actorName: { $regex: escaped, $options: "i" } }
    ];
  }
  return { filtro, filtros: { desde, hasta, seccion, accion, buscar } };
}

async function consultarActividad(query) {
  const { filtro, filtros } = construirFiltro(query);
  const [actividades, total] = await Promise.all([
    ActivityLog.find(filtro).sort({ createdAt: -1 }).limit(100).lean(),
    ActivityLog.countDocuments(filtro)
  ]);
  return { actividades, total, filtros };
}

router.get("/datos", async (req, res, next) => {
  try {
    const resultado = await consultarActividad(req.query);
    res.set("Cache-Control", "no-store");
    res.json({
      total: resultado.total,
      limite: 100,
      actividades: resultado.actividades.map(item => ({
        id: String(item._id),
        action: item.action,
        summary: item.summary,
        actorName: item.actorName || "Usuario",
        createdAt: item.createdAt,
        fields: item.fields || [],
        section: item.section
      }))
    });
  } catch (error) {
    next(error);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const { actividades, total, filtros } = await consultarActividad(req.query);
    res.render("actividad", { actividades, filtros, secciones: SECCIONES, total, limite: 100 });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
