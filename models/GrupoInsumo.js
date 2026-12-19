const mongoose = require("mongoose");

const grupoInsumoSchema = new mongoose.Schema({
  nombre: { type: String, required: true, trim: true, maxlength: 80 },
  orden: { type: Number, default: 0 }
}, { timestamps: true });

grupoInsumoSchema.index({ nombre: 1 }, { unique: true });
module.exports = mongoose.model("GrupoInsumo", grupoInsumoSchema);
