const mongoose = require("mongoose");

const insumoSchema = new mongoose.Schema({
  nombre: { type: String, required: true, trim: true, maxlength: 120 },
  categoria: { type: String, trim: true, maxlength: 80, default: "General" },
  unidad: { type: String, required: true, trim: true, maxlength: 30 },
  precio: { type: Number, required: true, min: 0 },
  proveedor: { type: String, trim: true, maxlength: 120, default: "" },
  notas: { type: String, trim: true, maxlength: 1000, default: "" }
}, { timestamps: true });

insumoSchema.index({ nombre: 1 });
module.exports = mongoose.model("Insumo", insumoSchema);
