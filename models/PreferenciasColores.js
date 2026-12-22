const mongoose = require("mongoose");

const colorViniloSchema = new mongoose.Schema({
  nombre: { type: String, required: true, trim: true, maxlength: 40 },
  hex: { type: String, required: true, match: /^#[0-9A-Fa-f]{6}$/ }
}, { _id: false });

const preferenciasColoresSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true, index: true },
  colores: { type: [colorViniloSchema], default: [] }
}, { timestamps: true });

module.exports = mongoose.model("PreferenciasColores", preferenciasColoresSchema);
