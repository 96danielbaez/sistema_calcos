const mongoose = require("mongoose");

const preferenciasPlanificadorSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
  // Lunes = 1 ... Domingo = 7.
  diaCompra: { type: Number, min: 1, max: 7, default: 3 },
  modoUmbral: { type: String, enum: ["automatico", "manual"], default: "automatico" },
  umbralPedidos: { type: Number, min: 1, max: 100, default: 4 },
  diasEntregaProveedor: { type: Number, min: 0, max: 30, default: 2 },
  costoEnvio: { type: Number, min: 0, default: 0 },
  horarios: { type: [{ dias: { type: [Number], default: [] }, horaInicio: { type: String, required: true }, horaFin: { type: String, required: true } }], default: [{ dias: [1, 2, 3, 4, 5], horaInicio: "09:00", horaFin: "18:00" }] },
  diasLaborables: { type: [Number], default: [1, 2, 3, 4, 5] },
  horaInicio: { type: String, default: "09:00" },
  horaFin: { type: String, default: "18:00" },
  ultimaCompra: { type: Date, default: null }
}, { timestamps: true });

module.exports = mongoose.model("PreferenciasPlanificador", preferenciasPlanificadorSchema);
