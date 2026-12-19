const mongoose = require("mongoose");

const itemSchema = new mongoose.Schema({
  insumoId: { type: mongoose.Schema.Types.ObjectId, ref: "Insumo", default: null },
  nombre: { type: String, required: true },
  cantidad: { type: Number, required: true, min: 0 },
  unidad: { type: String, default: "" },
  precioUnitario: { type: Number, required: true, min: 0 },
  subtotal: { type: Number, required: true, min: 0 }
}, { _id: false });

const cotizacionSchema = new mongoose.Schema({
  numero: { type: Number, required: true, unique: true },
  cliente: { type: String, trim: true, maxlength: 120, default: "" },
  descripcion: { type: String, trim: true, maxlength: 1000, default: "" },
  items: { type: [itemSchema], default: [] },
  materialesTotal: { type: Number, required: true, min: 0 },
  manoObraPct: { type: Number, default: 0, min: 0 },
  manoObra: { type: Number, default: 0, min: 0 },
  envio: { type: Number, default: 0, min: 0 },
  otros: { type: Number, default: 0, min: 0 },
  costoTotal: { type: Number, required: true, min: 0 },
  gananciaPct: { type: Number, default: 0, min: 0 },
  ganancia: { type: Number, default: 0, min: 0 },
  precioFinal: { type: Number, required: true, min: 0 }
}, { timestamps: true });

module.exports = mongoose.model("Cotizacion", cotizacionSchema);
