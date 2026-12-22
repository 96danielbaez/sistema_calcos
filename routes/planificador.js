const express = require("express");
const PreferenciasPlanificador = require("../models/PreferenciasPlanificador");
const Pedido = require("../models/Pedido");
const requireAuth = require("../middleware/requireAuth");
const feriadosArgentina = require("../utils/feriadosArgentina");

const router = express.Router();
const DIAS = ["", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
router.use(requireAuth);

function fechaArgentina(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return values.year + "-" + values.month + "-" + values.day;
}

function isValidDateKey(key) {
  const date = new Date(key + "T00:00:00.000Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === key;
}

function dateFromKey(key) {
  return new Date(key + "T00:00:00.000Z");
}

function addDays(key, amount) {
  const date = dateFromKey(key);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function dayNumber(key) {
  const day = dateFromKey(key).getUTCDay();
  return day === 0 ? 7 : day;
}

function mondayOf(key) {
  return addDays(key, 1 - dayNumber(key));
}

function formatDate(key, options = { day: "numeric", month: "long" }) {
  return new Date(key + "T12:00:00.000Z").toLocaleDateString("es-AR", {
    ...options, timeZone: "UTC"
  });
}

function nextPurchaseDate(today, weekdays) {
  const days = Array.isArray(weekdays) && weekdays.length ? weekdays : [3];
  const offsets = days.map(weekday => (weekday - dayNumber(today) + 7) % 7);
  return addDays(today, Math.min(...offsets));
}

function validarConfiguracion(body) {
  const rawDiasCompra = body.diasCompra === undefined ? (body.diaCompra === undefined || body.diaCompra === "" ? [] : [body.diaCompra]) : (Array.isArray(body.diasCompra) ? body.diasCompra : [body.diasCompra]);
  const diasCompra = [...new Set(rawDiasCompra.filter(value => value !== "").map(Number))].sort((a, b) => a - b);
  const diaCompra = diasCompra[0] ?? null;
  const modoUmbral = String(body.modoUmbral || "automatico");
  const umbralPedidos = body.umbralPedidos === undefined || body.umbralPedidos === "" ? 4 : Number(body.umbralPedidos);
  const diasEntregaProveedor = Number(body.diasEntregaProveedor);
  const costoEnvio = body.costoEnvio === "" || body.costoEnvio === undefined ? 0 : Number(body.costoEnvio);
  let horarios = [];

  try {
    if (body.horariosJson) {
      horarios = JSON.parse(body.horariosJson);
    } else {
      const rawDias = body.diasLaborables === undefined ? [] : (Array.isArray(body.diasLaborables) ? body.diasLaborables : [body.diasLaborables]);
      horarios = [{ dias: rawDias.map(Number), horaInicio: String(body.horaInicio || ""), horaFin: String(body.horaFin || "") }];
    }
  } catch {
    return { error: "No se pudieron leer los horarios. Revisá la configuración e intentá nuevamente." };
  }

  if (diasCompra.some(day => !Number.isInteger(day) || day < 1 || day > 7)) return { error: "Seleccioná días de compra válidos." };
  if (!["automatico", "manual"].includes(modoUmbral)) return { error: "El modo de cálculo no es válido." };
  if (!Number.isInteger(umbralPedidos) || umbralPedidos < 1 || umbralPedidos > 100) return { error: "El objetivo debe estar entre 1 y 100 pedidos." };
  if (!Number.isInteger(diasEntregaProveedor) || diasEntregaProveedor < 0 || diasEntregaProveedor > 30) return { error: "El plazo del proveedor debe estar entre 0 y 30 días." };
  if (!Number.isFinite(costoEnvio) || costoEnvio < 0 || costoEnvio > 100000000) return { error: "Ingresá un costo de envío válido." };
  if (!Array.isArray(horarios) || !horarios.length || horarios.length > 20) return { error: "Agregá al menos un rango de horario (máximo 20)." };

  horarios = horarios.map((item) => {
    const rawDays = Array.isArray(item.dias) ? item.dias : String(item.dias || "").split(",");
    return {
      dias: [...new Set(rawDays.map(Number))].sort((a, b) => a - b),
      horaInicio: String(item.horaInicio || ""),
      horaFin: String(item.horaFin || "")
    };
  });

  for (const horario of horarios) {
    if (!horario.dias.length || horario.dias.some(day => !Number.isInteger(day) || day < 1 || day > 7)) {
      return { error: "Cada rango debe tener al menos un día seleccionado." };
    }
    if (!/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(horario.horaInicio) ||
        !/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(horario.horaFin) ||
        horario.horaInicio >= horario.horaFin) {
      return { error: "Cada rango debe tener una hora de inicio anterior a la hora de cierre." };
    }
  }

  const diasLaborables = [...new Set(horarios.flatMap(horario => horario.dias))].sort((a, b) => a - b);
  const horasOrdenadas = [...horarios].sort((a, b) => a.horaInicio.localeCompare(b.horaInicio));
  return {
    diaCompra, diasCompra, modoUmbral, umbralPedidos, diasEntregaProveedor, costoEnvio,
    horarios, diasLaborables,
    horaInicio: horasOrdenadas[0].horaInicio,
    horaFin: horasOrdenadas.reduce((latest, item) => item.horaFin > latest ? item.horaFin : latest, horasOrdenadas[0].horaFin)
  };
}

router.get("/", async (req, res, next) => {
  try {
    const userId = req.session.user.id;
    const today = fechaArgentina();
    const weekStart = mondayOf(today);
    const requestedWeek = typeof req.query.semana === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(req.query.semana) && isValidDateKey(req.query.semana)
      ? req.query.semana
      : today;
    const selectedStart = mondayOf(requestedWeek);
    const weekEnd = addDays(selectedStart, 7);
    const settings = await PreferenciasPlanificador.findOneAndUpdate(
      { userId },
      { $setOnInsert: { diaCompra: 3, diasCompra: [3], modoUmbral: "automatico", umbralPedidos: 4, diasEntregaProveedor: 2, costoEnvio: 0, horarios: [{ dias: [1, 2, 3, 4, 5], horaInicio: "09:00", horaFin: "18:00" }], diasLaborables: [1, 2, 3, 4, 5], horaInicio: "09:00", horaFin: "18:00" } },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    ).lean();

    const weekStartDate = dateFromKey(selectedStart);
    const weekEndDate = dateFromKey(weekEnd);
    const pedidosSemana = await Pedido.find({
      estado: { $ne: "Cancelado" },
      $or: [
        { fechaPedido: { $gte: weekStartDate, $lt: weekEndDate } },
        { entregaEstimada: { $gte: weekStartDate, $lt: weekEndDate } }
      ]
    }).select("numero fechaPedido entregaEstimada estado nombre descripcion createdAt").lean();

    const days = Array.from({ length: 7 }, (_, index) => {
      const key = addDays(selectedStart, index);
      return {
        key,
        nombre: DIAS[index + 1],
        fecha: formatDate(key, { day: "numeric", month: "short" }),
        esHoy: key === today,
        esFinDeSemana: [0, 6].includes(new Date(key + "T12:00:00").getDay()),
        eventos: []
      };
    });
    const horariosLaborales = Array.isArray(settings.horarios) && settings.horarios.length
      ? settings.horarios.map(item => ({ dias: Array.isArray(item.dias) ? item.dias : [], horaInicio: item.horaInicio || "09:00", horaFin: item.horaFin || "18:00" }))
      : [{ dias: Array.isArray(settings.diasLaborables) ? settings.diasLaborables : [1, 2, 3, 4, 5], horaInicio: settings.horaInicio || "09:00", horaFin: settings.horaFin || "18:00" }];
    const workingDays = [...new Set(horariosLaborales.flatMap(item => item.dias))].sort((a, b) => a - b);
    const holidays = feriadosArgentina(Number(selectedStart.slice(0, 4)), "Buenos Aires");
    const holidayMap = new Map(holidays.map(item => [item.fecha, item]));
    for (const day of days) {
      const daySchedules = horariosLaborales.filter(item => item.dias.includes(dayNumber(day.key))).sort((a, b) => a.horaInicio.localeCompare(b.horaInicio));
      day.esLaborable = daySchedules.length > 0;
      const holiday = holidayMap.get(day.key);
      if (holiday && holiday.tipo === "feriado") day.esLaborable = false;
      day.horarioLaboral = day.esLaborable ? daySchedules.map(item => `${item.horaInicio} a ${item.horaFin}`).join(" · ") : "";
      if (holiday) {
        day.feriado = holiday;
        day.eventos.push({
          tipo: holiday.tipo === "no-laborable" ? "no-laborable" : "feriado",
          titulo: holiday.tipo === "no-laborable" ? "Día no laborable" : "Feriado",
          detalle: holiday.nombre,
          descripcion: holiday.alcance === "Provincia de Buenos Aires" ? "Provincia de Buenos Aires" : holiday.alcance
        });
      } else if (!day.esLaborable) {
        day.eventos.push({
          tipo: "no-laborable",
          titulo: "Día no laborable",
          detalle: "Descanso configurado",
          descripcion: "No trabajás este día."
        });
      }
    }
    const dayMap = new Map(days.map(day => [day.key, day]));

    for (const pedido of pedidosSemana) {
      const orderDate = pedido.fechaPedido ? new Date(pedido.fechaPedido).toISOString().slice(0, 10) : "";
      const deliveryDate = pedido.entregaEstimada ? new Date(pedido.entregaEstimada).toISOString().slice(0, 10) : "";
      const number = String(pedido.numero).padStart(5, "0");
      if (dayMap.has(orderDate)) {
        dayMap.get(orderDate).eventos.push({
          tipo: "pedido",
          titulo: "Pedido #" + number,
          detalle: pedido.nombre || "Cliente",
          descripcion: String(pedido.descripcion || "").slice(0, 90),
          href: "/pedidos/" + pedido._id + "/editar"
        });
      }
      if (dayMap.has(deliveryDate)) {
        dayMap.get(deliveryDate).eventos.push({
          tipo: "entrega",
          titulo: "Entrega #" + number,
          detalle: pedido.nombre || "Cliente",
          descripcion: pedido.estado === "Entregado" ? "Ya entregado" : "Estado: " + pedido.estado,
          href: "/pedidos/" + pedido._id + "/editar"
        });
      }
    }

    const purchaseDays = Array.isArray(settings.diasCompra) ? settings.diasCompra : (settings.diaCompra ? [settings.diaCompra] : []);
    for (const day of days) {
      if (purchaseDays.includes(dayNumber(day.key))) {
        day.eventos.push({
          tipo: "compra",
          titulo: "Compra a proveedores",
          detalle: "Día programado",
          descripcion: "Agrupá los materiales pendientes en un solo envío."
        });
      }
    }

    for (const day of days) {
      day.eventos.sort((a, b) => ({ feriado: 0, "no-laborable": 0, compra: 1, entrega: 2, pedido: 3 }[a.tipo] - { feriado: 0, "no-laborable": 0, compra: 1, entrega: 2, pedido: 3 }[b.tipo]));
    }

    const since30 = addDays(today, -29);
    const queryBase = { estado: { $ne: "Cancelado" } };
    const pedidosUltimos30 = await Pedido.countDocuments({
      ...queryBase,
      createdAt: { $gte: dateFromKey(since30), $lt: dateFromKey(addDays(today, 1)) }
    });
    const recomendacionAutomatica = Math.max(2, Math.min(10, Math.ceil((pedidosUltimos30 / 30) * 7) || 4));
    const umbralActivo = settings.modoUmbral === "manual" ? settings.umbralPedidos : recomendacionAutomatica;
    const desdeUltimaCompra = settings.ultimaCompra || dateFromKey(since30);
    const pedidosDesdeCompra = await Pedido.countDocuments({
      ...queryBase,
      createdAt: { $gt: desdeUltimaCompra }
    });
    const faltanPedidos = Math.max(0, umbralActivo - pedidosDesdeCompra);
    const diasCompraConfigurados = Array.isArray(settings.diasCompra) ? settings.diasCompra : (settings.diaCompra ? [settings.diaCompra] : []);
    const fechaCompraSugerida = diasCompraConfigurados.length ? nextPurchaseDate(today, diasCompraConfigurados) : null;
    const fechaCompraSugeridaLabel = fechaCompraSugerida ? formatDate(fechaCompraSugerida, { weekday: "long", day: "numeric", month: "long" }) : null
    const promedioSemanal = Math.round((pedidosUltimos30 / 30) * 7 * 10) / 10;

    res.render("planificador", {
      days,
      today,
      selectedStart,
      selectedEnd: addDays(selectedStart, 6),
      isCurrentWeek: selectedStart === weekStart,
      weekLabel: formatDate(selectedStart, { day: "numeric", month: "long" }) + " al " + formatDate(addDays(selectedStart, 6), { day: "numeric", month: "long", year: "numeric" }),
      previousWeek: addDays(selectedStart, -7),
      nextWeek: addDays(selectedStart, 7),
      settings,
      dias: DIAS.slice(1),
      workingDays,
      horariosLaborales,
      pedidosUltimos30,
      promedioSemanal,
      recomendacionAutomatica,
      umbralActivo,
      pedidosDesdeCompra,
      faltanPedidos,
      fechaCompraSugerida,
      fechaCompraSugeridaLabel,
      costoEnvioPorPedido: settings.costoEnvio > 0 ? settings.costoEnvio / umbralActivo : 0
    });
  } catch (error) {
    next(error);
  }
});

router.post("/configuracion", async (req, res, next) => {
  try {
    const data = validarConfiguracion(req.body);
    if (data.error) {
      if (req.get("X-Requested-With") === "XMLHttpRequest") {
        return res.status(400).json({ ok: false, message: data.error });
      }
      req.session.toast = { type: "error", message: data.error };
      return res.redirect(req.body.returnTo === "/ajustes" ? "/ajustes" : "/planificador");
    }
    await PreferenciasPlanificador.findOneAndUpdate(
      { userId: req.session.user.id },
      { $set: data },
      { upsert: true, returnDocument: "after", runValidators: true, setDefaultsOnInsert: true }
    );
    req.session.toast = { type: "success", message: "Configuración del planificador guardada." };
    if (req.get("X-Requested-With") === "XMLHttpRequest") {
      return res.json({ ok: true, message: "Planificación guardada correctamente." });
    }
    res.redirect(req.body.returnTo === "/ajustes" ? "/ajustes" : "/planificador");
  } catch (error) {
    console.error("Error al guardar la planificación:", error);
    if (req.get("X-Requested-With") === "XMLHttpRequest") {
      return res.status(500).json({
        ok: false,
        message: "Error al guardar (" + (error.name || "Error") + "): " + (error.message || "Error desconocido."),
        details: error.errors ? Object.values(error.errors).map(item => item.message) : []
      });
    }
    next(error);
  }
});

router.post("/compra-realizada", async (req, res, next) => {
  try {
    await PreferenciasPlanificador.findOneAndUpdate(
      { userId: req.session.user.id },
      { $set: { ultimaCompra: new Date() } },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );
    req.session.toast = { type: "success", message: "Compra registrada. El contador vuelve a empezar desde ahora." };
    res.redirect("/planificador");
  } catch (error) {
    next(error);
  }
});

module.exports = router;
