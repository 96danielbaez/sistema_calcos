const express = require("express");
const mongoose = require("mongoose");
const Pedido = require("../models/Pedido");
const Insumo = require("../models/Insumo");
const PreferenciasPlanificador = require("../models/PreferenciasPlanificador");
const PreferenciasCompras = require("../models/PreferenciasCompras");
const CompraRealizada = require("../models/CompraRealizada");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();
router.use(requireAuth);

const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const moneda = value => Number.isFinite(Number(value)) ? Number(value) : 0;

function fechaArgentina() {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const data = Object.fromEntries(partes.map(p => [p.type, p.value]));
  return `${data.year}-${data.month}-${data.day}`;
}

function proximaCompraISO(diasCompra) {
  const hoy = fechaArgentina();
  const [y, m, d] = hoy.split("-").map(Number);
  const fechaBase = new Date(Date.UTC(y, m - 1, d));
  const dias = [...new Set((diasCompra || []).map(Number).filter(d => Number.isInteger(d) && d >= 1 && d <= 7))];
  if (!dias.length) dias.push(3);
  const opciones = dias.map(dia => {
    const fecha = new Date(fechaBase);
    const diaActual = fecha.getUTCDay() || 7;
    fecha.setUTCDate(fecha.getUTCDate() + ((dia - diaActual + 7) % 7));
    return fecha.toISOString().slice(0, 10);
  });
  return opciones.sort()[0];
}

function firmaMateriales(pedido, proveedor, insumosPorId) {
  const coincideProveedor = id => {
    const nombre = String(insumosPorId.get(String(id))?.proveedor || "").trim() || "Sin proveedor";
    return nombre.toLocaleLowerCase("es") === proveedor.toLocaleLowerCase("es");
  };
  const vinilos = (pedido.vinilos || []).filter(item => coincideProveedor(item.insumoId)).map(item =>
    [String(item.insumoId || ""), String(item.colorCategoria || ""), String(item.colorNombre || "")].join("|")
  ).sort();
  const insumos = (pedido.insumos || []).filter(item => coincideProveedor(item.insumoId)).map(item =>
    [String(item.insumoId || ""), String(Number(item.cantidad || 0)), String(item.unidad || "")].join("|")
  ).sort();
  return JSON.stringify({ vinilos, insumos });
}

function crearGrupos(pedidos, insumos, comprasRealizadas) {
  const insumosPorId = new Map(insumos.map(i => [String(i._id), i]));
  const comprasCubiertas = new Set();
  for (const compra of comprasRealizadas) {
    for (const item of compra.pedidos || []) {
      comprasCubiertas.add(`${compra.proveedor.toLocaleLowerCase("es")}::${String(item.pedidoId)}::${String(item.materialesFirma || "")}`);
    }
  }

  const grupos = new Map();
  for (const pedido of pedidos) {
    const ensureGroup = proveedor => {
      const materialesFirma = firmaMateriales(pedido, proveedor, insumosPorId);
      const pedidoKey = `${proveedor.toLocaleLowerCase("es")}::${String(pedido._id)}::${materialesFirma}`;
      if (comprasCubiertas.has(pedidoKey)) return null;
      const grupo = grupos.get(proveedor) || {
        proveedor, materiales: new Map(), pedidos: new Map(), urgente: false,
        fechaEntregaMasProxima: null, costoMateriales: 0
      };
      grupo.pedidos.set(String(pedido._id), {
        pedidoId: pedido._id,
        materialesFirma
      });
      if (pedido.prioridad === "Alta") grupo.urgente = true;
      if (pedido.entregaEstimada) {
        const entrega = new Date(pedido.entregaEstimada).toISOString().slice(0, 10);
        if (!grupo.fechaEntregaMasProxima || entrega < grupo.fechaEntregaMasProxima) grupo.fechaEntregaMasProxima = entrega;
      }
      grupos.set(proveedor, grupo);
      return grupo;
    };

    const usadosVinilos = new Set();
    for (const vinilo of pedido.vinilos || []) {
      const insumoId = String(vinilo.insumoId || "");
      const color = String(vinilo.colorNombre || "").trim();
      if (!insumoId || !color) continue;
      const key = insumoId + "::" + String(vinilo.colorCategoria || "") + "::" + color;
      if (usadosVinilos.has(key)) continue;
      usadosVinilos.add(key);
      const insumo = insumosPorId.get(insumoId);
      const proveedor = String(insumo?.proveedor || "").trim() || "Sin proveedor";
      const grupo = ensureGroup(proveedor);
      if (!grupo) continue;
      const materialKey = key + "::vinilo";
      const material = grupo.materiales.get(materialKey) || {
        insumoId, insumo: insumo?.nombre || vinilo.insumoNombre || "Insumo eliminado",
        color, unidad: "m", cantidad: 0, precioUnidad: moneda(insumo?.precio),
        urlProveedor: insumo?.urlProveedor || ""
      };
      material.cantidad += 1;
      grupo.materiales.set(materialKey, material);
    }

    for (const componente of pedido.insumos || []) {
      const insumoId = String(componente.insumoId || "");
      const cantidad = moneda(componente.cantidad);
      if (!insumoId || cantidad <= 0) continue;
      const insumo = insumosPorId.get(insumoId);
      const proveedor = String(insumo?.proveedor || "").trim() || "Sin proveedor";
      const grupo = ensureGroup(proveedor);
      if (!grupo) continue;
      const materialKey = insumoId + "::paquete";
      const material = grupo.materiales.get(materialKey) || {
        insumoId, insumo: insumo?.nombre || componente.nombre || "Insumo eliminado",
        color: "—", unidad: componente.unidad || "unidad", cantidad: 0,
        precioUnidad: moneda(insumo?.precio), urlProveedor: insumo?.urlProveedor || ""
      };
      material.cantidad += cantidad;
      grupo.materiales.set(materialKey, material);
    }
  }

  return [...grupos.values()].filter(grupo => grupo.materiales.size).map(grupo => {
    const materiales = [...grupo.materiales.values()].sort((a,b) =>
      a.insumo.localeCompare(b.insumo, "es") || a.color.localeCompare(b.color, "es")
    );
    grupo.materiales = materiales;
    grupo.cantidadPedidos = grupo.pedidos.size;
    grupo.costoMateriales = materiales.reduce((sum, item) => sum + item.cantidad * item.precioUnidad, 0);
    return grupo;
  }).sort((a,b) => Number(b.urgente) - Number(a.urgente) || a.proveedor.localeCompare(b.proveedor, "es"));
}

async function obtenerPlan(userId) {
  const [pedidos, insumos, comprasRealizadas, preferencias, planificador] = await Promise.all([
    Pedido.find({ archivadoEn: null, estado: { $nin: ["Entregado", "Cancelado"] } }).lean(),
    Insumo.find().select("nombre proveedor precio urlProveedor").lean(),
    CompraRealizada.find({ userId }).lean(),
    PreferenciasCompras.findOne({ userId }).lean(),
    PreferenciasPlanificador.findOne({ userId }).lean()
  ]);
  const diasCompra = Array.isArray(planificador?.diasCompra) && planificador.diasCompra.length
    ? planificador.diasCompra.map(Number) : [Number(planificador?.diaCompra || 3)];
  const siguienteCompra = proximaCompraISO(diasCompra);
  const grupos = crearGrupos(pedidos, insumos, comprasRealizadas);
  for (const grupo of grupos) {
    if (grupo.fechaEntregaMasProxima && grupo.fechaEntregaMasProxima <= siguienteCompra) grupo.urgente = true;
    grupo.envio = moneda((preferencias?.envios || []).find(x => x.proveedor.toLocaleLowerCase("es") === grupo.proveedor.toLocaleLowerCase("es"))?.costo);
    grupo.totalEstimado = grupo.costoMateriales + grupo.envio;
  }
  return { grupos, diasCompra, siguienteCompra, preferencias };
}

router.get("/", async (req, res, next) => {
  try {
    const plan = await obtenerPlan(req.session.user.id);
    res.render("compras", { ...plan, dias: DIAS });
  } catch (error) { next(error); }
});

router.post("/configuracion", async (req, res, next) => {
  try {
    const rawDias = req.body.diasCompra === undefined ? [] : (Array.isArray(req.body.diasCompra) ? req.body.diasCompra : [req.body.diasCompra]);
    const diasCompra = [...new Set(rawDias.map(Number))].sort((a, b) => a - b);
    if (!diasCompra.length || diasCompra.some(dia => !Number.isInteger(dia) || dia < 1 || dia > 7)) {
      req.session.toast = { type: "error", message: "Seleccioná al menos un día de compra válido." };
      return res.redirect("/compras");
    }
    await PreferenciasPlanificador.findOneAndUpdate(
      { userId: req.session.user.id },
      { $set: { diaCompra: diasCompra[0], diasCompra } },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );
    req.session.toast = { type: "success", message: "Días habituales de compra actualizados." };
    res.redirect("/compras");
  } catch (error) { next(error); }
});

router.post("/envio", async (req, res, next) => {
  try {
    const proveedor = String(req.body.proveedor || "").trim().slice(0, 120);
    const costo = Number(req.body.costoEnvio);
    if (!proveedor || !Number.isFinite(costo) || costo < 0 || costo > 100000000) {
      req.session.toast = { type: "error", message: "Ingresá un costo de envío válido." };
      return res.redirect("/compras");
    }
    const preferencias = await PreferenciasCompras.findOne({ userId: req.session.user.id }) || new PreferenciasCompras({ userId: req.session.user.id });
    const envios = (preferencias.envios || []).filter(item => item.proveedor.toLocaleLowerCase("es") !== proveedor.toLocaleLowerCase("es"));
    envios.push({ proveedor, costo });
    preferencias.envios = envios;
    await preferencias.save();
    req.session.toast = { type: "success", message: "Costo de envío guardado para " + proveedor + "." };
    res.redirect("/compras");
  } catch (error) { next(error); }
});

router.post("/marcar", async (req, res, next) => {
  try {
    const proveedor = String(req.body.proveedor || "").trim();
    if (!proveedor) return res.redirect("/compras");
    const plan = await obtenerPlan(req.session.user.id);
    const grupo = plan.grupos.find(item => item.proveedor.toLocaleLowerCase("es") === proveedor.toLocaleLowerCase("es"));
    if (!grupo || !grupo.pedidos.size) {
      req.session.toast = { type: "error", message: "No hay materiales pendientes para registrar en este proveedor." };
      return res.redirect("/compras");
    }
    await CompraRealizada.create({
      userId: new mongoose.Types.ObjectId(req.session.user.id),
      proveedor: grupo.proveedor,
      fechaCompra: new Date(),
      pedidos: [...grupo.pedidos.values()]
    });
    req.session.toast = { type: "success", message: "Compra de " + grupo.proveedor + " registrada. Los pedidos incluidos ya no aparecerán como faltantes." };
    res.redirect("/compras");
  } catch (error) { next(error); }
});

module.exports = router;
