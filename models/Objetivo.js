const mongoose = require("mongoose");

const objetivoSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  titulo: { type: String, required: true, trim: true, maxlength: 80 },
  tipo: { type: String, enum: ["ganancia", "facturacion", "pedidos", "ahorro"], required: true },
  periodo: { type: String, enum: ["semanal", "mensual", "anual", "unico"], default: "mensual" },
  meta: { type: Number, required: true, min: 0.01 },
  avanceManual: { type: Number, min: 0, default: 0 },
  // Los pedidos nuevos se incluyen automáticamente; solo se guardan las exclusiones manuales.
  pedidosExcluidos: [{ type: mongoose.Schema.Types.ObjectId, ref: "Pedido" }]
}, { timestamps: true });

objetivoSchema.index({ userId: 1, createdAt: -1 });
module.exports = mongoose.model("Objetivo", objetivoSchema);
