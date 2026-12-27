const express = require("express");
const mongoose = require("mongoose");
const Pedido = require("../models/Pedido");
const Insumo = require("../models/Insumo");
const PreferenciasPlanificador = require("../models/PreferenciasPlanificador");
const PreferenciasCompras = require("../models/PreferenciasCompras");
const CompraRealizada = require("../models/CompraRealizada");
const feriadosArgentina = require("../utils/feriadosArgentina");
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

function obtenerFeriadosEntre(anioInicio, anioFin) {
  const feriados = new Map();
  for (let anio = anioInicio; anio <= anioFin; anio++) {
    for (const item of feriadosArgentina(anio, "Buenos Aires")) feriados.set(item.fecha, item);
  }
  return feriados;
}

function esDiaLaborable(fecha, diasLaborables, feriados) {
  const [y, m, d] = fecha.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const diaSemana = date.getUTCDay() || 7;
  return diasLaborables.includes(diaSemana) && !feriados.has(fecha);
}

function proximaCompraISO(diasCompra, diasLaborables, feriados) {
  const [y, m, d] = fechaArgentina().split("-").map(Number);
  const fecha = new Date(Date.UTC(y, m - 1, d));
  const dias = [...new Set((diasCompra || []).map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 7))];
  if (!dias.length) dias.push(3);
  for (let offset = 0; offset <= 370; offset++) {
    const candidato = new Date(fecha);
    candidato.setUTCDate(fecha.getUTCDate() + offset);
    const iso = candidato.toISOString().slice(0, 10);
    const diaSemana = candidato.getUTCDay() || 7;
    if (dias.includes(diaSemana) && esDiaLaborable(iso, diasLaborables, feriados)) return iso;
  }
  return fecha.toISOString().slice(0, 10);
}

function proximasComprasISO(diasCompra, diasLaborables, feriados, cantidad = 2) {
  const [y, m, d] = fechaArgentina().split("-").map(Number);
  const inicio = new Date(Date.UTC(y, m - 1, d));
  const dias = [...new Set((diasCompra || []).map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 7))];
  if (!dias.length) dias.push(3);
  const fechas = [];
  for (let offset = 0; offset <= 740 && fechas.length < cantidad; offset++) {
    const candidato = new Date(inicio);
    candidato.setUTCDate(inicio.getUTCDate() + offset);
    const iso = candidato.toISOString().slice(0, 10);
    const diaSemana = candidato.getUTCDay() || 7;
    if (dias.includes(diaSemana) && esDiaLaborable(iso, diasLaborables, feriados)) fechas.push(iso);
  }
  return fechas;
}

function firmaMateriales(pedido, proveedor, insumosPorId) {
  const coincideProveedor = id => {
    const nombre = String(insumosPorId.get(String(id))?.proveedor || "").trim() || "Sin proveedor";
    return nombre.toLocaleLowerCase("es") === proveedor.toLocaleLowerCase("es");
  };
  const vinilos = (pedido.vinilos || []).filter(item => coincideProveedor(item.insumoId)).map(item =>
    ([String(item.insumoId || ""), String(item.colorCategoria || ""), String(item.colorNombre || ""), ...(Number(item.cantidad || 1) !== 1 ? [String(Number(item.cantidad || 1))] : [])]).join("|")
  ).sort();
  const insumos = (pedido.insumos || []).filter(item => coincideProveedor(item.insumoId) && insumosPorId.get(String(item.insumoId))?.categoria !== "VINILO").map(item =>
    [String(item.insumoId || ""), String(Number(item.cantidad || 0)), String(item.unidad || "")].join("|")
  ).sort();
  return JSON.stringify({ vinilos, insumos });
}

function claveVinilo(item) {
  return "vinilo::" + String(item.insumoId || "") + "::" + String(item.colorCategoria || "") + "::" + String(item.colorNombre || "");
}
function claveInsumo(item) {
  return "insumo::" + String(item.insumoId || "") + "::" + String(item.unidad || "");
}
function crearCalendarioSemanal(diasCompra, diasLaborables, feriados, semanaSolicitada) {
  const hoy = fechaArgentina();
  const fechaBase = /^\d{4}-\d{2}-\d{2}$/.test(String(semanaSolicitada || "")) ? semanaSolicitada : hoy;
  const [y,m,d] = fechaBase.split("-").map(Number);
  const lunes = new Date(Date.UTC(y,m-1,d));
  lunes.setUTCDate(lunes.getUTCDate() - ((lunes.getUTCDay() || 7) - 1));
  const dias = Array.from({length:7},(_,i)=>{
    const fecha = new Date(lunes); fecha.setUTCDate(lunes.getUTCDate()+i);
    const iso = fecha.toISOString().slice(0,10);
    const feriado = feriados.get(iso) || null;
    const laborable = diasLaborables.includes(i+1) && !feriado;
    return {
      fecha:iso,
      nombre:DIAS[i],
      fechaCorta:new Intl.DateTimeFormat("es-AR",{day:"numeric",month:"short",timeZone:"UTC"}).format(new Date(iso+"T12:00:00Z")),
      esHoy:iso===hoy,
      laborable,
      compra:diasCompra.includes(i+1) && laborable,
      feriado:feriado?.nombre || "",
      tipoFeriado:feriado?.tipo || ""
    };
  });
  const moverSemana = cantidad => {
    const fecha = new Date(lunes);
    fecha.setUTCDate(fecha.getUTCDate() + cantidad * 7);
    return fecha.toISOString().slice(0, 10);
  };
  return {
    dias,
    titulo:new Intl.DateTimeFormat("es-AR",{day:"numeric",month:"long",timeZone:"UTC"}).format(new Date(dias[0].fecha+"T12:00:00Z"))+" – "+new Intl.DateTimeFormat("es-AR",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(dias[6].fecha+"T12:00:00Z")),
    anterior:moverSemana(-1),
    siguiente:moverSemana(1),
    esSemanaActual: dias.some(dia => dia.esHoy)
  };
}
function crearGrupos(pedidos, insumos, comprasRealizadas) {
  const insumosPorId = new Map(insumos.map(i=>[String(i._id),i]));
  const cubiertos = new Set();
  for (const compra of comprasRealizadas) for (const item of compra.pedidos||[]) cubiertos.add(compra.proveedor.toLocaleLowerCase("es")+"::"+String(item.pedidoId)+"::"+String(item.materialesFirma||""));
  const grupos = new Map();
  for (const pedido of pedidos) {
    const usadosVinilos = new Set();
    for (const vinilo of pedido.vinilos||[]) {
      const insumoId=String(vinilo.insumoId||""), color=String(vinilo.colorNombre||"").trim();
      if(!insumoId||!color) continue;
      const key=claveVinilo(vinilo), insumo=insumosPorId.get(insumoId);
      const proveedor=String(insumo?.proveedor||"").trim()||"Sin proveedor";
      const firmaCompleta=firmaMateriales(pedido,proveedor,insumosPorId);
      if(cubiertos.has(proveedor.toLocaleLowerCase("es")+"::"+String(pedido._id)+"::"+firmaCompleta)) continue;
      const compraKey=proveedor.toLocaleLowerCase("es")+"::"+String(pedido._id)+"::"+key;
      if(cubiertos.has(compraKey)||usadosVinilos.has(key)) continue;
      usadosVinilos.add(key);
      const grupo=grupos.get(proveedor)||{proveedor,materiales:new Map(),pedidos:new Map(),urgente:false,fechaEntregaMasProxima:null,costoMateriales:0};
      grupo.pedidos.set(String(pedido._id),{pedidoId:pedido._id,numero:pedido.numero,nombre:pedido.nombre});
      if(pedido.prioridad==="Alta") grupo.urgente=true;
      if(pedido.entregaEstimada){const entrega=new Date(pedido.entregaEstimada).toISOString().slice(0,10);if(!grupo.fechaEntregaMasProxima||entrega<grupo.fechaEntregaMasProxima)grupo.fechaEntregaMasProxima=entrega;}
      const material=grupo.materiales.get(key)||{key,insumoId,insumo:insumo?.nombre||vinilo.insumoNombre||"Insumo eliminado",color,unidad:"m",cantidad:0,precioUnidad:moneda(insumo?.precio),urlProveedor:insumo?.urlProveedor||"",pedidos:new Map()};
      material.cantidad+=moneda(vinilo.cantidad || 1); material.pedidos.set(String(pedido._id),{pedidoId:pedido._id,numero:pedido.numero,nombre:pedido.nombre}); grupo.materiales.set(key,material); grupos.set(proveedor,grupo);
    }
    for(const componente of pedido.insumos||[]){
      const insumoId=String(componente.insumoId||""),cantidad=moneda(componente.cantidad);
      if(!insumoId||cantidad<=0) continue;
      const insumo=insumosPorId.get(insumoId);
      if(insumo?.categoria==="VINILO") continue;
      const proveedor=String(insumo?.proveedor||"").trim()||"Sin proveedor",key=claveInsumo(componente);
      const firmaCompleta=firmaMateriales(pedido,proveedor,insumosPorId);
      if(cubiertos.has(proveedor.toLocaleLowerCase("es")+"::"+String(pedido._id)+"::"+firmaCompleta)||cubiertos.has(proveedor.toLocaleLowerCase("es")+"::"+String(pedido._id)+"::"+key)) continue;
      const grupo=grupos.get(proveedor)||{proveedor,materiales:new Map(),pedidos:new Map(),urgente:false,fechaEntregaMasProxima:null,costoMateriales:0};
      grupo.pedidos.set(String(pedido._id),{pedidoId:pedido._id,numero:pedido.numero,nombre:pedido.nombre});
      if(pedido.prioridad==="Alta")grupo.urgente=true;
      if(pedido.entregaEstimada){const entrega=new Date(pedido.entregaEstimada).toISOString().slice(0,10);if(!grupo.fechaEntregaMasProxima||entrega<grupo.fechaEntregaMasProxima)grupo.fechaEntregaMasProxima=entrega;}
      const material=grupo.materiales.get(key)||{key,insumoId,insumo:insumo?.nombre||componente.nombre||"Insumo eliminado",color:"—",unidad:componente.unidad||"unidad",cantidad:0,precioUnidad:moneda(insumo?.precio),urlProveedor:insumo?.urlProveedor||"",pedidos:new Map()};
      material.cantidad+=cantidad;material.pedidos.set(String(pedido._id),{pedidoId:pedido._id,numero:pedido.numero,nombre:pedido.nombre});grupo.materiales.set(key,material);grupos.set(proveedor,grupo);
    }
  }
  return [...grupos.values()].filter(g=>g.materiales.size).map(g=>{
    const materiales=[...g.materiales.values()].sort((a,b)=>a.insumo.localeCompare(b.insumo,"es")||a.color.localeCompare(b.color,"es")).map(item=>({...item,pedidos:[...item.pedidos.values()]}));
    g.materiales=materiales;g.cantidadPedidos=new Set(materiales.flatMap(item=>item.pedidos.map(p=>String(p.pedidoId)))).size;
    g.costoMateriales=materiales.reduce((sum,item)=>sum+item.cantidad*item.precioUnidad,0);return g;
  }).sort((a,b)=>Number(b.urgente)-Number(a.urgente)||a.proveedor.localeCompare(b.proveedor,"es"));
}
async function obtenerPlan(userId, semanaSolicitada = "") {
  const [pedidos, insumos, comprasRealizadas, preferencias, planificador] = await Promise.all([
    Pedido.find({ archivadoEn: null, estado: "Esperando Insumo" }).lean(),
    Insumo.find().select("nombre proveedor precio urlProveedor categoria").lean(),
    CompraRealizada.find({ userId }).lean(),
    PreferenciasCompras.findOne({ userId }).lean(),
    PreferenciasPlanificador.findOne({ userId }).lean()
  ]);
  const diasCompra = Array.isArray(planificador?.diasCompra) && planificador.diasCompra.length
    ? planificador.diasCompra.map(Number) : [Number(planificador?.diaCompra || 3)];
  const diasLaborables = Array.isArray(planificador?.diasLaborables) && planificador.diasLaborables.length ? planificador.diasLaborables.map(Number) : [1,2,3,4,5];
  const [anioActual] = fechaArgentina().split("-").map(Number);
  const feriados = obtenerFeriadosEntre(anioActual, anioActual + 2);
  const proximasCompras = proximasComprasISO(diasCompra, diasLaborables, feriados, 2);
  const siguienteCompra = proximasCompras[0] || proximaCompraISO(diasCompra, diasLaborables, feriados);
  const hoy = fechaArgentina();
  const fechaProgramada = proximasCompras.includes(preferencias?.fechaCompraProgramada)
    ? preferencias.fechaCompraProgramada : siguienteCompra;
  const calendario = crearCalendarioSemanal(diasCompra, diasLaborables, feriados, semanaSolicitada);
  const grupos = crearGrupos(pedidos, insumos, comprasRealizadas);
  for (const grupo of grupos) {
    if (grupo.fechaEntregaMasProxima && grupo.fechaEntregaMasProxima <= siguienteCompra) grupo.urgente = true;
    grupo.envio = moneda((preferencias?.envios || []).find(x => x.proveedor.toLocaleLowerCase("es") === grupo.proveedor.toLocaleLowerCase("es"))?.costo);
    grupo.totalEstimado = grupo.costoMateriales + grupo.envio;
  }
  return { grupos, diasCompra, diasLaborables, siguienteCompra, proximasCompras, fechaProgramada, hoy, preferencias, calendario };
}

router.get("/", async (req, res, next) => {
  try {
    const [plan, registrosCompras] = await Promise.all([
      obtenerPlan(req.session.user.id, req.query.semana),
      CompraRealizada.find({ userId: req.session.user.id }).sort({ fechaCompra: -1, _id: -1 }).limit(100).lean()
    ]);
    res.render("compras", { ...plan, dias: DIAS, registrosCompras });
  } catch (error) { next(error); }
});

router.post("/recargar", async (req, res, next) => {
  try {
    // Recalcular desde cero el abastecimiento usando únicamente pedidos activos
    // que continúan en Esperando Insumo y las compras que siguen registradas.
    const { grupos } = await obtenerPlan(req.session.user.id);
    const pedidosPendientes = new Set(
      grupos.flatMap(grupo => grupo.materiales.flatMap(material => material.pedidos.map(pedido => String(pedido.pedidoId))))
    ).size;
    const materialesPendientes = grupos.reduce((total, grupo) => total + grupo.materiales.length, 0);
    return res.json({
      ok: true,
      pedidosPendientes,
      materialesPendientes,
      message: materialesPendientes
        ? "Abastecimiento reconstruido: " + materialesPendientes + " materiales de " + pedidosPendientes + " pedidos pendientes."
        : "Abastecimiento revisado. No hay materiales pendientes para comprar."
    });
  } catch (error) { next(error); }
});

router.post("/actualizar", async (req, res, next) => {
  try {
    const { grupos } = await obtenerPlan(req.session.user.id);
    const cantidadPedidos = new Set(grupos.flatMap(grupo => grupo.materiales.flatMap(material => material.pedidos.map(pedido => String(pedido.pedidoId))))).size;
    const cantidadMateriales = grupos.reduce((total, grupo) => total + grupo.materiales.length, 0);
    req.session.toast = {
      type: "success",
      message: cantidadMateriales
        ? "Abastecimiento actualizado: " + cantidadMateriales + " materiales de " + cantidadPedidos + " pedidos activos revisados."
        : "Abastecimiento actualizado. No hay materiales pendientes para comprar."
    };
    return res.redirect("/compras");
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

router.post("/fecha-programada", async (req, res, next) => {
  try {
    const fecha = String(req.body.fechaProgramada || "").trim();
    const hoy = fechaArgentina();
    const partes = fecha.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const fechaNormalizada = partes
      ? new Date(Date.UTC(Number(partes[1]), Number(partes[2]) - 1, Number(partes[3]))).toISOString().slice(0, 10)
      : "";
    if (!partes || fechaNormalizada !== fecha || fecha < hoy) {
      req.session.toast = { type: "error", message: "Seleccioná una fecha válida, desde hoy en adelante." };
      return res.redirect("/compras");
    }
    await PreferenciasCompras.findOneAndUpdate(
      { userId: req.session.user.id },
      { $set: { fechaCompraProgramada: fecha } },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );
    req.session.toast = { type: "success", message: "Fecha de compra actualizada para todos los proveedores." };
    return res.redirect("/compras");
  } catch (error) { next(error); }
});

router.post("/envio", async (req, res, next) => {
  try {
    const proveedor = String(req.body.proveedor || "").trim().slice(0, 120);
    const costo = Number(req.body.costoEnvio);
    if (!proveedor || !Number.isFinite(costo) || costo < 0 || costo > 100000000) {
      const message = "Ingresá un costo de envío válido.";
      if (req.get("X-Requested-With") === "XMLHttpRequest") return res.status(400).json({ ok: false, message });
      req.session.toast = { type: "error", message };
      return res.redirect("/compras");
    }
    const preferencias = await PreferenciasCompras.findOne({ userId: req.session.user.id }) || new PreferenciasCompras({ userId: req.session.user.id });
    const envios = (preferencias.envios || []).filter(item => item.proveedor.toLocaleLowerCase("es") !== proveedor.toLocaleLowerCase("es"));
    envios.push({ proveedor, costo });
    preferencias.envios = envios;
    await preferencias.save();
    const message = "Costo de envío guardado para " + proveedor + ".";
    if (req.get("X-Requested-With") === "XMLHttpRequest") return res.json({ ok: true, message, proveedor, costo });
    req.session.toast = { type: "success", message };
    res.redirect("/compras");
  } catch (error) { next(error); }
});

router.post("/marcar", async (req, res, next) => {
  try {
    const proveedor = String(req.body.proveedor || "").trim();
    if (!proveedor) return res.redirect("/compras");
    const plan = await obtenerPlan(req.session.user.id);
    const grupo = plan.grupos.find(item => item.proveedor.toLocaleLowerCase("es") === proveedor.toLocaleLowerCase("es"));
    const raw = req.body.materialesSeleccionados === undefined ? [] : (Array.isArray(req.body.materialesSeleccionados) ? req.body.materialesSeleccionados : [req.body.materialesSeleccionados]);
    const seleccionados = new Set(raw.map(String));
    const materialesElegidos = (grupo?.materiales || []).filter(item => seleccionados.has(item.key));
    if (!grupo || !materialesElegidos.length) {
      req.session.toast = { type: "error", message: "Seleccioná al menos un insumo para registrar la compra." };
      return res.redirect("/compras");
    }
    const pedidosElegidos = [];
    for (const material of materialesElegidos) for (const pedido of material.pedidos) pedidosElegidos.push({ pedidoId: pedido.pedidoId, materialesFirma: material.key });
    const materialesRegistro = materialesElegidos.map(material => ({
      key: material.key,
      insumo: material.insumo,
      color: material.color,
      cantidad: material.cantidad,
      unidad: material.unidad,
      precioUnidad: material.precioUnidad,
      subtotal: material.cantidad * material.precioUnidad,
      pedidos: material.pedidos.map(pedido => ({ pedidoId: pedido.pedidoId, numero: pedido.numero, nombre: pedido.nombre }))
    }));
    const costoMateriales = materialesRegistro.reduce((total, material) => total + material.subtotal, 0);
    const costoEnvio = moneda(grupo.envio);
    const fechasDisponibles = plan.proximasCompras || [plan.siguienteCompra];
    const fechaSolicitada = String(req.body.fechaProgramada || plan.fechaProgramada);
    const fechaProgramada = fechasDisponibles.includes(fechaSolicitada) ? fechaSolicitada : plan.fechaProgramada;
    await PreferenciasCompras.findOneAndUpdate(
      { userId: req.session.user.id },
      { $set: { fechaCompraProgramada: fechaProgramada } },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );
    await CompraRealizada.create({
      userId: new mongoose.Types.ObjectId(req.session.user.id),
      proveedor: grupo.proveedor,
      fechaCompra: new Date(),
      fechaProgramada,
      pedidos: pedidosElegidos,
      materiales: materialesRegistro,
      costoMateriales,
      costoEnvio,
      total: costoMateriales + costoEnvio
    });
    const message = "Compra registrada para " + materialesElegidos.length + " insumos de " + grupo.proveedor + ".";
    if (req.get("X-Requested-With") === "XMLHttpRequest") return res.json({ ok: true, message });
    req.session.toast = { type: "success", message };
    return res.redirect("/compras");
  } catch (error) { next(error); }
});

router.post("/:id/recepcion", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ ok: false, message: "Registro de compra inválido." });
    }
    const recibido = ["true", "1", "on"].includes(String(req.body.recibido || "").toLowerCase());
    const compraAnterior = await CompraRealizada.findOne({
      _id: req.params.id,
      userId: req.session.user.id
    }).lean();
    if (!compraAnterior) return res.status(404).json({ ok: false, message: "No se encontró el registro de compra." });

    const compra = await CompraRealizada.findOneAndUpdate(
      { _id: req.params.id, userId: req.session.user.id },
      { $set: { recibidoEn: recibido ? new Date() : null } },
      { returnDocument: "after" }
    ).lean();
    if (!compra) return res.status(404).json({ ok: false, message: "No se encontró el registro de compra." });

    let pedidosActualizados = 0;
    // Al confirmar la recepción, liberar únicamente los pedidos vinculados que
    // todavía esperan insumos. Desmarcar la recepción no revierte su producción.
    if (recibido && !compraAnterior.recibidoEn) {
      const pedidoIds = [...new Set((compra.pedidos || []).map(item => String(item.pedidoId)).filter(mongoose.isValidObjectId))];
      if (pedidoIds.length) {
        const resultado = await Pedido.updateMany(
          { _id: { $in: pedidoIds }, archivadoEn: null, estado: "Esperando Insumo" },
          { $set: { estado: "En curso", estadoFinalizadoEn: null } }
        );
        pedidosActualizados = resultado.modifiedCount || resultado.nModified || 0;
      }
    }

    const fecha = compra.recibidoEn
      ? new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Argentina/Buenos_Aires" }).format(compra.recibidoEn)
      : "";
    const message = recibido
      ? (pedidosActualizados
        ? "Recepción confirmada. " + pedidosActualizados + " pedidos pasaron a En curso."
        : "Recepción confirmada. No había pedidos vinculados esperando insumos.")
      : "Confirmación de recepción desmarcada.";
    return res.json({ ok: true, recibido: Boolean(compra.recibidoEn), fecha, pedidosActualizados, message });
  } catch (error) { next(error); }
});

router.post("/eliminar-registros", async (req, res, next) => {
  try {
    const raw = req.body.registrosSeleccionados === undefined
      ? []
      : (Array.isArray(req.body.registrosSeleccionados) ? req.body.registrosSeleccionados : [req.body.registrosSeleccionados]);
    const ids = [...new Set(raw.map(String).filter(id => mongoose.Types.ObjectId.isValid(id)))];
    if (!ids.length) {
      req.session.toast = { type: "error", message: "Seleccioná al menos un registro para eliminar." };
      return res.redirect("/compras");
    }
    const userId = new mongoose.Types.ObjectId(req.session.user.id);
    const registros = await CompraRealizada.find({
      _id: { $in: ids },
      userId
    }).select("_id recibidoEn pedidos").lean();

    const resultado = await CompraRealizada.deleteMany({
      _id: { $in: registros.map(registro => registro._id) },
      userId
    });

    // Si se elimina una compra recibida, devolver a Esperando Insumo solo los
    // pedidos activos que esa recepción había liberado y que siguen En curso.
    // Entregados, cancelados y pedidos que avanzaron a otro estado no se tocan.
    const pedidosRecibidos = [...new Set(
      registros
        .filter(registro => registro.recibidoEn)
        .flatMap(registro => (registro.pedidos || []).map(item => String(item.pedidoId)))
        .filter(mongoose.isValidObjectId)
    )];
    let pedidosRevertidos = 0;
    if (pedidosRecibidos.length) {
      const actualizacion = await Pedido.updateMany(
        {
          _id: { $in: pedidosRecibidos },
          archivadoEn: null,
          estado: "En curso"
        },
        { $set: { estado: "Esperando Insumo", estadoFinalizadoEn: null } }
      );
      pedidosRevertidos = actualizacion.modifiedCount || actualizacion.nModified || 0;
    }

    const message = resultado.deletedCount === 1
      ? "Se eliminó 1 registro de compra. Sus insumos volvieron al abastecimiento." + (pedidosRevertidos ? " " + pedidosRevertidos + " pedidos volvieron a Esperando Insumo." : "")
      : "Se eliminaron " + resultado.deletedCount + " registros de compra. Sus insumos volvieron al abastecimiento." + (pedidosRevertidos ? " " + pedidosRevertidos + " pedidos volvieron a Esperando Insumo." : "");
    if (req.get("X-Requested-With") === "XMLHttpRequest") {
      return res.json({ ok: true, message, pedidosRevertidos });
    }
    req.session.toast = { type: "success", message };
    return res.redirect("/compras");
  } catch (error) { next(error); }
});

module.exports = router;
