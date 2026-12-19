const express = require("express");
const mongoose = require("mongoose");
const Pedido = require("../models/Pedido");
const Counter = require("../models/Counter");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();
const ESTADOS = ["Pendiente", "En curso", "Abonado", "Terminado", "Entregado", "Cancelado"];
const MEDIOS_PAGO = ["Efectivo", "Transferencia"];

router.use(requireAuth);

function fechaInput(fecha) {
  if (!fecha) return "";
  const date = new Date(fecha);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

function datosFormulario(body) {
  const precio = body.precio === undefined || body.precio === "" ? NaN : Number(body.precio);
  return {
    fechaPedido: body.fechaPedido,
    entregaEstimada: body.entregaEstimada || null,
    descripcion: String(body.descripcion || "").trim(),
    nombre: String(body.nombre || "").trim(),
    contacto: String(body.contacto || "").trim(),
    informacionAdicional: String(body.informacionAdicional || "").trim(),
    medioPago: body.medioPago,
    estado: body.estado,
    precio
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
  if (!ESTADOS.includes(datos.estado)) return "Seleccioná un estado válido.";
  if (bodyPrecioInvalido(datos.precio)) return "Ingresá un precio válido igual o mayor a cero.";
  return null;
}

function bodyPrecioInvalido(precio) {
  return !Number.isFinite(precio) || precio < 0 || String(precio).trim() === "";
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
    estado: pedido.estado || "Pendiente",
    precio: pedido.precio ?? ""
  };
}

router.get("/", async (req, res, next) => {
  try {
    const pedidos = await Pedido.find().sort({ fechaPedido: -1, numero: -1 }).lean();
    res.render("pedidos", { pedidos });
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
    mediosPago: MEDIOS_PAGO
  });
});

router.post("/", async (req, res, next) => {
  try {
    const datos = datosFormulario(req.body);
    const errorValidacion = validar(datos);
    if (errorValidacion) {
      return res.status(400).render("pedido-form", {
        titulo: "Nuevo pedido", accion: "/pedidos", pedido: valoresVista(datos),
        error: errorValidacion, estados: ESTADOS, mediosPago: MEDIOS_PAGO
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
      mediosPago: MEDIOS_PAGO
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
        mediosPago: MEDIOS_PAGO
      });
    }

    Object.assign(pedido, datos);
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
