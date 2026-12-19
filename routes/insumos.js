const express = require("express");
const mongoose = require("mongoose");
const Insumo = require("../models/Insumo");
const Proveedor = require("../models/Proveedor");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();
router.use(requireAuth);

function decodeHtml(value) {
  return String(value || "")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)));
}

function cleanText(value) {
  return decodeHtml(String(value || "").replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ").trim();
}

function findProductName(html) {
  const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  if (h1) return cleanText(h1[1]).slice(0, 120);

  const og = html.match(/<meta\b[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["'][^>]*>/i)
    || html.match(/<meta\b[^>]*content=["']([^"']+)["'][^>]*property=["']og:title["'][^>]*>/i);
  return og ? cleanText(og[1]).replace(/\s*[|–-]\s*Polgraf.*$/i, "").slice(0, 120) : "";
}

function findJsonLdPrice(html) {
  const scripts = html.match(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi) || [];
  const visit = (node) => {
    if (!node || typeof node !== "object") return null;
    if (Array.isArray(node)) {
      for (const item of node) { const found = visit(item); if (found != null) return found; }
      return null;
    }
    const type = node["@type"];
    const isProduct = type === "Product" || (Array.isArray(type) && type.includes("Product"));
    if (isProduct && node.offers) {
      const offers = Array.isArray(node.offers) ? node.offers : [node.offers];
      for (const offer of offers) {
        const price = Number(String(offer.price ?? offer.lowPrice ?? "").replace(",", "."));
        if (Number.isFinite(price) && price > 0) return price;
      }
    }
    for (const value of Object.values(node)) {
      const found = visit(value);
      if (found != null) return found;
    }
    return null;
  };

  for (const script of scripts) {
    const json = script.replace(/^<script[^>]*>/i, "").replace(/<\/script>$/i, "");
    try { const price = visit(JSON.parse(decodeHtml(json))); if (price != null) return price; } catch {}
  }
  return null;
}

function findProductPrice(html) {
  const metaPatterns = [
    /<meta\b(?=[^>]*(?:itemprop|property)=["'](?:price|product:price:amount)["'])(?=[^>]*content=["']([\d.,]+)["'])[^>]*>/i,
    /<meta\b(?=[^>]*content=["']([\d.,]+)["'])(?=[^>]*(?:itemprop|property)=["'](?:price|product:price:amount)["'])[^>]*>/i
  ];
  for (const pattern of metaPatterns) {
    const match = html.match(pattern);
    if (match) {
      const price = Number(match[1].replace(/\.(?=\d{3}(?:\D|$))/g, "").replace(",", "."));
      if (Number.isFinite(price) && price > 0) return price;
    }
  }

  const jsonLdPrice = findJsonLdPrice(html);
  if (jsonLdPrice != null) return jsonLdPrice;

  const priceMarkup = html.match(/<(?:span|div|strong)[^>]*class=["'][^"']*(?:js-price-display|price-tag|product-price|price)[^"']*["'][^>]*>([\s\S]{0,350}?)<\/(?:span|div|strong)>/i);
  if (priceMarkup) {
    const text = cleanText(priceMarkup[1]);
    const amount = text.match(/\$\s*([\d.]+(?:,\d{1,2})?)/);
    if (amount) {
      const price = Number(amount[1].replace(/\./g, "").replace(",", "."));
      if (Number.isFinite(price) && price > 0) return price;
    }
  }
  return null;
}

function datos(body) {
  const categoria = String(body.categoria || "OTROS").trim().toUpperCase();
  const cantidad = Number(body.cantidad);
  const precioTotal = Number(body.precioTotal);
  const unidadIngresada = String(body.unidad || "").trim();
  const unidad = categoria === "VINILO" ? "metros" : categoria === "ACCESORIO" ? "unidad" : unidadIngresada;
  const anchoCm = categoria === "VINILO" && String(body.anchoCm || "").trim() !== "" ? Number(body.anchoCm) : null;
  return {
    nombre: String(body.nombre || "").trim(),
    categoria,
    cantidad,
    unidad,
    anchoCm,
    precioTotal,
    precio: cantidad > 0 ? precioTotal / cantidad : NaN,
    proveedor: String(body.proveedor || "").trim(),
    notas: String(body.notas || "").trim(),
    urlProveedor: String(body.urlProveedor || "").trim()
  };
}
function validar(d) {
  if (!d.nombre || d.nombre.length > 120) return "Ingresá un nombre de hasta 120 caracteres.";
  if (!["VINILO", "ACCESORIO", "OTROS"].includes(d.categoria)) return "Seleccioná una categoría válida.";
  if (!Number.isFinite(d.cantidad) || d.cantidad <= 0) return "Ingresá una cantidad mayor a cero.";
  if (d.categoria === "ACCESORIO" && !Number.isInteger(d.cantidad)) return "La cantidad de accesorios debe ser un número entero.";
  if (d.categoria === "VINILO" && (!Number.isInteger(d.anchoCm) || d.anchoCm < 1 || d.anchoCm > 1000)) return "Ingresá el ancho del vinilo en centímetros (por ejemplo, 51, 61 o 121).";
  if (!d.unidad || d.unidad.length > 30) return "Ingresá una unidad de medida válida.";
  if (!Number.isFinite(d.precioTotal) || d.precioTotal < 0 || !Number.isFinite(d.precio)) return "Ingresá un precio total válido.";
  if (d.proveedor.length > 120 || d.notas.length > 1000) return "Revisá la longitud de los campos.";
  if (d.urlProveedor.length > 500) return "La URL del proveedor es demasiado larga.";
  if (d.urlProveedor) {
    let url;
    try { url = new URL(d.urlProveedor); } catch { return "Ingresá una URL válida del producto."; }
    if (url.protocol !== "https:" || !["insumospolgraf.com.ar", "elea.com.ar", "www.elea.com.ar", "capta.com.ar", "www.capta.com.ar"].includes(url.hostname.toLowerCase()) || !url.pathname.startsWith("/productos/") || url.username || url.password) return "La URL debe pertenecer a un producto de Polgraf, ELEA o CAPTA.";
  }
  return null;
}
async function render(req, res, insumo = null, error = null, status = 200) {
  const iniciales = [
    { nombre: "INSUMOS POLGRAF", sitioWeb: "https://insumospolgraf.com.ar", extractor: "polgraf" },
    { nombre: "ELEA", sitioWeb: "https://www.elea.com.ar", extractor: "elea" },
    { nombre: "CAPTA", sitioWeb: "https://www.capta.com.ar", extractor: "capta" }
  ];
  for (const proveedor of iniciales) {
    await Proveedor.findOneAndUpdate({ extractor: proveedor.extractor }, { $setOnInsert: proveedor }, { upsert: true, setDefaultsOnInsert: true });
  }
  const [insumos, proveedores] = await Promise.all([
    Insumo.find().sort({ nombre: 1 }).lean(),
    Proveedor.find({ activo: true }).sort({ nombre: 1 }).lean()
  ]);
  res.status(status).render("insumos", { insumos, proveedores, insumo: insumo || {}, mostrarFormulario: insumo !== null, error });
}
router.get("/", async (req, res, next) => {
  try { await render(req, res); } catch (e) { next(e); }
});
router.get("/nuevo", (req, res, next) => render(req, res, { categoria: "VINILO", unidad: "metros", cantidad: 1 }).catch(next));

function findEleaVariantId(html, anchoCm) {
  const widthPattern = new RegExp("\\b" + anchoCm + "\\s*cm\\b", "i");
  const idFromTag = (tag) => {
    const attrs = [
      /\bdata-variant-id=["'](\d+)["']/i,
      /\bdata-variant=["'](\d+)["']/i,
      /\bdata-value=["'](\d+)["']/i,
      /\bvalue=["'](\d+)["']/i
    ];
    for (const pattern of attrs) {
      const match = tag.match(pattern);
      if (match) return match[1];
    }
    return null;
  };

  // Selectores HTML clásicos.
  const options = html.match(/<option\b[^>]*>[\s\S]*?<\/option>/gi) || [];
  for (const option of options) {
    if (widthPattern.test(cleanText(option))) {
      const id = idFromTag(option);
      if (id) return id;
    }
  }

  // Algunos temas de Tiendanube representan las variantes como inputs o botones.
  const tags = html.match(/<(?:input|button|a|label|div|span)\b[^>]*>/gi) || [];
  for (let i = 0; i < tags.length; i++) {
    const tag = tags[i];
    const nearby = tags.slice(Math.max(0, i - 2), Math.min(tags.length, i + 3)).join(" ");
    if (widthPattern.test(cleanText(tag + " " + nearby))) {
      const id = idFromTag(tag);
      if (id) return id;
    }
  }

  // Tiendanube también puede entregar las variantes dentro de JSON embebido.
  const scripts = html.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) || [];
  const findInJson = (node) => {
    if (!node || typeof node !== "object") return null;
    if (Array.isArray(node)) {
      for (const item of node) {
        const found = findInJson(item);
        if (found) return found;
      }
      return null;
    }
    const serialized = decodeHtml(JSON.stringify(node));
    const otherWidthPattern = new RegExp("\\b" + (Number(anchoCm) === 61 ? 122 : 61) + "\\s*cm\\b", "i");
    // No tomar el ID del producto padre cuando contiene ambas variantes.
    if (widthPattern.test(serialized) && !otherWidthPattern.test(serialized)) {
      const id = node.id ?? node.variant_id ?? node.variantId ?? node.product_variant_id;
      if (id != null && /^\d+$/.test(String(id))) return String(id);
    }
    for (const value of Object.values(node)) {
      const found = findInJson(value);
      if (found) return found;
    }
    return null;
  };

  for (const script of scripts) {
    const source = script.replace(/^<script[^>]*>/i, "").replace(/<\/script>$/i, "").trim();
    if (!source || source.length > 2000000) continue;
    try {
      const found = findInJson(JSON.parse(decodeHtml(source)));
      if (found) return found;
    } catch {}
  }

  // Último recurso: atributos JSON guardados directamente en el HTML.
  const dataAttrs = html.match(/\bdata-[\w-]+=["'][^"']{1,50000}["']/gi) || [];
  for (const attr of dataAttrs) {
    if (!widthPattern.test(decodeHtml(attr))) continue;
    const id = attr.match(/"(?:id|variant_id|variantId)"\s*:\s*"?(\d+)"?/i);
    if (id) return id[1];
  }
  return null;
}

async function descargarHtml(url) {
  const response = await fetch(url.toString(), {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; SistemaCalcosPriceLookup/1.0)", "Accept": "text/html" },
    redirect: "manual",
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error("El proveedor no permitió consultar la página.");
  if (!/^text\/html\b/i.test(response.headers.get("content-type") || "")) throw new Error("La dirección no devolvió una página de producto válida.");
  return response.text();
}

async function consultarProducto(rawUrl, anchoCm = null) {
  let productUrl;
  try { productUrl = new URL(String(rawUrl || "").trim()); }
  catch { throw new Error("URL inválida."); }
  const host = productUrl.hostname.toLowerCase();
  const extractor = host === "insumospolgraf.com.ar" ? "polgraf"
    : ["elea.com.ar", "www.elea.com.ar"].includes(host) ? "elea"
    : ["capta.com.ar", "www.capta.com.ar"].includes(host) ? "capta" : "";
  if (productUrl.protocol !== "https:" || !extractor || !productUrl.pathname.startsWith("/productos/") || productUrl.username || productUrl.password) {
    throw new Error("URL no permitida: utilizá un producto de Polgraf, ELEA o CAPTA.");
  }

  let html = await descargarHtml(productUrl);
  if (extractor === "elea") {
    if (![61, 122].includes(Number(anchoCm))) throw new Error("Para ELEA seleccioná el ancho de 61 o 122 cm.");
    const variantId = findEleaVariantId(html, Number(anchoCm));
    if (variantId) {
      const variantUrl = new URL(productUrl);
      variantUrl.searchParams.set("variant", variantId);
      html = await descargarHtml(variantUrl);
    } else {
      throw new Error("ELEA no expuso el identificador de la variante de " + anchoCm + " cm. No se actualizó ningún precio para evitar guardar el valor del otro ancho.");
    }
  }

  const nombre = findProductName(html);
  const precio = findProductPrice(html);
  if (!nombre || precio == null) throw new Error("No se pudo identificar el nombre o el precio normal publicado.");
  return { nombre, precio, anchoCm: extractor === "elea" ? Number(anchoCm) : null };
}

router.post("/extraer", async (req, res) => {
  try {
    const producto = await consultarProducto(req.body.url, req.body.anchoCm ? Number(req.body.anchoCm) : null);
    res.json(producto);
  } catch (error) {
    res.status(422).json({ error: error.message || "No se pudo consultar el proveedor." });
  }
});

async function actualizarPrecios() {
  const [todosLosInsumos, proveedoresInactivos] = await Promise.all([
    Insumo.find({ urlProveedor: { $exists: true, $ne: "" } }).sort({ nombre: 1 }),
    Proveedor.find({ activo: false }).select("nombre").lean()
  ]);
  const inactivos = new Set(proveedoresInactivos.map((p) => p.nombre.toLowerCase()));
  const insumos = todosLosInsumos.filter((i) => !inactivos.has(String(i.proveedor || "").toLowerCase()));
  let actualizados = 0;
  const fallidos = [];

  for (const insumo of insumos) {
    try {
      const producto = await consultarProducto(insumo.urlProveedor, insumo.anchoCm);
      insumo.precioTotal = producto.precio;
      insumo.precio = producto.precio / insumo.cantidad;
      await insumo.save();
      actualizados++;
    } catch (error) {
      fallidos.push(insumo.nombre);
      console.error("No se pudo actualizar el precio de", insumo.nombre, error.message);
    }
  }

  return { total: insumos.length, actualizados, fallidos };
}

router.post("/actualizar", async (req, res, next) => {
  try {
    const resultado = await actualizarPrecios();
    if (!resultado.total) {
      req.session.toast = { type: "error", message: "No hay insumos con una URL de proveedor guardada." };
      return res.redirect("/insumos");
    }

    const detalleFallidos = resultado.fallidos.length
      ? " No se pudieron actualizar: " + resultado.fallidos.join(", ") + "."
      : "";
    req.session.toast = resultado.actualizados
      ? { type: "success", message: "Precios actualizados: " + resultado.actualizados + " de " + resultado.total + "." + detalleFallidos }
      : { type: "error", message: "No se pudo actualizar ningún precio." + detalleFallidos };
    res.redirect("/insumos");
  } catch (error) { next(error); }
});

router.post("/", async (req, res, next) => {
  try {
    const d = datos(req.body), error = validar(d);
    if (error) return render(req, res, d, error, 400);
    await Insumo.create(d);
    req.session.toast = { type: "success", message: "Insumo agregado correctamente." };
    res.redirect("/insumos");
  } catch (e) { next(e); }
});
router.get("/:id/editar", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Insumo no encontrado.");
    const insumo = await Insumo.findById(req.params.id).lean();
    if (!insumo) return res.status(404).send("Insumo no encontrado.");
    insumo.cantidad = insumo.cantidad ?? 1;
    insumo.precioTotal = insumo.precioTotal ?? insumo.precio;
    if (!["VINILO", "ACCESORIO", "OTROS"].includes(insumo.categoria)) insumo.categoria = "OTROS";
    await render(req, res, insumo);
  } catch (e) { next(e); }
});
router.post("/:id/editar", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Insumo no encontrado.");
    const d = datos(req.body), error = validar(d);
    if (error) return render(req, res, { ...d, _id: req.params.id }, error, 400);
    const insumo = await Insumo.findByIdAndUpdate(req.params.id, d, { runValidators: true });
    if (!insumo) return res.status(404).send("Insumo no encontrado.");
    req.session.toast = { type: "success", message: "Insumo actualizado correctamente." };
    res.redirect("/insumos");
  } catch (e) { next(e); }
});
router.post("/:id/eliminar", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Insumo no encontrado.");
    const insumo = await Insumo.findByIdAndDelete(req.params.id);
    if (!insumo) return res.status(404).send("Insumo no encontrado.");
    req.session.toast = { type: "success", message: "Insumo eliminado correctamente." };
    res.redirect("/insumos");
  } catch (e) { next(e); }
});
router.actualizarPrecios = actualizarPrecios;
module.exports = router;