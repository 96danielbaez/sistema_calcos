const mongoose = require("mongoose");

const preferenciasPlanificadorSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
  // Lunes = 1 ... Domingo = 7.
  diaCompra: { type: Number, min: 1, max: 7, default: 3 },
  diasCompra: { type: [Number], default: [3] },
  horarios: { type: [{ dias: { type: [Number], default: [] }, horaInicio: { type: String, required: true }, horaFin: { type: String, required: true } }], default: [] },
  diasLaborables: { type: [Number], default: [1, 2, 3, 4, 5] },
  horaInicio: { type: String, default: "09:00" },
  horaFin: { type: String, default: "18:00" }
}, { timestamps: true });

module.exports = mongoose.model("PreferenciasPlanificador", preferenciasPlanificadorSchema);
