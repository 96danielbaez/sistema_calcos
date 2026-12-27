const mongoose = require("mongoose");

const preferenciasMenuSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true, index: true },
  orden: {
    type: [String],
    default: ["pedidos", "insumos", "proveedores", "compras", "finanzas", "paquetes", "cotizar"]
  }
}, { timestamps: true });

module.exports = mongoose.model("PreferenciasMenu", preferenciasMenuSchema);
