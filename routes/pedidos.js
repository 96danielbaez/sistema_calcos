const express = require("express");
const mongoose = require("mongoose");
const Pedido = require("../models/Pedido");
const ActivityLog = require("../models/ActivityLog");
const Insumo = require("../models/Insumo");
const Counter = require("../models/Counter");
const Paquete = require("../models/Paquete");
const PreferenciasColores = require("../models/PreferenciasColores");
const PreferenciasPlanificador = require("../models/PreferenciasPlanificador");
const feriadosArgentina = require("../utils/feriadosArgentina");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();
const ESTADOS = ["Pendiente", "Esperando Insumo", "En curso", "Por entregar", "Entregado", "Cancelado"];
const ESTADOS_PAGO = ["No abonado", "Seña", "Abonado"];
const MEDIOS_PAGO = ["Efectivo", "Transferencia"];
const PRIORIDADES = ["Normal", "Alta"];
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

function prioridadCalculada(pedido) {
  return pedido.prioridad === "Alta" || pedido.prioridad === "Urgente" ? "Alta" : "Normal";
}

function etiquetaEntrega(pedido, hoy) {
  const dias = diferenciaDias(pedido.entregaEstimada, hoy);
  if (dias === null) return "Sin fecha";
  if (dias < 0) return `Atrasado ${Math.abs(dias)} d`;
  if (dias === 0) return "Entrega hoy";
  if (dias === 1) return "Entrega mañana";
  return `En ${dias} días`;
}

async function catalogosVinilos(req) {
  const [vinilos, preferencias] = await Promise.all([
    Insumo.find({ categoria: "VINILO" }).sort({ nombre: 1 }).lean(),
    PreferenciasColores.findOne({ userId: req.session.user.id }).lean()
  ]);
  return { vinilos, colores: preferencias?.colores || [] };
}

function parsearVinilos(body) {
  try {
    const value = JSON.parse(String(body.vinilosJson || "[]"));
    if (!Array.isArray(value) || value.length > 30) return null;
    return value.map((item) => ({
      insumoId: String(item?.insumoId || ""),
      colorNombre: String(item?.colorNombre || "").trim(),
      colorCategoria: String(item?.colorCategoria || "").trim(),
      colorHex: String(item?.colorHex || "").toUpperCase(),
      cantidad: Number(item?.cantidad || 1),
      paqueteItemIndex: item?.paqueteItemIndex !== null && item?.paqueteItemIndex !== undefined && Number.isInteger(Number(item.paqueteItemIndex)) ? Number(item.paqueteItemIndex) : null,
      paqueteMetroIndex: item?.paqueteMetroIndex !== null && item?.paqueteMetroIndex !== undefined && Number.isInteger(Number(item.paqueteMetroIndex)) ? Number(item.paqueteMetroIndex) : null
    }));
  } catch { return null; }
}

function parsearInsumosPersonalizados(body) {
  try {
    const value = JSON.parse(String(body.insumosPersonalizadosJson || "[]"));
    if (!Array.isArray(value) || value.length > 100) return null;
    return value.map(item => ({
      insumoId: String(item?.insumoId || ""),
      cantidad: Number(item?.cantidad)
    }));
  } catch { return null; }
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
    whatsapp: String(body.whatsapp || "").trim(),
    instagram: String(body.instagram || "").trim(),
    correo: String(body.correo || "").trim().toLowerCase(),
    otroContacto: String(body.otroContacto || "").trim(),
    informacionAdicional: String(body.informacionAdicional || "").trim(),
    paqueteNombre: String(body.paqueteNombre || "").trim(),
    vinilos: parsearVinilos(body),
    medioPago: body.medioPago,
    estado,
    estadoPago,
    prioridad: PRIORIDADES.includes(body.prioridad) ? body.prioridad : (["Urgente", "Alta"].includes(body.prioridad) ? "Alta" : "Normal"),
    precio: precioIngresado,
    montoAbonado
  };
}

function validar(datos) {
  if (!Array.isArray(datos.vinilos)) return "La selección de vinilos no es válida.";
  if (datos.vinilos.some((item) => !mongoose.isValidObjectId(item.insumoId) || !item.colorNombre || !/^#[0-9A-F]{6}$/.test(item.colorHex) || !Number.isFinite(item.cantidad) || item.cantidad <= 0)) return "Elegí un vinilo, un color y una cantidad válida para cada fila.";
  if (!datos.fechaPedido || Number.isNaN(new Date(datos.fechaPedido).getTime())) return "Ingresá una fecha de pedido válida.";
  if (datos.entregaEstimada && Number.isNaN(new Date(datos.entregaEstimada).getTime())) return "Ingresá una fecha de entrega válida.";
  if (datos.entregaEstimada && new Date(datos.entregaEstimada) < new Date(datos.fechaPedido)) return "La entrega estimada no puede ser anterior a la fecha del pedido.";
  if (datos.descripcion.length > 3000) return "El detalle del trabajo no puede superar los 3000 caracteres.";
  if (!datos.nombre || datos.nombre.length > 120) return "El nombre es obligatorio y no puede superar los 120 caracteres.";
  if (datos.whatsapp.length > 40) return "El WhatsApp no puede superar los 40 caracteres.";
  if (datos.instagram.length > 60) return "El usuario de Instagram no puede superar los 60 caracteres.";
  if (datos.correo.length > 254 || (datos.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos.correo))) return "Ingresá un correo electrónico válido.";
  if (datos.otroContacto.length > 254) return "El otro contacto no puede superar los 254 caracteres.";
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
    whatsapp: pedido.whatsapp || pedido.contacto || "",
    instagram: pedido.instagram || "",
    correo: pedido.correo || "",
    otroContacto: pedido.otroContacto || "",
    informacionAdicional: pedido.informacionAdicional || "",
    medioPago: pedido.medioPago || "Efectivo",
    estado: pedido.estado === "Abonado" ? "Pendiente" : pedido.estado === "Terminado" ? "Por entregar" : (pedido.estado || "Pendiente"),
    estadoPago: pedido.estadoPago || (pedido.estado === "Abonado" || (Number(pedido.precio || 0) > 0 && Number(pedido.montoAbonado || 0) >= Number(pedido.precio || 0)) ? "Abonado" : Number(pedido.montoAbonado || 0) > 0 ? "Seña" : "No abonado"),
    prioridad: pedido.prioridad === "Alta" || pedido.prioridad === "Urgente" ? "Alta" : "Normal",
    precio: pedido.precio ?? "",
    montoAbonado: (pedido.estadoPago === "Abonado" || pedido.estado === "Abonado") ? (pedido.precio ?? 0) : (pedido.montoAbonado ?? 0),
    vinilos: Array.isArray(pedido.vinilos) ? pedido.vinilos.filter(Boolean).map((item) => ({ insumoId: String(item.insumoId || ""), insumoNombre: item.insumoNombre || "", cantidad: Number(item.cantidad || 1), colorNombre: item.colorNombre || "", colorCategoria: item.colorCategoria || "", colorHex: item.colorHex || "#000000" })) : []
  };
}

function prepararPedido(pedido, hoy) {
  const estadoPedido = pedido.estado === "Abonado" ? "Pendiente" : pedido.estado === "Terminado" ? "Por entregar" : pedido.estado;
  const precio = Number(pedido.precio || 0);
  const abonado = pedido.estadoPago === "Abonado" || pedido.estado === "Abonado" ? precio : Number(pedido.montoAbonado || 0);
  const dias = diferenciaDias(pedido.entregaEstimada, hoy);
  const activo = !["Entregado", "Cancelado"].includes(estadoPedido);
  return {
    ...pedido,
    estado: estadoPedido,
    prioridadCalculada: prioridadCalculada(pedido),
    etiquetaEntrega: etiquetaEntrega(pedido, hoy),
    atrasado: activo && dias !== null && dias < 0,
    diasEntrega: dias,
    montoAbonado: abonado,
    estadoPago: pedido.estadoPago || (pedido.estado === "Abonado" || (precio > 0 && abonado >= precio) ? "Abonado" : abonado > 0 ? "Seña" : "No abonado"),
    saldoPendiente: Math.max(0, precio - abonado),
    etiquetaPago: abonado <= 0 ? "No abonado" : abonado >= precio ? "Abonado" : "Seña"
  };
}


const DIAS_AGENDA = ["", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

function fechaAgendaValida(key) {
  const date = new Date(key + "T00:00:00.000Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === key;
}
function fechaAgendaDesdeClave(key) { return new Date(key + "T00:00:00.000Z"); }
function sumarDiasAgenda(key, amount) {
  const date = fechaAgendaDesdeClave(key);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}
function numeroDiaAgenda(key) {
  const day = fechaAgendaDesdeClave(key).getUTCDay();
  return day === 0 ? 7 : day;
}
function lunesAgenda(key) { return sumarDiasAgenda(key, 1 - numeroDiaAgenda(key)); }
function formatoFechaAgenda(key, options = { day: "numeric", month: "long" }) {
  return new Date(key + "T12:00:00.000Z").toLocaleDateString("es-AR", { ...options, timeZone: "UTC" });
}

async function construirAgendaSemanal(req, registros, hoy) {
  const requestedWeek = typeof req.query.semana === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(req.query.semana) && fechaAgendaValida(req.query.semana)
    ? req.query.semana : hoy;
  const selectedStart = lunesAgenda(requestedWeek);
  const selectedEnd = sumarDiasAgenda(selectedStart, 7);
  const settings = await PreferenciasPlanificador.findOneAndUpdate(
    { userId: req.session.user.id },
    { $setOnInsert: { diaCompra: 3, diasCompra: [3], horarios: [{ dias: [1,2,3,4,5], horaInicio: "09:00", horaFin: "18:00" }], diasLaborables: [1,2,3,4,5], horaInicio: "09:00", horaFin: "18:00" } },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  ).lean();

  const days = Array.from({ length: 7 }, (_, index) => {
    const key = sumarDiasAgenda(selectedStart, index);
    return {
      key, nombre: DIAS_AGENDA[index + 1],
      fecha: formatoFechaAgenda(key, { day: "numeric", month: "short" }),
      esHoy: key === hoy,
      esFinDeSemana: [0, 6].includes(fechaAgendaDesdeClave(key).getUTCDay()),
      eventos: []
    };
  });
  const schedules = Array.isArray(settings.horarios) && settings.horarios.length
    ? settings.horarios.map(item => ({ dias: Array.isArray(item.dias) ? item.dias : [], horaInicio: item.horaInicio || "09:00", horaFin: item.horaFin || "18:00" }))
    : [{ dias: Array.isArray(settings.diasLaborables) ? settings.diasLaborables : [1,2,3,4,5], horaInicio: settings.horaInicio || "09:00", horaFin: settings.horaFin || "18:00" }];
  const holidays = feriadosArgentina(Number(selectedStart.slice(0, 4)), "Buenos Aires");
  const holidayMap = new Map(holidays.map(item => [item.fecha, item]));
  for (const day of days) {
    const daySchedules = schedules.filter(item => item.dias.includes(numeroDiaAgenda(day.key))).sort((a,b) => a.horaInicio.localeCompare(b.horaInicio));
    day.esLaborable = daySchedules.length > 0;
    const holiday = holidayMap.get(day.key);
    if (holiday && holiday.tipo === "feriado") day.esLaborable = false;
    day.horarioLaboral = day.esLaborable ? daySchedules.map(item => item.horaInicio + " a " + item.horaFin).join(" · ") : "";
    if (holiday) {
      day.eventos.push({
        tipo: holiday.tipo === "no-laborable" ? "no-laborable" : "feriado",
        titulo: holiday.tipo === "no-laborable" ? "Día no laborable" : "Feriado",
        detalle: holiday.nombre,
        descripcion: holiday.alcance === "Provincia de Buenos Aires" ? "Provincia de Buenos Aires" : holiday.alcance
      });
    } else if (!day.esLaborable) {
      day.eventos.push({ tipo: "no-laborable", titulo: "Día no laborable", detalle: "Descanso configurado", descripcion: "No trabajás este día." });
    }
  }
  const dayMap = new Map(days.map(day => [day.key, day]));
  for (const pedido of registros) {
    if (pedido.estado === "Cancelado") continue;
    const orderDate = pedido.fechaPedido ? new Date(pedido.fechaPedido).toISOString().slice(0,10) : "";
    const deliveryDate = pedido.entregaEstimada ? new Date(pedido.entregaEstimada).toISOString().slice(0,10) : "";
    const number = String(pedido.numero).padStart(5, "0");
    if (dayMap.has(orderDate)) dayMap.get(orderDate).eventos.push({
      tipo: "pedido", titulo: "Pedido #" + number, detalle: pedido.nombre || "Cliente",
      descripcion: String(pedido.descripcion || "").slice(0,90), href: "/pedidos/" + pedido._id + "/editar"
    });
    if (dayMap.has(deliveryDate)) dayMap.get(deliveryDate).eventos.push({
      tipo: "entrega", titulo: "Entrega #" + number, detalle: pedido.nombre || "Cliente",
      descripcion: pedido.estado === "Entregado" ? "Ya entregado" : "Estado: " + pedido.estado,
      href: "/pedidos/" + pedido._id + "/editar"
    });
  }
  const purchaseDays = Array.isArray(settings.diasCompra) ? settings.diasCompra : (settings.diaCompra ? [settings.diaCompra] : []);
  for (const day of days) {
    if (purchaseDays.includes(numeroDiaAgenda(day.key))) day.eventos.push({
      tipo: "compra", titulo: "Compra a proveedores", detalle: "Día programado",
      descripcion: "Agrupá los materiales pendientes en un solo envío."
    });
    day.eventos.sort((a,b) => ({ feriado:0, "no-laborable":0, compra:1, entrega:2, pedido:3 }[a.tipo] - { feriado:0, "no-laborable":0, compra:1, entrega:2, pedido:3 }[b.tipo]));
  }
  return {
    days, settings, selectedStart, isCurrentWeek: selectedStart === lunesAgenda(hoy),
    weekLabel: formatoFechaAgenda(selectedStart, { day:"numeric", month:"long" }) + " al " + formatoFechaAgenda(sumarDiasAgenda(selectedStart,6), { day:"numeric", month:"long", year:"numeric" }),
    previousWeek: sumarDiasAgenda(selectedStart,-7), nextWeek: sumarDiasAgenda(selectedStart,7)
  };
}

router.get("/", async (req, res, next) => {
  try {
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.set("Pragma", "no-cache");
    const registros = await Pedido.find({}).lean();
    const hoy = hoyArgentina();

    const pedidos = registros.map((pedido) => prepararPedido(pedido, hoy));
    pedidos.sort((a, b) => b.numero - a.numero);
    const paquetes = await Paquete.find().sort({ orden: 1, createdAt: 1, _id: 1 }).lean();
    const idsInsumosPaquetes = [...new Set(paquetes.flatMap(paquete => (paquete.insumos || []).map(item => String(item.insumoId))))];
    const catalogoInsumosPaquetes = await Insumo.find({ _id: { $in: idsInsumosPaquetes } }).select("categoria").lean();
    const categoriasInsumos = new Map(catalogoInsumosPaquetes.map(item => [String(item._id), item.categoria]));
    paquetes.forEach(paquete => {
      paquete.insumos = (paquete.insumos || []).map(item => ({ ...item, categoria: categoriasInsumos.get(String(item.insumoId)) || "" }));
      paquete.vinilosRequeridos = paquete.insumos.flatMap((item, paqueteItemIndex) => {
        if (item.categoria !== "VINILO") return [];
        let restante = Math.max(0, Number(item.cantidad || 0));
        const renglones = [];
        let paqueteMetroIndex = 0;
        while (restante > 0 && paqueteMetroIndex < 100) {
          const cantidad = Math.min(1, restante);
          renglones.push({
            insumoId: String(item.insumoId),
            insumoNombre: item.nombre,
            cantidad,
            paqueteItemIndex,
            paqueteMetroIndex
          });
          restante = Math.round((restante - cantidad) * 10000) / 10000;
          paqueteMetroIndex++;
        }
        return renglones;
      });
    });
    const catalogoVinilos = await catalogosVinilos(req);
    // Los pedidos activos van primero por número. Los finalizados quedan
    // al final, en el orden cronológico en que fueron finalizados.
    pedidos.sort((a, b) => {
      const finalA = ["Entregado", "Cancelado", "Terminado"].includes(a.estado);
      const finalB = ["Entregado", "Cancelado", "Terminado"].includes(b.estado);
      if (finalA !== finalB) return finalA ? 1 : -1;
      if (finalA && finalB) {
        const fechaA = a.estadoFinalizadoEn ? new Date(a.estadoFinalizadoEn).getTime() : NaN;
        const fechaB = b.estadoFinalizadoEn ? new Date(b.estadoFinalizadoEn).getTime() : NaN;
        if (Number.isFinite(fechaA) && Number.isFinite(fechaB) && fechaA !== fechaB) return fechaA - fechaB;
        if (Number.isFinite(fechaA) !== Number.isFinite(fechaB)) return Number.isFinite(fechaA) ? -1 : 1;
      }
      return a.numero - b.numero;
    });

    const activos = pedidos.filter((pedido) => !["Entregado", "Cancelado"].includes(pedido.estado));
    const pedidosDeHoy = pedidos.filter((pedido) => {
      if (pedido.estado === "Cancelado") return false;
      const fecha = pedido.entregaEstimada;
      return fecha && new Date(fecha).toISOString().slice(0, 10) === hoy;
    });
    const resumenHoy = {
      total: pedidosDeHoy.length,
      pendientes: pedidosDeHoy.filter((pedido) => pedido.estado === "Pendiente").length,
      enCurso: pedidosDeHoy.filter((pedido) => pedido.estado === "En curso").length,
      porEntregar: pedidosDeHoy.filter((pedido) => pedido.estado === "Por entregar" || pedido.estado === "Terminado").length,
      entregados: pedidosDeHoy.filter((pedido) => pedido.estado === "Entregado").length,
      noAbonados: pedidosDeHoy.filter((pedido) => pedido.estadoPago === "No abonado").length,
      senas: pedidosDeHoy.filter((pedido) => pedido.estadoPago === "Seña").length,
      abonados: pedidosDeHoy.filter((pedido) => pedido.estadoPago === "Abonado").length
    };
    const settings = await PreferenciasPlanificador.findOneAndUpdate(
      { userId: req.session.user.id },
      { $setOnInsert: { diaCompra: 3, diasCompra: [3], horarios: [{ dias: [1,2,3,4,5], horaInicio: "09:00", horaFin: "18:00" }], diasLaborables: [1,2,3,4,5], horaInicio: "09:00", horaFin: "18:00" } },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    ).lean();
    const horariosConfigurados = Array.isArray(settings.horarios) && settings.horarios.length
      ? settings.horarios : [{ dias: settings.diasLaborables || [1, 2, 3, 4, 5] }];
    const diasLaborablesEntrega = [...new Set(horariosConfigurados.flatMap(horario => horario.dias || []))].sort((a, b) => a - b);
    const anioActual = Number(hoy.slice(0, 4));
    const feriadosCalendario = [anioActual - 1, anioActual, anioActual + 1, anioActual + 2]
      .flatMap(anio => feriadosArgentina(anio, "Buenos Aires"));
    const configuracionFechaEntrega = {
      fechaBase: hoy,
      diasLaborables: diasLaborablesEntrega,
      feriados: [...new Set(feriadosCalendario.filter(item => item.tipo === "feriado").map(item => item.fecha))]
    };
    const resumen = {
      total: pedidos.length,
      pendientes: pedidos.filter((pedido) => pedido.estado === "Pendiente").length,
      enCurso: pedidos.filter((pedido) => pedido.estado === "En curso").length,
      porEntregar: pedidos.filter((pedido) => pedido.estado === "Por entregar").length,
      atrasados: activos.filter((pedido) => pedido.atrasado).length,
      finalizados: pedidos.filter((pedido) => ["Entregado", "Cancelado"].includes(pedido.estado)).length,
      saldoTotal: pedidos.reduce((total, pedido) => total + pedido.saldoPendiente, 0),
      vencidos: activos.filter((pedido) => pedido.atrasado).length,
      esperandoInsumo: activos.filter((pedido) => pedido.estado === "Esperando Insumo").length,
      saldoPendiente: pedidos.filter((pedido) => pedido.estado !== "Cancelado").reduce((total, pedido) => total + (Number(pedido.saldoPendiente) || 0), 0),
      proximasEntregas: activos.filter((pedido) => pedido.entregaEstimada && !pedido.atrasado)
        .sort((a, b) => new Date(a.entregaEstimada) - new Date(b.entregaEstimada))
        .slice(0, 5)
    };

    res.render("pedidos", {
      pedidos, resumen, resumenHoy, estados: ESTADOS, estadosPago: ESTADOS_PAGO, paquetes, catalogoVinilos,
      configuracionFechaEntrega,
    });
  } catch (error) {
    next(error);
  }
});


router.get("/workflow", async (req, res, next) => {
  try {
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    const estados = await Pedido.find({}).select("estado").lean();
    const counts = { pendientes: 0, insumos: 0, produccion: 0, entrega: 0, total: 0 };
    for (const pedido of estados) {
      const estado = pedido.estado === "Terminado" ? "Por entregar" : pedido.estado;
      if (estado === "Pendiente") counts.pendientes++;
      else if (estado === "Esperando Insumo") counts.insumos++;
      else if (estado === "En curso") counts.produccion++;
      else if (estado === "Por entregar") counts.entrega++;
      if (["Pendiente", "Esperando Insumo", "En curso", "Por entregar"].includes(estado)) counts.total++;
    }
    res.json(counts);
  } catch (error) {
    next(error);
  }
});

router.get("/attention", async (req, res, next) => {
  try {
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    const hoy = hoyArgentina();
    const registros = await Pedido.find({}).select("estado entregaEstimada prioridad estadoPago precio montoAbonado").lean();
    const activos = registros.map(pedido => prepararPedido(pedido, hoy))
      .filter(pedido => !["Entregado", "Cancelado"].includes(pedido.estado));
    const counts = {
      atrasados: activos.filter(pedido => pedido.atrasado).length,
      esperandoInsumo: activos.filter(pedido => pedido.estado === "Esperando Insumo").length,
      insumoRegistrado: activos.filter(pedido => pedido.estado === "En curso").length,
      faltaAbonar: registros.filter(pedido => pedido.estado !== "Cancelado" &&
        (pedido.estadoPago || "No abonado") === "No abonado" &&
        Number(pedido.precio || 0) > Number(pedido.montoAbonado || 0)).length,
      seniaPendiente: registros.filter(pedido => pedido.estado !== "Cancelado" &&
        (pedido.estadoPago || "") === "Seña" &&
        Number(pedido.precio || 0) > Number(pedido.montoAbonado || 0)).length,
      prioridadAlta: activos.filter(pedido => pedido.prioridadCalculada === "Alta").length,
      paraEntregar: activos.filter(pedido => pedido.estado === "Por entregar").length,
      saldoPendiente: registros.filter(pedido => pedido.estado !== "Cancelado")
        .reduce((total, pedido) => total + Math.max(0, Number(pedido.precio || 0) -
          (pedido.estadoPago === "Abonado" || pedido.estado === "Abonado" ? Number(pedido.precio || 0) : Number(pedido.montoAbonado || 0))), 0)
    };
    const ids = new Set();
    for (const pedido of activos) {
      if (pedido.atrasado || pedido.estado === "Esperando Insumo" || pedido.estado === "En curso" ||
          pedido.prioridadCalculada === "Alta" || pedido.estado === "Por entregar") ids.add(String(pedido._id));
    }
    for (const pedido of registros) {
      if (pedido.estado !== "Cancelado" && Number(pedido.precio || 0) > Number(pedido.montoAbonado || 0) &&
          ["No abonado", "Seña"].includes(pedido.estadoPago || "No abonado")) ids.add(String(pedido._id));
    }
    res.json({ ...counts, total: ids.size });
  } catch (error) {
    next(error);
  }
});

router.get("/deliveries", async (req, res, next) => {
  try {
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    const hoy = hoyArgentina();
    const registros = await Pedido.find({}).select("numero nombre descripcion paqueteNombre estado entregaEstimada").lean();
    const deliveries = registros.map(pedido => prepararPedido(pedido, hoy))
      .filter(pedido => !["Entregado", "Cancelado"].includes(pedido.estado) &&
        pedido.entregaEstimada && !pedido.atrasado)
      .sort((a, b) => new Date(a.entregaEstimada) - new Date(b.entregaEstimada))
      .slice(0, 5)
      .map(pedido => ({
        id: String(pedido._id),
        numero: String(pedido.numero).padStart(5, "0"),
        nombre: pedido.nombre || "Sin cliente",
        descripcion: pedido.descripcion || pedido.paqueteNombre || "Pedido",
        fecha: fechaInput(pedido.entregaEstimada)
      }));
    res.json({ deliveries });
  } catch (error) {
    next(error);
  }
});

router.get("/nuevo", async (req, res, next) => {
  try {
  const catalogoVinilos = await catalogosVinilos(req);
  res.render("pedido-form", {
    titulo: "Nuevo pedido",
    pedidoId: null,
    accion: "/pedidos",
    pedido: valoresVista({ fechaPedido: new Date() }),
    catalogoVinilos,
    error: null,
    estados: ESTADOS,
    estadosPago: ESTADOS_PAGO,
    mediosPago: MEDIOS_PAGO,
    prioridades: PRIORIDADES
  });
  } catch (error) { next(error); }
});

router.post("/", async (req, res, next) => {
  try {
    const datos = datosFormulario(req.body);
    const catalogoVinilos = await catalogosVinilos(req);
    if (Array.isArray(datos.vinilos) && !req.body.paqueteId) {
      datos.vinilos = datos.vinilos.map((item) => {
        const insumo = catalogoVinilos.vinilos.find((v) => String(v._id) === item.insumoId);
        const color = catalogoVinilos.colores.find((c) => c.nombre === item.colorNombre && String(c.hex || "").toUpperCase() === item.colorHex && String(c.categoria || "") === String(item.colorCategoria || "") && (insumo?.coloresPermitidos || []).includes((c.categoria || "") + "|||" + c.nombre));
        return insumo && color ? { insumoId: insumo._id, insumoNombre: insumo.nombre, cantidad: Number(item.cantidad || 1), colorNombre: color.nombre, colorCategoria: color.categoria || "", colorHex: String(color.hex || "").toUpperCase(), paqueteItemIndex: item.paqueteItemIndex, paqueteMetroIndex: item.paqueteMetroIndex } : null;
      });
      if (datos.vinilos.some((item) => !item)) datos.vinilos = null;
    }
    if (!req.body.paqueteId && req.body.paqueteNombre === "Paquete personalizado" && req.body.insumosPersonalizadosJson !== undefined) {
      const insumosPersonalizados = parsearInsumosPersonalizados(req.body);
      if (!Array.isArray(insumosPersonalizados) ||
        insumosPersonalizados.some(item => !mongoose.isValidObjectId(item.insumoId) || !Number.isFinite(item.cantidad) || item.cantidad <= 0)) {
        datos.errorPaquetePersonalizado = "Los materiales de la calculadora no son válidos.";
      } else {
        const idsPersonalizados = [...new Set(insumosPersonalizados.map(item => item.insumoId))];
        const catalogoPersonalizado = await Insumo.find({ _id: { $in: idsPersonalizados } }).lean();
        if (catalogoPersonalizado.length !== idsPersonalizados.length ||
          false) {
          datos.errorPaquetePersonalizado = "Uno o más materiales personalizados ya no existen o no corresponden a Transfer.";
        } else {
          const porIdPersonalizado = new Map(catalogoPersonalizado.map(item => [String(item._id), item]));
          const acumulados = new Map();
          insumosPersonalizados.forEach(item => {
            acumulados.set(item.insumoId, (acumulados.get(item.insumoId) || 0) + item.cantidad);
          });
          datos.insumos = [...acumulados.entries()].map(([insumoId, cantidad]) => {
            const item = porIdPersonalizado.get(insumoId);
            return { insumoId: item._id, nombre: item.nombre, unidad: item.unidad, cantidad: Math.round(cantidad * 10000) / 10000 };
          });
          datos.paqueteNombre = "Paquete personalizado";
        }
      }
    }
    if (req.body.paqueteId) {
      if (!mongoose.isValidObjectId(req.body.paqueteId)) return res.status(400).send("El paquete o servicio seleccionado no es válido.");
      const paquete = await Paquete.findById(req.body.paqueteId).lean();
      if (!paquete) return res.status(400).send("El paquete o servicio seleccionado ya no existe.");
      datos.paqueteId = paquete._id;
      datos.paqueteNombre = paquete.nombre;
      const itemsPaquete = paquete.insumos || [];
      const idsInsumosPaquete = [...new Set(itemsPaquete.map(item => String(item.insumoId)))];
      const catalogoPaquete = await Insumo.find({ _id: { $in: idsInsumosPaquete } }).select("categoria").lean();
      const categoriasPaquete = new Map(catalogoPaquete.map(item => [String(item._id), item.categoria]));
      const vinilosPaquete = itemsPaquete.flatMap((item, paqueteItemIndex) => {
        if (categoriasPaquete.get(String(item.insumoId)) !== "VINILO") return [];
        let restante = Math.max(0, Number(item.cantidad || 0));
        const renglones = [];
        let paqueteMetroIndex = 0;
        while (restante > 0 && paqueteMetroIndex < 100) {
          const cantidad = Math.min(1, restante);
          renglones.push({ item, paqueteItemIndex, paqueteMetroIndex, cantidad });
          restante = Math.round((restante - cantidad) * 10000) / 10000;
          paqueteMetroIndex++;
        }
        return renglones;
      });
      const vinilosSeleccionados = Array.isArray(datos.vinilos) ? datos.vinilos : [];
      const seleccionPorIndice = new Map(vinilosSeleccionados.map(item => [item.paqueteItemIndex + ":" + item.paqueteMetroIndex, item]));
      const vinilosFinales = [];
      for (const requerido of vinilosPaquete) {
        const seleccionado = seleccionPorIndice.get(requerido.paqueteItemIndex + ":" + requerido.paqueteMetroIndex);
        const insumoId = String(requerido.item.insumoId);
        const insumo = catalogoVinilos.vinilos.find(v => String(v._id) === insumoId);
        const colorValido = seleccionado && seleccionado.insumoId === insumoId &&
          Number(seleccionado.cantidad) === Number(requerido.cantidad) &&
          catalogoVinilos.colores.some(color =>
            color.nombre === seleccionado.colorNombre &&
            String(color.hex || "").toUpperCase() === String(seleccionado.colorHex || "").toUpperCase() &&
            String(color.categoria || "") === String(seleccionado.colorCategoria || "") &&
            (insumo?.coloresPermitidos || []).includes((color.categoria || "") + "|||" + color.nombre)
          );
        if (!colorValido) {
          datos.errorPaqueteVinilos = "Completá el color de cada renglón de vinilo del paquete.";
          break;
        }
        vinilosFinales.push({
          insumoId: insumo._id, insumoNombre: insumo.nombre,
          cantidad: Number(requerido.cantidad),
          colorNombre: seleccionado.colorNombre,
          colorCategoria: seleccionado.colorCategoria,
          colorHex: seleccionado.colorHex
        });
      }
      if (!datos.errorPaqueteVinilos && (vinilosSeleccionados.length !== vinilosPaquete.length ||
        vinilosSeleccionados.some(item => item.paqueteItemIndex === null || item.paqueteMetroIndex === null ||
          !vinilosPaquete.some(({ paqueteItemIndex, paqueteMetroIndex }) => paqueteItemIndex === item.paqueteItemIndex && paqueteMetroIndex === item.paqueteMetroIndex)))) {
        datos.errorPaqueteVinilos = "La selección de vinilos no coincide con los renglones definidos en el paquete.";
      }
      if (!datos.errorPaqueteVinilos) datos.vinilos = vinilosFinales;
      datos.insumos = itemsPaquete.filter(item => categoriasPaquete.get(String(item.insumoId)) !== "VINILO").map(item => ({ insumoId: item.insumoId, nombre: item.nombre, unidad: item.unidad, cantidad: Number(item.cantidad) }));
      datos.precio = Number(paquete.precio);
      if (!datos.descripcion) datos.descripcion = "Paquete/servicio: " + paquete.nombre;
    }
    const errorValidacion = datos.errorPaqueteVinilos || datos.errorPaquetePersonalizado || validar(datos);
    if (errorValidacion) {
      req.session.toast = { type: "error", message: errorValidacion };
      return res.redirect("/pedidos");
    }

    const counter = await Counter.findOneAndUpdate(
      { _id: "pedidos" },
      { $inc: { seq: 1 } },
      { returnDocument: 'after', upsert: true, setDefaultsOnInsert: false }
    );
    datos.fechaPedido = hoyArgentina();
    await Pedido.create({ ...datos, fechaPedido: new Date(`${datos.fechaPedido}T00:00:00.000Z`), numero: counter.seq });
    req.session.toast = {
      type: "success",
      message: `Pedido #${String(counter.seq).padStart(5, "0")} creado correctamente.`
    };
    res.redirect("/pedidos");
  } catch (error) {
    next(error);
  }
});

router.get("/:id/editar", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Pedido no encontrado.");
    const pedido = await Pedido.findById(req.params.id).lean();
    const catalogoVinilos = await catalogosVinilos(req);
    if (!pedido) return res.status(404).send("Pedido no encontrado.");
    res.render("pedido-form", {
      titulo: `Editar pedido #${String(pedido.numero).padStart(5, "0")}`,
      pedidoId: String(pedido._id),
      accion: `/pedidos/${pedido._id}/editar`,
      pedido: valoresVista(pedido),
      catalogoVinilos,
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
    const catalogoVinilos = await catalogosVinilos(req);
    if (Array.isArray(datos.vinilos)) {
      datos.vinilos = datos.vinilos.map((item) => {
        const insumo = catalogoVinilos.vinilos.find((v) => String(v._id) === item.insumoId);
        const color = catalogoVinilos.colores.find((c) => c.nombre === item.colorNombre && c.hex === item.colorHex && String(c.categoria || "") === String(item.colorCategoria || "") && (insumo?.coloresPermitidos || []).includes((c.categoria || "") + "|||" + c.nombre));
        return insumo && color ? { insumoId: insumo._id, insumoNombre: insumo.nombre, cantidad: Number(item.cantidad || 1), colorNombre: color.nombre, colorCategoria: color.categoria || "", colorHex: color.hex } : null;
      });
      if (datos.vinilos.some((item) => !item)) datos.vinilos = null;
    }
    datos.fechaPedido = pedido.fechaPedido;
    datos.paqueteNombre = pedido.paqueteNombre || "";
    datos.insumos = Array.isArray(pedido.insumos) ? pedido.insumos.map(item => ({ insumoId: item.insumoId, nombre: item.nombre, unidad: item.unidad, cantidad: item.cantidad })) : [];
    datos.otroContacto = req.body.otroContacto === undefined ? (pedido.otroContacto || "") : datos.otroContacto;
    const errorValidacion = validar(datos);
    if (errorValidacion) {
      return res.status(400).render("pedido-form", {
        titulo: `Editar pedido #${String(pedido.numero).padStart(5, "0")}`,
        pedidoId: String(pedido._id),
        accion: `/pedidos/${pedido._id}/editar`,
        pedido: valoresVista(datos),
        catalogoVinilos,
        error: errorValidacion,
        estados: ESTADOS,
        estadosPago: ESTADOS_PAGO,
        mediosPago: MEDIOS_PAGO,
        prioridades: PRIORIDADES
      });
    }

    const estadoAnterior = pedido.estado;
    const cambios = [];
    if (pedido.prioridad !== datos.prioridad) cambios.push(`Prioridad: ${datos.prioridad}`);
    if ((pedido.estado === "Abonado" ? "Pendiente" : pedido.estado === "Terminado" ? "Por entregar" : pedido.estado) !== datos.estado) cambios.push(`Estado: ${datos.estado}`);
    if ((pedido.estadoPago || "No abonado") !== datos.estadoPago) cambios.push(`Pago: ${datos.estadoPago}`);
    if (Number(pedido.precio || 0) !== datos.precio || Number(pedido.montoAbonado || 0) !== datos.montoAbonado) cambios.push("Importes actualizados");
    if (String(fechaInput(pedido.entregaEstimada)) !== String(fechaInput(datos.entregaEstimada))) cambios.push("Entrega estimada actualizada");

    Object.assign(pedido, datos);
    if (pedido.estado === "Entregado") pedido.prioridad = "Normal";
    const estadosFinales = ["Entregado", "Cancelado"];
    if (estadosFinales.includes(datos.estado)) {
      if (!estadosFinales.includes(estadoAnterior) || !pedido.estadoFinalizadoEn) pedido.estadoFinalizadoEn = new Date();
    } else {
      pedido.estadoFinalizadoEn = null;
    }
    await pedido.save();
    req.session.toast = {
      type: "success",
      message: cambios.length
        ? cambios.slice(0, 3).join(" · ")
        : "Los cambios del pedido se guardaron correctamente."
    };
    res.redirect("/pedidos");
  } catch (error) {
    next(error);
  }
});

router.post("/:id/prioridad", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Pedido no encontrado.");
    const pedido = await Pedido.findById(req.params.id);
    if (!pedido) return res.status(404).send("Pedido no encontrado.");
    const estadosBloqueados = ["Terminado", "Entregado", "Cancelado"];
    if (estadosBloqueados.includes(pedido.estado)) {
      req.session.toast = {
        type: "info",
        message: "No se puede modificar la prioridad de un pedido finalizado."
      };
      return res.redirect("/pedidos");
    }
    const prioridadSolicitada = PRIORIDADES.includes(req.body.prioridad) ? req.body.prioridad : (pedido.prioridad === "Alta" || pedido.prioridad === "Urgente" ? "Normal" : "Alta");
    pedido.prioridad = prioridadSolicitada;
    await pedido.save();
    req.session.toast = {
      type: "success",
      message: "Pedido #" + String(pedido.numero).padStart(5, "0") + ": prioridad " + (pedido.prioridad === "Alta" ? "alta" : "normal") + "."
    };
    res.redirect("/pedidos");
  } catch (error) {
    next(error);
  }
});


router.post("/:id/eliminar", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Pedido no encontrado.");
    const pedido = await Pedido.findByIdAndDelete(req.params.id);
    // La eliminación es idempotente: si una petición repetida llega después de borrar,
    // no se devuelve un 404 que deje la interfaz en un estado inconsistente.
    if (pedido) {
      const numero = String(pedido.numero).padStart(5, "0");
      // Esperar a que el movimiento exista en MongoDB antes de responder.
      // Así /actividad puede mostrarlo incluso si se abre inmediatamente.
      await ActivityLog.create({
        actorId: req.session.user.id,
        actorName: String(req.session.user.name || "Usuario").slice(0, 120),
        section: "pedidos",
        action: "eliminacion",
        entityType: "pedido",
        entityId: String(pedido._id),
        summary: `Eliminó pedido #${numero}`,
        path: req.path,
        fields: []
      });
      req.session.toast = {
        type: "success",
        message: `Pedido #${numero} eliminado correctamente.`
      };
    }
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.redirect(302, "/pedidos");
  } catch (error) {
    next(error);
  }
});

module.exports = router;
