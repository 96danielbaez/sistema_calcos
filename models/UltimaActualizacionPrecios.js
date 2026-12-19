const mongoose = require("mongoose");

const ultimaActualizacionPreciosSchema = new mongoose.Schema({
  _id: { type: String, default: "global" },
  fecha: { type: Date, required: true }
}, { versionKey: false });

module.exports = mongoose.model("UltimaActualizacionPrecios", ultimaActualizacionPreciosSchema);
