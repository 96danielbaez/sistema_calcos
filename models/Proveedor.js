const mongoose = require("mongoose");

const proveedorSchema = new mongoose.Schema({
  nombre: { type: String, required: true, trim: true, maxlength: 120, unique: true },
  sitioWeb: { type: String, required: true, trim: true, maxlength: 300, unique: true },
  extractor: { type: String, required: true, enum: ["polgraf", "elea", "capta", "automatico"] },
  dominio: { type: String, trim: true, lowercase: true, maxlength: 253, unique: true, sparse: true },
  metodoExtraccion: { type: String, trim: true, default: "" },
  urlEjemplo: { type: String, trim: true, maxlength: 500, default: "" },
  activo: { type: Boolean, default: true },
  notas: { type: String, trim: true, maxlength: 1000, default: "" }
}, { timestamps: true });

module.exports = mongoose.model("Proveedor", proveedorSchema);
