const mongoose = require("mongoose");

const compraItemSchema = new mongoose.Schema({
  insumoId: { type: mongoose.Schema.Types.ObjectId, ref: "Insumo", required: true },
  nombre: { type: String, required: true, trim: true, maxlength: 120 },
  cantidad: { type: Number, required: true, min: 0.001 },
  unidad: { type: String, required: true, trim: true, maxlength: 30 },
  precioUnitario: { type: Number, required: true, min: 0 },
  subtotal: { type: Number, required: true, min: 0 },
  envioAsignado: { type: Number, default: 0, min: 0 },
  costoTotal: { type: Number, required: true, min: 0 },
  costoUnitarioPuesto: { type: Number, required: true, min: 0 }
}, { _id: false });

const compraSchema = new mongoose.Schema({
  numero: { type: Number, required: true, unique: true },
  fechaCompra: { type: Date, required: true, default: Date.now },
  proveedor: { type: String, required: true, trim: true, maxlength: 120 },
  items: { type: [compraItemSchema], required: true },
  materialesTotal: { type: Number, required: true, min: 0 },
  envio: { type: Number, required: true, min: 0, default: 0 },
  total: { type: Number, required: true, min: 0 },
  estado: { type: String, enum: ["Pendiente", "Recibida"], default: "Pendiente" },
  pagada: { type: Boolean, default: true },
  fechaRecepcion: { type: Date, default: null },
  notas: { type: String, trim: true, maxlength: 1000, default: "" }
}, { timestamps: true });

compraSchema.index({ fechaCompra: -1, numero: -1 });
module.exports = mongoose.model("Compra", compraSchema);
