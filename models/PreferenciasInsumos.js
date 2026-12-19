const mongoose = require("mongoose");

const preferenciasInsumosSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true, index: true },
  categoria: { type: String, enum: ["", "VINILO", "ACCESORIO", "OTROS"], default: "" },
  proveedor: { type: String, default: "", maxlength: 120 },
  orden: { type: String, enum: ["manual", "precio-asc", "precio-desc", "nombre", "proveedor", "fecha"], default: "manual" }
}, { timestamps: true });

module.exports = mongoose.model("PreferenciasInsumos", preferenciasInsumosSchema);
