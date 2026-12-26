const mongoose = require("mongoose");

const compraRealizadaSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  proveedor: { type: String, required: true, trim: true, maxlength: 120 },
  fechaCompra: { type: Date, default: Date.now },
  pedidos: [{
    pedidoId: { type: mongoose.Schema.Types.ObjectId, ref: "Pedido", required: true },
    pedidoUpdatedAt: { type: Date, required: true }
  }]
}, { timestamps: true });

compraRealizadaSchema.index({ userId: 1, proveedor: 1, fechaCompra: -1 });
module.exports = mongoose.model("CompraRealizada", compraRealizadaSchema);
