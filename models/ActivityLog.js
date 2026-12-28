const mongoose = require("mongoose");

const activityLogSchema = new mongoose.Schema({
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
  actorName: { type: String, trim: true, maxlength: 120, default: "Usuario" },
  section: { type: String, trim: true, maxlength: 40, required: true, index: true },
  action: { type: String, trim: true, maxlength: 40, required: true, index: true },
  entityType: { type: String, trim: true, maxlength: 40, default: "" },
  entityId: { type: String, trim: true, maxlength: 80, default: "" },
  summary: { type: String, trim: true, maxlength: 240, required: true },
  path: { type: String, trim: true, maxlength: 240, default: "" },
  fields: { type: [String], default: [] }
}, { timestamps: { createdAt: true, updatedAt: false } });

activityLogSchema.index({ createdAt: -1 });
activityLogSchema.index({ section: 1, createdAt: -1 });

module.exports = mongoose.model("ActivityLog", activityLogSchema);
