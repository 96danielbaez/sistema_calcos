const express = require("express");
const mongoose = require("mongoose");
const Proveedor = require("../models/Proveedor");
const Insumo = require("../models/Insumo");
const requireAuth = require("../middleware/requireAuth");
const { extraerProducto } = require("../services/extractorProductos");

const router = express.Router();
router.use(requireAuth);

const INICIALES = [
  { nombre: "INSUMOS POLGRAF", sitioWeb: "https://insumospolgraf.com.ar", extractor: "polgraf" },
  { nombre: "ELEA", sitioWeb: "https://www.elea.com.ar", extractor: "elea" },
  { nombre: "CAPTA", sitioWeb: "https://www.capta.com.ar", extractor: "capta" }
];

async function asegurarIniciales() {
  for (const proveedor of INICIALES) {
    await Proveedor.findOneAndUpdate(
      { extractor: proveedor.extractor },
      { $setOnInsert: proveedor },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );
  }
}

router.get("/", async (req, res, next) => {
  try {
    await asegurarIniciales();
    const proveedores = await Proveedor.find().sort({ nombre: 1 }).lean();
    const insumos = await Insumo.find().select("proveedor").lean();
    const conteos = insumos.reduce((acc, item) => {
      const key = String(item.proveedor || "").toLowerCase();
      if (key) acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});
    res.render("proveedores", { proveedores, conteos, error: null });
  } catch (error) { next(error); }
});

router.post("/", async (req, res, next) => {
  try {
    const nombre = String(req.body.nombre || "").trim();
    const sitioWeb = String(req.body.sitioWeb || "").trim();
    const notas = String(req.body.notas || "").trim();
    let url;
    try { url = new URL(sitioWeb); } catch {}
    if (!nombre || nombre.length > 120 || !url || url.protocol !== "https:" || url.username || url.password || notas.length > 1000) {
      req.session.toast = { type: "error", message: "Revisá el nombre, sitio web HTTPS y notas del proveedor." };
      return res.redirect("/proveedores");
    }
    const hostname = url.hostname.toLowerCase();
    const extractor = hostname === "insumospolgraf.com.ar" ? "polgraf"
      : hostname === "elea.com.ar" || hostname === "www.elea.com.ar" ? "elea"
      : hostname === "capta.com.ar" || hostname === "www.capta.com.ar" ? "capta" : "";
    if (!extractor) {
      req.session.toast = { type: "error", message: "Por ahora solo están disponibles los extractores de Polgraf, ELEA y CAPTA." };
      return res.redirect("/proveedores");
    }
    await Proveedor.create({ nombre, sitioWeb: url.origin, extractor, notas });
    req.session.toast = { type: "success", message: "Proveedor agregado correctamente." };
    res.redirect("/proveedores");
  } catch (error) {
    if (error.code === 11000) {
      req.session.toast = { type: "error", message: "Ese proveedor o extractor ya está registrado." };
      return res.redirect("/proveedores");
    }
    next(error);
  }
});


router.post("/analizar", async (req, res) => {
  try {
    const nombre = String(req.body.nombre || "").trim().replace(/\s+/g, " ");
    if (!nombre || nombre.length > 120) return res.status(400).json({ ok: false, error: "Ingresá un nombre de proveedor válido." });
    const producto = await extraerProducto(req.body.urlEjemplo);
    const dominio = producto.dominio.replace(/^www[.]/, "");
    const existente = await Proveedor.findOne({ dominio }).lean();
    if (existente) return res.status(409).json({ ok: false, error: "Ese dominio ya está registrado como " + existente.nombre + "." });
    req.session.pendingProviderAnalysis = {
      nombre, sitioWeb: producto.sitioWeb, dominio,
      metodo: producto.metodo, urlEjemplo: producto.urlEjemplo,
      producto: { nombre: producto.nombre, precio: producto.precio, moneda: producto.moneda }
    };
    return res.json({ ok: true,
      proveedor: { nombre, dominio, metodo: producto.metodo },
      producto: { ...producto.producto, nombre: producto.nombre, precio: producto.precio, moneda: producto.moneda, url: producto.urlEjemplo }
    });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ ok: false, error: "Ese proveedor ya está registrado." });
    return res.status(422).json({ ok: false, error: error.message || "No se pudo analizar la tienda." });
  }
});

router.post("/confirmar", async (req, res) => {
  try {
    const pendiente = req.session.pendingProviderAnalysis;
    if (!pendiente) return res.status(400).json({ ok: false, error: "No hay un análisis pendiente. Volvé a analizar el enlace." });
    const existente = await Proveedor.findOne({ dominio: pendiente.dominio }).lean();
    if (existente) {
      delete req.session.pendingProviderAnalysis;
      return res.status(409).json({ ok: false, error: "Ese dominio ya está registrado como " + existente.nombre + "." });
    }
    const proveedor = await Proveedor.create({
      nombre: pendiente.nombre, sitioWeb: pendiente.sitioWeb, dominio: pendiente.dominio,
      extractor: "automatico", metodoExtraccion: pendiente.metodo,
      urlEjemplo: pendiente.urlEjemplo, notas: ""
    });
    delete req.session.pendingProviderAnalysis;
    return res.json({ ok: true, proveedor: { nombre: proveedor.nombre } });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ ok: false, error: "Ese proveedor ya está registrado." });
    return res.status(500).json({ ok: false, error: "No se pudo registrar el proveedor." });
  }
});

router.post("/:id/estado", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Proveedor no encontrado.");
    const proveedor = await Proveedor.findById(req.params.id);
    if (!proveedor) return res.status(404).send("Proveedor no encontrado.");
    proveedor.activo = !proveedor.activo;
    await proveedor.save();
    req.session.toast = { type: "success", message: proveedor.activo ? "Proveedor activado." : "Proveedor desactivado." };
    res.redirect("/proveedores");
  } catch (error) { next(error); }
});

router.post("/:id/eliminar", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Proveedor no encontrado.");
    const proveedor = await Proveedor.findById(req.params.id);
    if (!proveedor) return res.status(404).send("Proveedor no encontrado.");
    if (["polgraf", "elea", "capta"].includes(proveedor.extractor)) {
      req.session.toast = { type: "error", message: "Los tres proveedores iniciales no se pueden eliminar; podés desactivarlos." };
      return res.redirect("/proveedores");
    }
    await proveedor.deleteOne();
    req.session.toast = { type: "success", message: "Proveedor eliminado." };
    res.redirect("/proveedores");
  } catch (error) { next(error); }
});

module.exports = router;
