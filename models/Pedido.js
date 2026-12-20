const mongoose = require("mongoose");

const pedidoSchema = new mongoose.Schema({
  numero: { type: Number, required: true, unique: true },
  fechaPedido: { type: Date, required: true },
  entregaEstimada: { type: Date, default: null },
  descripcion: { type: String, trim: true, maxlength: 3000, default: "" },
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
  montoAbonado: { type: Number, default: 0, min: 0 },
  costeo: {
    origen: { type: String, enum: ["cotizacion", "manual"], default: "manual" },
    cotizacionId: { type: mongoose.Schema.Types.ObjectId, ref: "Cotizacion", default: null },
    cotizacionNumero: { type: Number, default: null },
    cantidadUnidades: { type: Number, min: 1, default: 1 },
    items: [{
      insumoId: { type: mongoose.Schema.Types.ObjectId, ref: "Insumo", default: null },
      nombre: { type: String, trim: true, maxlength: 160, default: "" },
      cantidad: { type: Number, min: 0, default: 0 },
      unidad: { type: String, trim: true, maxlength: 30, default: "" },
      precioUnitario: { type: Number, min: 0, default: 0 },
      subtotal: { type: Number, min: 0, default: 0 },
      stockDescontado: { type: Boolean, default: false },
      stockCantidadPrevista: { type: Number, min: 0, default: 0 },
      stockCantidad: { type: Number, min: 0, default: 0 },
      stockUnidad: { type: String, trim: true, maxlength: 30, default: "" },
      stockValorDescontado: { type: Number, min: 0, default: 0 }
    }],
    manoObra: { type: Number, min: 0, default: 0 },
    otros: { type: Number, min: 0, default: 0 },
    costoTotal: { type: Number, min: 0, default: 0 },
    actualizadoEn: { type: Date, default: null }
  }
}, { timestamps: true });

pedidoSchema.index({ fechaPedido: -1, numero: -1 });
pedidoSchema.index({ entregaEstimada: 1, estado: 1 });

module.exports = mongoose.model("Pedido", pedidoSchema);
