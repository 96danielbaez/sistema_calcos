const express = require("express");
const mongoose = require("mongoose");
const Pedido = require("../models/Pedido");
const Cotizacion = require("../models/Cotizacion");
const Insumo = require("../models/Insumo");
const Compra = require("../models/Compra");
const Counter = require("../models/Counter");
const Proveedor = require("../models/Proveedor");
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
    const [pedidos, insumos, comprasPagadas, comprasPendientesPago, pedidosActivos] = await Promise.all([
      Pedido.find({ fechaPedido: { $gte: desde, $lt: hasta } }).sort({ fechaPedido: -1, numero: -1 }).lean(),
      Insumo.find().lean(),
      Compra.find({ fechaCompra: { $gte: desde, $lt: hasta }, pagada: true }).lean(),
      Compra.find({ fechaCompra: { $gte: desde, $lt: hasta }, pagada: false }).lean(),
      Pedido.find({ estado: { $ne: "Cancelado" } }).select("costeo").lean()
    ]);
    const demandaInventario = new Map();
    pedidosActivos.forEach(pedido => (pedido.costeo?.items || []).forEach(item => {
      if (!item.insumoId || item.stockDescontado || money(item.stockCantidadPrevista) <= 0) return;
      const id = String(item.insumoId);
      demandaInventario.set(id, (demandaInventario.get(id) || 0) + money(item.stockCantidadPrevista));
    }));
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
      pedidosSinCostear: activos.length - conCosteo.length,
      compras: sumar(comprasPagadas, compra => money(compra.total)),
      comprasPendientesPago: sumar(comprasPendientesPago, compra => money(compra.total)),
      valorInventario: sumar(insumos, insumo => money(insumo.valorStock)),
      materialesBajos: insumos.filter(insumo => {
        const proyectado = money(insumo.stockActual) - (demandaInventario.get(String(insumo._id)) || 0);
        return (money(insumo.stockMinimo) > 0 || (demandaInventario.get(String(insumo._id)) || 0) > 0) && proyectado <= money(insumo.stockMinimo);
      }).length
    };
    res.render("finanzas", { pedidos, resumen, periodo, currency });
  } catch (error) { next(error); }
});


router.get("/compras", async (req, res, next) => {
  try {
    const [compras, insumos, proveedores, pedidosActivos] = await Promise.all([
      Compra.find().sort({ fechaCompra: -1, numero: -1 }).limit(100).lean(),
      Insumo.find().sort({ categoria: 1, nombre: 1 }).lean(),
      Proveedor.find({ activo: true }).sort({ nombre: 1 }).lean(),
      Pedido.find({ estado: { $ne: "Cancelado" } }).select("costeo").lean()
    ]);
    const demanda = new Map();
    pedidosActivos.forEach(pedido => (pedido.costeo?.items || []).forEach(item => {
      if (!item.insumoId || item.stockDescontado || money(item.stockCantidadPrevista) <= 0) return;
      const id = String(item.insumoId);
      demanda.set(id, (demanda.get(id) || 0) + money(item.stockCantidadPrevista));
    }));
    const insumosPlanificados = insumos.map(insumo => {
      const demandaPendiente = demanda.get(String(insumo._id)) || 0;
      const stockActual = money(insumo.stockActual);
      const stockMinimo = money(insumo.stockMinimo);
      const stockProyectado = stockActual - demandaPendiente;
      const objetivo = demandaPendiente + stockMinimo;
      return { ...insumo, demandaPendiente, stockProyectado, sugeridoCompra: Math.max(0, objetivo - stockActual) };
    });
    const stockBajo = insumosPlanificados.filter(insumo =>
      (insumo.stockMinimo > 0 || insumo.demandaPendiente > 0) && insumo.stockProyectado <= insumo.stockMinimo
    );
    res.render("finanzas-compras", { compras, insumos, proveedores, stockBajo, currency });
  } catch (error) { next(error); }
});

router.post("/compras", async (req, res, next) => {
  try {
    const asArray = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
    const ids = asArray(req.body.insumoId);
    const cantidades = asArray(req.body.cantidad);
    const precios = asArray(req.body.precioUnitario);
    const proveedor = String(req.body.proveedor || "").trim();
    const envio = Number(req.body.envio || 0);
    const notas = String(req.body.notas || "").trim();
    const pagada = req.body.pagada === "on";
    const fechaRaw = String(req.body.fechaCompra || "").trim();
    if (!proveedor || proveedor.length > 120 || !Number.isFinite(envio) || envio < 0 || envio > 1000000000 || notas.length > 1000) {
      req.session.toast = { type: "error", message: "Revisá proveedor, envío y notas de la compra." };
      return res.redirect("/finanzas/compras");
    }
    if (!ids.length || ids.length > 50) {
      req.session.toast = { type: "error", message: "Agregá entre 1 y 50 materiales a la compra." };
      return res.redirect("/finanzas/compras");
    }
    const fechaCompra = fechaRaw ? new Date(fechaRaw + "T00:00:00.000Z") : new Date();
    if (Number.isNaN(fechaCompra.getTime())) {
      req.session.toast = { type: "error", message: "La fecha de compra no es válida." };
      return res.redirect("/finanzas/compras");
    }
    const items = [];
    const idsNormalizados = ids.map(id => String(id || ""));
    if (new Set(idsNormalizados).size !== idsNormalizados.length) {
      req.session.toast = { type: "error", message: "No repitas un material en varias filas; agrupá su cantidad en una sola línea." };
      return res.redirect("/finanzas/compras");
    }
    for (let i = 0; i < ids.length; i++) {
      const id = String(ids[i] || "");
      const cantidad = Number(cantidades[i]);
      const precioUnitario = Number(precios[i]);
      if (!mongoose.isValidObjectId(id) || !Number.isFinite(cantidad) || cantidad <= 0 ||
          !Number.isFinite(precioUnitario) || precioUnitario < 0) {
        req.session.toast = { type: "error", message: "Cada material necesita una cantidad y un precio unitario válidos." };
        return res.redirect("/finanzas/compras");
      }
      const insumo = await Insumo.findById(id).lean();
      if (!insumo) {
        req.session.toast = { type: "error", message: "Uno de los materiales ya no existe. Actualizá la página." };
        return res.redirect("/finanzas/compras");
      }
      items.push({
        insumoId: insumo._id,
        nombre: insumo.nombre,
        cantidad,
        unidad: insumo.unidad,
        precioUnitario,
        subtotal: cantidad * precioUnitario
      });
    }
    const materialesTotal = items.reduce((sum, item) => sum + item.subtotal, 0);
    const total = materialesTotal + envio;
    if (total > 1000000000) {
      req.session.toast = { type: "error", message: "El total de la compra supera el límite permitido." };
      return res.redirect("/finanzas/compras");
    }
    for (const item of items) {
      item.envioAsignado = materialesTotal > 0 ? envio * item.subtotal / materialesTotal : envio / items.length;
      item.costoTotal = item.subtotal + item.envioAsignado;
      item.costoUnitarioPuesto = item.costoTotal / item.cantidad;
    }
    const counter = await Counter.findOneAndUpdate(
      { _id: "compras" }, { $inc: { seq: 1 } },
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: false }
    );
    const compra = await Compra.create({
      numero: counter.seq, fechaCompra, proveedor, items, materialesTotal, envio, total,
      estado: "Pendiente", pagada, notas
    });
    req.session.toast = {
      type: "success",
      message: "Compra #" + String(compra.numero).padStart(5, "0") +
        " registrada. " + (pagada ? "El pago quedó registrado." : "Quedó pendiente de pago.") +
        " Cuando llegue, marcala como recibida para actualizar el inventario."
    };
    res.redirect("/finanzas/compras");
  } catch (error) { next(error); }
});

router.post("/compras/:id/recibir", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Compra no encontrada.");
    const compra = await Compra.findById(req.params.id);
    if (!compra) return res.status(404).send("Compra no encontrada.");
    if (compra.estado === "Recibida") {
      req.session.toast = { type: "info", message: "Esta compra ya estaba marcada como recibida." };
      return res.redirect("/finanzas/compras");
    }
    const materiales = await Insumo.find({ _id: { $in: compra.items.map(item => item.insumoId) } });
    const porId = new Map(materiales.map(insumo => [String(insumo._id), insumo]));
    if (compra.items.some(item => !porId.has(String(item.insumoId)))) {
      req.session.toast = { type: "error", message: "Falta uno de los materiales de esta compra. No se modificó el inventario." };
      return res.redirect("/finanzas/compras");
    }
    for (const item of compra.items) {
      const insumo = porId.get(String(item.insumoId));
      const stockAnterior = money(insumo.stockActual);
      const valorAnterior = money(insumo.valorStock);
      insumo.stockActual = stockAnterior + item.cantidad;
      insumo.valorStock = valorAnterior + item.costoTotal;
      insumo.costoPromedio = insumo.stockActual > 0 ? insumo.valorStock / insumo.stockActual : 0;
    }
    await Promise.all(materiales.map(insumo => insumo.save()));
    compra.estado = "Recibida";
    compra.fechaRecepcion = new Date();
    await compra.save();
    req.session.toast = { type: "success", message: "Compra #" + String(compra.numero).padStart(5, "0") + " recibida. El stock y el costo promedio fueron actualizados." };
    res.redirect("/finanzas/compras");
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
      const insumoIds = asArray(req.body.itemInsumoId);
      if (nombres.length > 50) return res.status(400).send("No podés cargar más de 50 conceptos por pedido.");
      const items = [];
      for (let i = 0; i < nombres.length; i++) {
        const nombre = String(nombres[i] || "").trim();
        const cantidadRaw = cantidades[i] === undefined ? "" : String(cantidades[i]).trim();
        const precioRaw = precios[i] === undefined ? "" : String(precios[i]).trim();
        const insumoId = String(insumoIds[i] || "").trim();
        if (!nombre && !cantidadRaw && !precioRaw && !insumoId) continue;
        const cantidad = Number(cantidadRaw);
        const precioUnitario = Number(precioRaw);
        const unidad = String(unidades[i] || "").trim();
        if ((!nombre && !insumoId) || nombre.length > 160 || !Number.isFinite(cantidad) || cantidad <= 0 ||
            !Number.isFinite(precioUnitario) || precioUnitario < 0 || unidad.length > 30 ||
            (insumoId && !mongoose.isValidObjectId(insumoId))) {
          req.session.toast = { type: "error", message: "Revisá los conceptos: nombre, cantidad y precio unitario deben ser válidos." };
          return res.redirect("/finanzas/pedidos/" + pedido._id);
        }
        items.push({ insumoId: insumoId || null, nombre, cantidad, unidad, precioUnitario, subtotal: cantidad * precioUnitario });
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

    // Revertir el consumo anterior para que editar el costeo no descuente stock dos veces.
    const consumosAnteriores = (pedido.costeo?.items || []).filter(item => item.stockDescontado && item.insumoId);
    const idsInventario = [...new Set([
      ...consumosAnteriores.map(item => String(item.insumoId)),
      ...costeo.items.filter(item => item.insumoId).map(item => String(item.insumoId))
    ])];
    const materialesInventario = idsInventario.length ? await Insumo.find({ _id: { $in: idsInventario } }) : [];
    const inventarioPorId = new Map(materialesInventario.map(insumo => [String(insumo._id), insumo]));
    if (idsInventario.some(id => !inventarioPorId.has(id))) {
      req.session.toast = { type: "error", message: "No se encontró un material vinculado al inventario. No se modificó el pedido." };
      return res.redirect("/finanzas/pedidos/" + pedido._id);
    }
    const estadosStock = new Map(materialesInventario.map(insumo => [String(insumo._id), {
      insumo, cantidad: money(insumo.stockActual), valor: money(insumo.valorStock)
    }]));
    for (const item of consumosAnteriores) {
      const estado = estadosStock.get(String(item.insumoId));
      estado.cantidad += money(item.stockCantidad);
      estado.valor += money(item.stockValorDescontado);
    }
    for (const item of costeo.items) {
      if (!item.insumoId) continue;
      const estado = estadosStock.get(String(item.insumoId));
      const insumo = estado.insumo;
      if (!item.unidad) item.unidad = insumo.unidad;
      let cantidadStock;
      if (/cm(?:²|2)/i.test(item.unidad)) {
        if (!Number(insumo.anchoCm) || Number(insumo.anchoCm) <= 0) {
          req.session.toast = { type: "error", message: "El insumo " + insumo.nombre + " no tiene un ancho de rollo válido para convertir cm² a metros." };
          return res.redirect("/finanzas/pedidos/" + pedido._id);
        }
        cantidadStock = money(item.cantidad) / (Number(insumo.anchoCm) * 100);
      } else if (item.unidad.toLowerCase() === String(insumo.unidad || "").toLowerCase()) {
        cantidadStock = money(item.cantidad);
      } else {
        req.session.toast = { type: "error", message: "La unidad de " + item.nombre + " no coincide con el inventario (" + insumo.unidad + ")." };
        return res.redirect("/finanzas/pedidos/" + pedido._id);
      }
      const descontarStock = req.body.descontarStock === "on";
      if (descontarStock && estado.cantidad + 0.0000001 < cantidadStock) {
        req.session.toast = { type: "error", message: "Stock insuficiente de " + insumo.nombre + ". Disponible: " + estado.cantidad.toFixed(3) + " " + insumo.unidad + "; necesario: " + cantidadStock.toFixed(3) + " " + insumo.unidad + "." };
        return res.redirect("/finanzas/pedidos/" + pedido._id);
      }
      const costoPromedio = estado.cantidad > 0 && estado.valor > 0 ? estado.valor / estado.cantidad : money(insumo.costoPromedio || insumo.precio);
      const costoConsumido = cantidadStock * costoPromedio;
      item.nombre = item.nombre || insumo.nombre;
      item.stockDescontado = descontarStock;
      item.stockCantidadPrevista = cantidadStock;
      item.stockCantidad = descontarStock ? cantidadStock : 0;
      item.stockUnidad = insumo.unidad;
      item.stockValorDescontado = descontarStock ? costoConsumido : 0;
      item.subtotal = costoConsumido;
      item.precioUnitario = item.cantidad > 0 ? costoConsumido / item.cantidad : 0;
      if (descontarStock) {
        estado.cantidad = Math.max(0, estado.cantidad - cantidadStock);
        estado.valor = Math.max(0, estado.valor - costoConsumido);
      }
    }
    costeo.costoTotal = costeo.items.reduce((sum, item) => sum + money(item.subtotal), 0) + money(costeo.manoObra) + money(costeo.otros);
    for (const estado of estadosStock.values()) {
      estado.insumo.stockActual = estado.cantidad;
      estado.insumo.valorStock = estado.valor;
      if (estado.cantidad > 0) estado.insumo.costoPromedio = estado.valor / estado.cantidad;
    }
    pedido.costeo = costeo;
    await Promise.all([pedido.save(), ...materialesInventario.map(insumo => insumo.save())]);
    req.session.toast = { type: "success", message: "Costos del pedido #" + String(pedido.numero).padStart(5, "0") + " guardados." };
    res.redirect("/finanzas");
  } catch (error) { next(error); }
});

module.exports = router;
