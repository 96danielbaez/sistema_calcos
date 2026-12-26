const mongoose = require("mongoose");

const pedidoCompraSchema = new mongoose.Schema({
  pedidoId: { type: mongoose.Schema.Types.ObjectId, ref: "Pedido", required: true },
  numero: { type: Number },
  nombre: { type: String, default: "" }
}, { _id: false });

const materialCompraSchema = new mongoose.Schema({
  key: { type: String, required: true },
  insumo: { type: String, default: "Insumo" },
  color: { type: String, default: "—" },
  cantidad: { type: Number, default: 0 },
  unidad: { type: String, default: "" },
  precioUnidad: { type: Number, default: 0 },
  subtotal: { type: Number, default: 0 },
  pedidos: { type: [pedidoCompraSchema], default: [] }
}, { _id: false });

const compraRealizadaSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  proveedor: { type: String, required: true, trim: true, maxlength: 120 },
  fechaCompra: { type: Date, default: Date.now },
  fechaProgramada: { type: String, match: /^\d{4}-\d{2}-\d{2}$/ },
  recibidoEn: { type: Date, default: null },
  pedidos: [{
    pedidoId: { type: mongoose.Schema.Types.ObjectId, ref: "Pedido", required: true },
    materialesFirma: { type: String, required: true, maxlength: 2000 }
  }],
  materiales: { type: [materialCompraSchema], default: [] },
  costoMateriales: { type: Number, min: 0, default: 0 },
  costoEnvio: { type: Number, min: 0, default: 0 },
  total: { type: Number, min: 0, default: 0 }
}, { timestamps: true });

compraRealizadaSchema.index({ userId: 1, proveedor: 1, fechaCompra: -1 });
module.exports = mongoose.model("CompraRealizada", compraRealizadaSchema);
