const mongoose = require("mongoose");

const insumoSchema = new mongoose.Schema({
  nombre: { type: String, required: true, trim: true, maxlength: 120 },
  categoria: { type: String, trim: true, maxlength: 80, default: "OTROS" },
  unidad: { type: String, required: true, trim: true, maxlength: 30 },
  anchoCm: { type: Number, min: 1, max: 1000, default: null },
  cantidad: { type: Number, required: true, min: 0.01, default: 1 },
  // Inventario disponible y valuación promedio; cantidad/precioTotal siguen describiendo el paquete de compra habitual.
  stockActual: { type: Number, min: 0, default: 0 },
  stockMinimo: { type: Number, min: 0, default: 0 },
  valorStock: { type: Number, min: 0, default: 0 },
  costoPromedio: { type: Number, min: 0, default: 0 },
  precioTotal: { type: Number, required: true, min: 0, default: 0 },
  // Precio por unidad de medida; es el valor que utiliza el cotizador.
  precio: { type: Number, required: true, min: 0 },
  proveedor: { type: String, trim: true, maxlength: 120, default: "" },
  grupo: { type: String, trim: true, maxlength: 80, default: "" },
  orden: { type: Number, default: 0 },
  favorito: { type: Boolean, default: false },
  notas: { type: String, trim: true, maxlength: 1000, default: "" },
  urlProveedor: { type: String, trim: true, maxlength: 500, default: "" }
}, { timestamps: true });

insumoSchema.index({ nombre: 1 });
module.exports = mongoose.model("Insumo", insumoSchema);