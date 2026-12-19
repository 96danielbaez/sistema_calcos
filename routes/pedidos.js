const express = require("express");
const mongoose = require("mongoose");
const Pedido = require("../models/Pedido");
const Counter = require("../models/Counter");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();
const ESTADOS = ["Pendiente", "En curso", "Terminado", "Entregado", "Cancelado"];
const ESTADOS_PAGO = ["No abonado", "Seña", "Abonado"];
const MEDIOS_PAGO = ["Efectivo", "Transferencia"];
const PRIORIDADES = ["Automática", "Baja", "Normal", "Alta", "Urgente"];

router.use(requireAuth);

function fechaInput(fecha) {
  if (!fecha) return "";
  const date = new Date(fecha);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

function hoyArgentina() {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const valores = Object.fromEntries(partes.map((parte) => [parte.type, parte.value]));
  return `${valores.year}-${valores.month}-${valores.day}`;
}

function diferenciaDias(fecha, hoy) {
  if (!fecha) return null;
  const fechaEntrega = Date.parse(`${fechaInput(fecha)}T00:00:00Z`);
  const fechaActual = Date.parse(`${hoy}T00:00:00Z`);
  return Math.round((fechaEntrega - fechaActual) / 86400000);
}

function prioridadCalculada(pedido, hoy) {
  if (pedido.prioridad && pedido.prioridad !== "Automática") return pedido.prioridad;
  const dias = diferenciaDias(pedido.entregaEstimada, hoy);
  if (dias === null) return "Normal";
  if (dias <= 0) return "Urgente";
  if (dias === 1) return "Alta";
  if (dias <= 3) return "Normal";
  return "Baja";
}

function etiquetaEntrega(pedido, hoy) {
  const dias = diferenciaDias(pedido.entregaEstimada, hoy);
  if (dias === null) return "Sin fecha";
  if (dias < 0) return `Atrasado ${Math.abs(dias)} d`;
  if (dias === 0) return "Entrega hoy";
  if (dias === 1) return "Entrega mañana";
  return `En ${dias} días`;
}

function datosFormulario(body) {
  const montoAbonadoIngresado = body.montoAbonado === undefined || body.montoAbonado === "" ? 0 : Number(body.montoAbonado);
  const estado = body.estado;
  const estadoPago = body.estadoPago;
  const precioIngresado = body.precio === undefined || body.precio === "" ? NaN : Number(body.precio);
  const montoAbonado = estadoPago === "Abonado" ? precioIngresado : estadoPago === "No abonado" ? 0 : montoAbonadoIngresado;
  return {
    fechaPedido: body.fechaPedido,
    entregaEstimada: body.entregaEstimada || null,
    descripcion: String(body.descripcion || "").trim(),
    nombre: String(body.nombre || "").trim(),
    contacto: String(body.contacto || "").trim(),
    informacionAdicional: String(body.informacionAdicional || "").trim(),
    medioPago: body.medioPago,
    estado,
    estadoPago,
    prioridad: PRIORIDADES.includes(body.prioridad) ? body.prioridad : "Automática",
    precio: precioIngresado,
    montoAbonado
  };
}

function validar(datos) {
  if (!datos.fechaPedido || Number.isNaN(new Date(datos.fechaPedido).getTime())) return "Ingresá una fecha de pedido válida.";
  if (datos.entregaEstimada && Number.isNaN(new Date(datos.entregaEstimada).getTime())) return "Ingresá una fecha de entrega válida.";
  if (datos.entregaEstimada && new Date(datos.entregaEstimada) < new Date(datos.fechaPedido)) return "La entrega estimada no puede ser anterior a la fecha del pedido.";
  if (!datos.descripcion || datos.descripcion.length > 3000) return "El detalle es obligatorio y no puede superar los 3000 caracteres.";
  if (!datos.nombre || datos.nombre.length > 120) return "El nombre es obligatorio y no puede superar los 120 caracteres.";
  if (!datos.contacto || datos.contacto.length > 120) return "El contacto es obligatorio y no puede superar los 120 caracteres.";
  if (datos.informacionAdicional.length > 2000) return "La información adicional no puede superar los 2000 caracteres.";
  if (!MEDIOS_PAGO.includes(datos.medioPago)) return "Seleccioná un medio de pago válido.";
  if (!ESTADOS.includes(datos.estado)) return "Seleccioná un estado del pedido válido.";
  if (!ESTADOS_PAGO.includes(datos.estadoPago)) return "Seleccioná un estado de pago válido.";
  if (!PRIORIDADES.includes(datos.prioridad)) return "Seleccioná una prioridad válida.";
  if (!Number.isFinite(datos.precio) || datos.precio < 0) return "Ingresá un precio válido igual o mayor a cero.";
  if (!Number.isFinite(datos.montoAbonado) || datos.montoAbonado < 0) return "Ingresá un importe abonado válido.";
  if (datos.montoAbonado > datos.precio) return "El importe abonado no puede superar el precio total.";
  if (datos.estadoPago === "Seña" && (datos.montoAbonado <= 0 || datos.montoAbonado >= datos.precio)) return "La seña debe ser mayor a cero y menor que el precio total.";
  return null;
}

function valoresVista(pedido = {}) {
  return {
    fechaPedido: fechaInput(pedido.fechaPedido),
    entregaEstimada: fechaInput(pedido.entregaEstimada),
    descripcion: pedido.descripcion || "",
    nombre: pedido.nombre || "",
    contacto: pedido.contacto || "",
    informacionAdicional: pedido.informacionAdicional || "",
    medioPago: pedido.medioPago || "Efectivo",
    estado: pedido.estado === "Abonado" ? "Pendiente" : (pedido.estado || "Pendiente"),
    estadoPago: pedido.estadoPago || (pedido.estado === "Abonado" || (Number(pedido.precio || 0) > 0 && Number(pedido.montoAbonado || 0) >= Number(pedido.precio || 0)) ? "Abonado" : Number(pedido.montoAbonado || 0) > 0 ? "Seña" : "No abonado"),
    prioridad: pedido.prioridad || "Automática",
    precio: pedido.precio ?? "",
    montoAbonado: (pedido.estadoPago === "Abonado" || pedido.estado === "Abonado") ? (pedido.precio ?? 0) : (pedido.montoAbonado ?? 0)
  };
}

function prepararPedido(pedido, hoy) {
  const estadoPedido = pedido.estado === "Abonado" ? "Pendiente" : pedido.estado;
  const precio = Number(pedido.precio || 0);
  const abonado = pedido.estadoPago === "Abonado" || pedido.estado === "Abonado" ? precio : Number(pedido.montoAbonado || 0);
  const dias = diferenciaDias(pedido.entregaEstimada, hoy);
  const activo = !["Entregado", "Cancelado"].includes(estadoPedido);
  return {
    ...pedido,
    estado: estadoPedido,
    prioridadCalculada: prioridadCalculada(pedido, hoy),
    etiquetaEntrega: etiquetaEntrega(pedido, hoy),
    atrasado: activo && dias !== null && dias < 0,
    diasEntrega: dias,
    montoAbonado: abonado,
    estadoPago: pedido.estadoPago || (pedido.estado === "Abonado" || (precio > 0 && abonado >= precio) ? "Abonado" : abonado > 0 ? "Seña" : "No abonado"),
    saldoPendiente: Math.max(0, precio - abonado),
    etiquetaPago: abonado <= 0 ? "No abonado" : abonado >= precio ? "Abonado" : "Seña"
  };
}

router.get("/", async (req, res, next) => {
  try {
    const registros = await Pedido.find().lean();
    const hoy = hoyArgentina();
    const pedidos = registros.map((pedido) => prepararPedido(pedido, hoy));
    const prioridadPeso = { Urgente: 0, Alta: 1, Normal: 2, Baja: 3 };
    pedidos.sort((a, b) =>
      Number(b.atrasado) - Number(a.atrasado) ||
      prioridadPeso[a.prioridadCalculada] - prioridadPeso[b.prioridadCalculada] ||
      (a.diasEntrega ?? 99999) - (b.diasEntrega ?? 99999) ||
      b.numero - a.numero
    );

    const activos = pedidos.filter((pedido) => !["Entregado", "Cancelado"].includes(pedido.estado));
    const resumen = {
      total: pedidos.length,
      pendientes: pedidos.filter((pedido) => pedido.estado === "Pendiente").length,
      enCurso: pedidos.filter((pedido) => pedido.estado === "En curso").length,
      porEntregar: pedidos.filter((pedido) => pedido.estado === "Terminado").length,
      atrasados: activos.filter((pedido) => pedido.atrasado).length,
      finalizados: pedidos.filter((pedido) => ["Entregado", "Cancelado"].includes(pedido.estado)).length,
      saldoTotal: pedidos.reduce((total, pedido) => total + pedido.saldoPendiente, 0)
    };

    res.render("pedidos", { pedidos, resumen, estados: ESTADOS, estadosPago: ESTADOS_PAGO });
  } catch (error) {
    next(error);
  }
});

router.get("/nuevo", (req, res) => {
  res.render("pedido-form", {
    titulo: "Nuevo pedido",
    accion: "/pedidos",
    pedido: valoresVista({ fechaPedido: new Date() }),
    error: null,
    estados: ESTADOS,
    estadosPago: ESTADOS_PAGO,
    mediosPago: MEDIOS_PAGO,
    prioridades: PRIORIDADES
  });
});

router.post("/", async (req, res, next) => {
  try {
    const datos = datosFormulario(req.body);
    const errorValidacion = validar(datos);
    if (errorValidacion) {
      return res.status(400).render("pedido-form", {
        titulo: "Nuevo pedido", accion: "/pedidos", pedido: valoresVista(datos),
        error: errorValidacion, estados: ESTADOS, estadosPago: ESTADOS_PAGO, mediosPago: MEDIOS_PAGO, prioridades: PRIORIDADES
      });
    }

    const counter = await Counter.findOneAndUpdate(
      { _id: "pedidos" },
      { $inc: { seq: 1 } },
      { new: true, upsert: true, setDefaultsOnInsert: false }
    );
    await Pedido.create({ ...datos, numero: counter.seq });
    res.redirect("/pedidos");
  } catch (error) {
    next(error);
  }
});

router.get("/:id/editar", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Pedido no encontrado.");
    const pedido = await Pedido.findById(req.params.id).lean();
    if (!pedido) return res.status(404).send("Pedido no encontrado.");
    res.render("pedido-form", {
      titulo: `Editar pedido #${String(pedido.numero).padStart(5, "0")}`,
      accion: `/pedidos/${pedido._id}/editar`,
      pedido: valoresVista(pedido),
      error: null,
      estados: ESTADOS,
      estadosPago: ESTADOS_PAGO,
      mediosPago: MEDIOS_PAGO,
      prioridades: PRIORIDADES
    });
  } catch (error) {
    next(error);
  }
});

router.post("/:id/editar", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Pedido no encontrado.");
    const pedido = await Pedido.findById(req.params.id);
    if (!pedido) return res.status(404).send("Pedido no encontrado.");

    const datos = datosFormulario(req.body);
    const errorValidacion = validar(datos);
    if (errorValidacion) {
      return res.status(400).render("pedido-form", {
        titulo: `Editar pedido #${String(pedido.numero).padStart(5, "0")}`,
        accion: `/pedidos/${pedido._id}/editar`,
        pedido: valoresVista(datos),
        error: errorValidacion,
        estados: ESTADOS,
        estadosPago: ESTADOS_PAGO,
        mediosPago: MEDIOS_PAGO,
        prioridades: PRIORIDADES
      });
    }

    Object.assign(pedido, datos);
    await pedido.save();
    res.redirect("/pedidos");
  } catch (error) {
    next(error);
  }
});

router.post("/:id/estado", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Pedido no encontrado.");
    if (!ESTADOS.includes(req.body.estado)) return res.status(400).send("Estado no válido.");
    const pedido = await Pedido.findById(req.params.id);
    if (!pedido) return res.status(404).send("Pedido no encontrado.");
    if (pedido.estado === "Abonado") {
      pedido.estado = "Pendiente";
      pedido.estadoPago = "Abonado";
      pedido.montoAbonado = pedido.precio;
    }
    pedido.estado = req.body.estado;
    await pedido.save();
    res.redirect("/pedidos");
  } catch (error) {
    next(error);
  }
});


router.post("/:id/pago", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Pedido no encontrado.");
    const estadosPago = ["No abonado", "Seña", "Abonado"];
    if (!estadosPago.includes(req.body.estadoPago)) return res.status(400).send("Estado de pago no válido.");
    const pedido = await Pedido.findById(req.params.id);
    if (!pedido) return res.status(404).send("Pedido no encontrado.");

    const precio = Number(pedido.precio || 0);
    if (req.body.estadoPago === "Abonado") {
      pedido.estadoPago = "Abonado";
      pedido.montoAbonado = precio;
    } else if (req.body.estadoPago === "No abonado") {
      pedido.estadoPago = "No abonado";
      pedido.montoAbonado = 0;
    } else {
      const monto = req.body.montoAbonado === undefined || req.body.montoAbonado === "" ? NaN : Number(req.body.montoAbonado);
      if (!Number.isFinite(monto) || monto <= 0 || monto >= precio) {
        return res.status(400).send("La seña debe ser mayor a cero y menor que el precio total.");
      }
      pedido.estadoPago = "Seña";
      pedido.montoAbonado = monto;
    }
    await pedido.save();
    res.redirect("/pedidos");
  } catch (error) {
    next(error);
  }
});

router.post("/:id/eliminar", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Pedido no encontrado.");
    await Pedido.findByIdAndDelete(req.params.id);
    res.redirect("/pedidos");
  } catch (error) {
    next(error);
  }
});

module.exports = router;
