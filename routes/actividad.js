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
const TAMANOS_PAGINA = [10, 20, 30];
const LIMITE_POR_DEFECTO = 20;

function fechaValida(value) {
  const texto = String(value || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const [year, month, day] = texto.split("-").map(Number);
  const fecha = new Date(Date.UTC(year, month - 1, day));
  return fecha.getUTCFullYear() === year && fecha.getUTCMonth() === month - 1 && fecha.getUTCDate() === day;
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
    const escaped = buscar.replace(/[.*+?^\u0024{}()|[\]\\]/g, "\\$&");
    filtro.$or = [
      { summary: { $regex: escaped, $options: "i" } },
      { entityId: { $regex: escaped, $options: "i" } },
      { actorName: { $regex: escaped, $options: "i" } }
    ];
  }
  return { filtro, filtros: { desde, hasta, seccion, accion, buscar } };
}

function obtenerPaginacion(query) {
  const limiteSolicitado = Number.parseInt(query.limite, 10);
  const limite = TAMANOS_PAGINA.includes(limiteSolicitado) ? limiteSolicitado : LIMITE_POR_DEFECTO;
  const paginaSolicitada = Number.parseInt(query.pagina, 10);
  const pagina = Number.isInteger(paginaSolicitada) && paginaSolicitada > 0 ? paginaSolicitada : 1;
  return { limite, pagina };
}

async function consultarActividad(query) {
  const { filtro, filtros } = construirFiltro(query);
  const { limite, pagina } = obtenerPaginacion(query);
  const total = await ActivityLog.countDocuments(filtro);
  const paginas = Math.max(1, Math.ceil(total / limite));
  const paginaActual = Math.min(pagina, paginas);
  const actividades = await ActivityLog.find(filtro)
    .sort({ createdAt: -1, _id: -1 })
    .skip((paginaActual - 1) * limite)
    .limit(limite)
    .lean();
  return { actividades, total, filtros, limite, pagina: paginaActual, paginas };
}

router.get("/datos", async (req, res, next) => {
  try {
    const resultado = await consultarActividad(req.query);
    res.set("Cache-Control", "no-store");
    res.json({
      total: resultado.total,
      limite: resultado.limite,
      pagina: resultado.pagina,
      paginas: resultado.paginas,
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

router.post("/eliminar", async (req, res, next) => {
  try {
    const { filtro, filtros } = construirFiltro(req.body);
    const resultado = await ActivityLog.deleteMany(filtro);
    const cantidad = resultado.deletedCount || 0;
    req.session.toast = {
      type: "success",
      message: cantidad
        ? cantidad + (cantidad === 1 ? " registro de actividad eliminado." : " registros de actividad eliminados.")
        : "No había registros que coincidieran con esos filtros."
    };
    const params = new URLSearchParams();
    Object.entries(filtros).forEach(([key, value]) => { if (value) params.set(key, value); });
    const query = params.toString();
    res.redirect("/actividad" + (query ? "?" + query : ""));
  } catch (error) {
    next(error);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const resultado = await consultarActividad(req.query);
    res.render("actividad", { ...resultado, secciones: SECCIONES });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
