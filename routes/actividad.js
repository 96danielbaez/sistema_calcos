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
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ""));
}

router.get("/", async (req, res, next) => {
  try {
    const desde = fechaValida(req.query.desde) ? req.query.desde : "";
    const hasta = fechaValida(req.query.hasta) ? req.query.hasta : "";
    const seccion = SECCIONES.some(item => item.value === req.query.seccion) ? req.query.seccion : "";
    const accion = ["creacion", "edicion", "eliminacion", "actualizacion"].includes(req.query.accion) ? req.query.accion : "";
    const buscar = String(req.query.buscar || "").trim().slice(0, 80);
    const filtro = {};

    if (desde || hasta) {
      filtro.createdAt = {};
      if (desde) filtro.createdAt.$gte = new Date(desde + "T00:00:00-03:00");
      if (hasta) filtro.createdAt.$lte = new Date(hasta + "T23:59:59.999-03:00");
    }
    if (seccion) filtro.section = seccion;
    if (accion) filtro.action = accion;
    if (buscar) {
      const escaped = buscar.replace(/[.*+?^\${}()|[\]\\]/g, "\\$&");
      filtro.$or = [
        { summary: { $regex: escaped, $options: "i" } },
        { entityId: { $regex: escaped, $options: "i" } },
        { actorName: { $regex: escaped, $options: "i" } }
      ];
    }

    const [actividades, total] = await Promise.all([
      ActivityLog.find(filtro).sort({ createdAt: -1 }).limit(100).lean(),
      ActivityLog.countDocuments(filtro)
    ]);

    res.render("actividad", {
      actividades,
      filtros: { desde, hasta, seccion, accion, buscar },
      secciones: SECCIONES,
      total,
      limite: 100
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
