const mongoose = require("mongoose");

const paqueteSchema = new mongoose.Schema({
  nombre: { type: String, required: true, trim: true, maxlength: 140 },
  descripcion: { type: String, trim: true, maxlength: 2000, default: "" },
  unidades: { type: Number, min: 1, default: null },
  caracteristicas: { type: String, trim: true, maxlength: 1000, default: "" },
  precio: { type: Number, required: true, min: 0 },
  insumos: [{
    insumoId: { type: mongoose.Schema.Types.ObjectId, ref: "Insumo", required: true },
    nombre: { type: String, trim: true, maxlength: 120, default: "" },
    unidad: { type: String, trim: true, maxlength: 30, default: "" },
    cantidad: { type: Number, min: 0.01, required: true }
  }],
  orden: { type: Number, default: 0 }
}, { timestamps: true });

paqueteSchema.index({ nombre: 1 });
module.exports = mongoose.model("Paquete", paqueteSchema);
