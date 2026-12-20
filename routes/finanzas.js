const express = require("express");
const mongoose = require("mongoose");
const Pedido = require("../models/Pedido");
const Cotizacion = require("../models/Cotizacion");
const Insumo = require("../models/Insumo");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();
router.use(requireAuth);

const money = (value) => Number(value || 0);
const currency = (value) => new Intl.NumberFormat("es-AR", {
  style: "currency", currency: "ARS", maximumFractionDigits: 2
}).format(value || 0);

function periodoValido(value) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(value || ""));
}

function sumar(pedidos, selector) {
  return pedidos.reduce((total, pedido) => total + selector(pedido), 0);
}

router.get("/", async (req, res, next) => {
  try {
    const partesMes = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Argentina/Buenos_Aires",
      year: "numeric",
      month: "2-digit"
    }).formatToParts(new Date());
    const valoresMes = Object.fromEntries(partesMes.map(parte => [parte.type, parte.value]));
    const periodoActual = valoresMes.year + "-" + valoresMes.month;
    const periodo = periodoValido(req.query.mes) ? req.query.mes : periodoActual;
    const [year, month] = periodo.split("-").map(Number);
    const desde = new Date(Date.UTC(year, month - 1, 1));
    const hasta = new Date(Date.UTC(year, month, 1));
    const pedidos = await Pedido.find({ fechaPedido: { $gte: desde, $lt: hasta } })
      .sort({ fechaPedido: -1, numero: -1 }).lean();
    const activos = pedidos.filter(p => p.estado !== "Cancelado");
    const conCosteo = activos.filter(p => p.costeo && p.costeo.actualizadoEn);
    const ventas = sumar(activos, p => money(p.precio));
    const cobrado = sumar(activos, p => money(p.montoAbonado));
    const pendiente = Math.max(0, ventas - cobrado);
    const costos = sumar(conCosteo, p => money(p.costeo.costoTotal));
    const ganancia = sumar(conCosteo, p => Math.max(0, money(p.precio) - money(p.costeo.costoTotal)));
    const perdidas = sumar(conCosteo, p => Math.max(0, money(p.costeo.costoTotal) - money(p.precio)));
    const resumen = {
      pedidos: activos.length,
      ventas,
      cobrado,
      pendiente,
      costos,
      ganancia,
      perdidas,
      pedidosCosteados: conCosteo.length,
      pedidosSinCostear: activos.length - conCosteo.length
    };
    res.render("finanzas", { pedidos, resumen, periodo, currency });
  } catch (error) { next(error); }
});


router.get("/pedidos/:id", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Pedido no encontrado.");
    const [pedido, cotizaciones, insumos] = await Promise.all([
      Pedido.findById(req.params.id).lean(),
      Cotizacion.find().sort({ createdAt: -1 }).limit(50).lean(),
      Insumo.find().sort({ nombre: 1 }).lean()
    ]);
    if (!pedido) return res.status(404).send("Pedido no encontrado.");
    res.render("finanzas-pedido", { pedido, cotizaciones, insumos, currency });
  } catch (error) { next(error); }
});

router.post("/pedidos/:id", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Pedido no encontrado.");
    const pedido = await Pedido.findById(req.params.id);
    if (!pedido) return res.status(404).send("Pedido no encontrado.");

    const origen = String(req.body.origen || "manual");
    let costeo;
    if (origen === "cotizacion") {
      const cotizacionId = String(req.body.cotizacionId || "");
      if (!mongoose.isValidObjectId(cotizacionId)) {
        req.session.toast = { type: "error", message: "Seleccioná una cotización guardada válida." };
        return res.redirect("/finanzas/pedidos/" + pedido._id);
      }
      const cotizacion = await Cotizacion.findById(cotizacionId).lean();
      if (!cotizacion) {
        req.session.toast = { type: "error", message: "La cotización seleccionada ya no existe." };
        return res.redirect("/finanzas/pedidos/" + pedido._id);
      }
      const cantidadUnidades = Number(req.body.cantidadUnidades || 1);
      if (!Number.isInteger(cantidadUnidades) || cantidadUnidades < 1 || cantidadUnidades > 1000000) {
        req.session.toast = { type: "error", message: "Ingresá una cantidad de unidades válida." };
        return res.redirect("/finanzas/pedidos/" + pedido._id);
      }
      const items = (cotizacion.items || []).map(item => ({
        insumoId: item.insumoId || null,
        nombre: item.nombre,
        cantidad: money(item.cantidad) * cantidadUnidades,
        unidad: item.unidad || "",
        precioUnitario: money(item.precioUnitario),
        subtotal: money(item.subtotal) * cantidadUnidades
      }));
      const manoObra = money(cotizacion.manoObra) * cantidadUnidades;
      const otros = money(cotizacion.otros) + money(cotizacion.envio);
      costeo = {
        origen: "cotizacion",
        cotizacionId: cotizacion._id,
        cotizacionNumero: cotizacion.numero,
        cantidadUnidades,
        items,
        manoObra,
        otros,
        costoTotal: items.reduce((sum, item) => sum + item.subtotal, 0) + manoObra + otros,
        actualizadoEn: new Date()
      };
    } else if (origen === "manual") {
      const asArray = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
      const nombres = asArray(req.body.itemNombre);
      const cantidades = asArray(req.body.itemCantidad);
      const unidades = asArray(req.body.itemUnidad);
      const precios = asArray(req.body.itemPrecioUnitario);
      if (nombres.length > 50) return res.status(400).send("No podés cargar más de 50 conceptos por pedido.");
      const items = [];
      for (let i = 0; i < nombres.length; i++) {
        const nombre = String(nombres[i] || "").trim();
        const cantidadRaw = cantidades[i] === undefined ? "" : String(cantidades[i]).trim();
        const precioRaw = precios[i] === undefined ? "" : String(precios[i]).trim();
        if (!nombre && !cantidadRaw && !precioRaw) continue;
        const cantidad = Number(cantidadRaw);
        const precioUnitario = Number(precioRaw);
        const unidad = String(unidades[i] || "").trim();
        if (!nombre || nombre.length > 160 || !Number.isFinite(cantidad) || cantidad <= 0 ||
            !Number.isFinite(precioUnitario) || precioUnitario < 0 || unidad.length > 30) {
          req.session.toast = { type: "error", message: "Revisá los conceptos: nombre, cantidad y precio unitario deben ser válidos." };
          return res.redirect("/finanzas/pedidos/" + pedido._id);
        }
        items.push({ nombre, cantidad, unidad, precioUnitario, subtotal: cantidad * precioUnitario });
      }
      const manoObra = Number(req.body.manoObra || 0);
      const otros = Number(req.body.otros || 0);
      if (!Number.isFinite(manoObra) || manoObra < 0 || !Number.isFinite(otros) || otros < 0 ||
          manoObra > 1000000000 || otros > 1000000000) {
        req.session.toast = { type: "error", message: "La mano de obra y los otros costos deben ser importes válidos." };
        return res.redirect("/finanzas/pedidos/" + pedido._id);
      }
      const materiales = items.reduce((sum, item) => sum + item.subtotal, 0);
      if (!items.length && manoObra === 0 && otros === 0) {
        req.session.toast = { type: "error", message: "Agregá al menos un costo para guardar el cálculo." };
        return res.redirect("/finanzas/pedidos/" + pedido._id);
      }
      costeo = {
        origen: "manual",
        cotizacionId: null,
        cotizacionNumero: null,
        cantidadUnidades: 1,
        items,
        manoObra,
        otros,
        costoTotal: materiales + manoObra + otros,
        actualizadoEn: new Date()
      };
    } else {
      return res.status(400).send("El origen del costeo no es válido.");
    }

    pedido.costeo = costeo;
    await Promise.all([pedido.save(), ...materialesInventario.map(insumo => insumo.save())]);
    req.session.toast = { type: "success", message: "Costos del pedido #" + String(pedido.numero).padStart(5, "0") + " guardados." };
    res.redirect("/finanzas");
  } catch (error) { next(error); }
});

module.exports = router;
