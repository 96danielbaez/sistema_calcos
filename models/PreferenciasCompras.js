const mongoose = require("mongoose");

const preferenciasComprasSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
  envios: [{
    proveedor: { type: String, required: true, trim: true, maxlength: 120 },
    costo: { type: Number, min: 0, required: true }
  }]
}, { timestamps: true });

module.exports = mongoose.model("PreferenciasCompras", preferenciasComprasSchema);
