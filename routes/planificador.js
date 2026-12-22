const express = require("express");
const PreferenciasPlanificador = require("../models/PreferenciasPlanificador");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();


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

function validarConfiguracion(body) {
  const rawDiasCompra = body.diasCompra === undefined
    ? (body.diaCompra === undefined || body.diaCompra === "" ? [] : [body.diaCompra])
    : (Array.isArray(body.diasCompra) ? body.diasCompra : [body.diasCompra]);
  const diasCompra = [...new Set(rawDiasCompra.filter(value => value !== "").map(Number))].sort((a, b) => a - b);
  let horarios = [];
  try {
    if (body.horariosJson) horarios = JSON.parse(body.horariosJson);
    else {
      const rawDias = body.diasLaborables === undefined ? [] : (Array.isArray(body.diasLaborables) ? body.diasLaborables : [body.diasLaborables]);
      horarios = [{ dias: rawDias.map(Number), horaInicio: String(body.horaInicio || ""), horaFin: String(body.horaFin || "") }];
    }
  } catch {
    return { error: "No se pudieron leer los horarios. Revisá la configuración e intentá nuevamente." };
  }
  if (diasCompra.some(day => !Number.isInteger(day) || day < 1 || day > 7)) return { error: "Seleccioná días de compra válidos." };
  if (!Array.isArray(horarios) || !horarios.length || horarios.length > 20) return { error: "Agregá al menos un rango de horario (máximo 20)." };
  horarios = horarios.map(item => {
    const rawDays = Array.isArray(item.dias) ? item.dias : String(item.dias || "").split(",");
    return { dias: [...new Set(rawDays.map(Number))].sort((a, b) => a - b), horaInicio: String(item.horaInicio || ""), horaFin: String(item.horaFin || "") };
  });
  for (const horario of horarios) {
    if (!horario.dias.length || horario.dias.some(day => !Number.isInteger(day) || day < 1 || day > 7)) return { error: "Cada rango debe tener al menos un día seleccionado." };
    if (!/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(horario.horaInicio) || !/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(horario.horaFin) || horario.horaInicio >= horario.horaFin) {
      return { error: "Cada rango debe tener una hora de inicio anterior a la hora de cierre." };
    }
  }
  const diasLaborables = [...new Set(horarios.flatMap(horario => horario.dias))].sort((a, b) => a - b);
  const horasOrdenadas = [...horarios].sort((a, b) => a.horaInicio.localeCompare(b.horaInicio));
  return {
    diaCompra: diasCompra[0] ?? null, diasCompra, horarios, diasLaborables,
    horaInicio: horasOrdenadas[0].horaInicio,
    horaFin: horasOrdenadas.reduce((latest, item) => item.horaFin > latest ? item.horaFin : latest, horasOrdenadas[0].horaFin)
  };
}

router.post("/configuracion", async (req, res, next) => {
  try {
    const data = validarConfiguracion(req.body);
    if (data.error) {
      if (req.get("X-Requested-With") === "XMLHttpRequest") {
        return res.status(400).json({ ok: false, message: data.error });
      }
      req.session.toast = { type: "error", message: data.error };
      return res.redirect("/ajustes");
    }
    await PreferenciasPlanificador.findOneAndUpdate(
      { userId: req.session.user.id },
      { $set: data },
      { upsert: true, returnDocument: "after", runValidators: true, setDefaultsOnInsert: true }
    );
    req.session.toast = { type: "success", message: "Días y horarios guardados correctamente." };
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

module.exports = router;
