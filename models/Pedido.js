const mongoose = require("mongoose");

const pedidoSchema = new mongoose.Schema({
  numero: { type: Number, required: true, unique: true },
  fechaPedido: { type: Date, required: true },
  entregaEstimada: { type: Date, default: null },
  fechaEntregaReal: { type: Date, default: null },
  descripcion: { type: String, required: true, trim: true, maxlength: 3000 },
  paqueteNombre: { type: String, trim: true, maxlength: 140, default: "" },
  nombre: { type: String, required: true, trim: true, maxlength: 120 },
  whatsapp: { type: String, trim: true, maxlength: 40, default: "" },
  instagram: { type: String, trim: true, maxlength: 60, default: "" },
  correo: { type: String, trim: true, lowercase: true, maxlength: 254, default: "" },
  informacionAdicional: { type: String, trim: true, maxlength: 2000, default: "" },
  medioPago: { type: String, enum: ["Efectivo", "Transferencia"], required: true },
  estado: {
    type: String,
    enum: ["Pendiente", "En curso", "Terminado", "Entregado", "Cancelado"],
    default: "Pendiente",
    required: true
  },
  estadoPago: {
    type: String,
    enum: ["No abonado", "Seña", "Abonado"],
    default: "No abonado",
    required: true
  },
  prioridad: {
    type: String,
    enum: ["Normal", "Alta"],
    default: "Normal",
    required: true
  },
  precio: { type: Number, required: true, min: 0 },
  montoAbonado: { type: Number, default: 0, min: 0 }
}, { timestamps: true });

pedidoSchema.index({ fechaPedido: -1, numero: -1 });
pedidoSchema.index({ entregaEstimada: 1, estado: 1 });
pedidoSchema.index({ fechaEntregaReal: 1, estado: 1 });

module.exports = mongoose.model("Pedido", pedidoSchema);
