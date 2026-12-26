const express = require("express");
const mongoose = require("mongoose");
const Insumo = require("../models/Insumo");
const Proveedor = require("../models/Proveedor");
const GrupoInsumo = require("../models/GrupoInsumo");
const UltimaActualizacionPrecios = require("../models/UltimaActualizacionPrecios");
const PreferenciasInsumos = require("../models/PreferenciasInsumos");
const PreferenciasColores = require("../models/PreferenciasColores");
const requireAuth = require("../middleware/requireAuth");
const { extraerProducto, safeUrl } = require("../services/extractorProductos");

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

function scrapeVinylVariants(html, expectedType) {
  const found = new Map();
  const colorHex = (name) => {
    const value = String(name || "").toLocaleLowerCase("es");
    const map = { negro:"#202020", black:"#202020", blanco:"#FFFFFF", white:"#FFFFFF", rojo:"#D62828", red:"#D62828", azul:"#1769AA", blue:"#1769AA", amarillo:"#F5D328", yellow:"#F5D328", verde:"#238B45", green:"#238B45", naranja:"#F28C28", orange:"#F28C28", violeta:"#7546A8", purple:"#7546A8", morado:"#7546A8", rosa:"#E889B5", pink:"#E889B5", gris:"#888888", gray:"#888888", grey:"#888888", plata:"#BFC3C7", silver:"#BFC3C7", dorado:"#C6A04A", gold:"#C6A04A", celeste:"#72B9E8", turquoise:"#40B8B0", turquesa:"#40B8B0" };
    for (const [key, hex] of Object.entries(map)) if (new RegExp("(^|[^a-z])" + key + "([^a-z]|$)", "i").test(value)) return hex;
    return "#B8B8B8";
  };
  const add = (rawName, rawHex = "") => {
    const nombre = cleanText(rawName).slice(0, 40);
    if (!nombre || /^(seleccionar|elegir|color|modelo|variante|choose|select|sin stock)$/i.test(nombre)) return;
    const match = String(rawHex).match(/#(?:[0-9a-f]{3}|[0-9a-f]{6})\b/i);
    let hex = match ? match[0].toUpperCase() : colorHex(nombre);
    if (hex.length === 4) hex = "#" + [...hex.slice(1)].map(ch => ch + ch).join("").toUpperCase();
    if (!found.has(nombre.toLocaleLowerCase("es"))) found.set(nombre.toLocaleLowerCase("es"), { nombre, hex });
  };
  const getType = (attrs, before) => {
    const attrType = attrs.match(/(?:name|id|class|aria-label|data-option-name|data-attribute-name)=["'][^"']*(color|colour|modelo|model)[^"']*["']/i);
    if (attrType) return /modelo|model/i.test(attrType[1]) ? "Modelo" : "Color";

    const lower = before.toLowerCase();
    const lastOpen = lower.lastIndexOf("<label");
    const lastClose = lower.lastIndexOf("</label>");
    let labelHtml = "";
    if (lastOpen > lastClose) {
      labelHtml = before.slice(lastOpen).replace(/^<label\b[^>]*>/i, "");
    } else if (lastClose >= 0) {
      const open = lower.lastIndexOf("<label", lastClose);
      if (open >= 0) labelHtml = before.slice(open).replace(/^<label\b[^>]*>/i, "").replace(/<\/label>[\s\S]*$/i, "");
    }
    const label = decodeHtml(labelHtml.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim().replace(/:$/, "");
    if (/^modelo$/i.test(label)) return "Modelo";
    if (/^colou?r$/i.test(label)) return "Color";

    const nearby = before.slice(-220);
    const nearbyLabel = nearby.match(/(?:^|>|\s)(Color|Modelo)\s*:?\s*(?:<\/(?:span|strong|div|p)>\s*)*$/i);
    if (nearbyLabel) return /^modelo$/i.test(nearbyLabel[1]) ? "Modelo" : "Color";
    return "";
  };
  const selects = [];
  const re = /<select\b([^>]*)>([\s\S]*?)<\/select>/gi;
  let match;
  while ((match = re.exec(html))) {
    const type = getType(match[1], html.slice(Math.max(0, match.index - 700), match.index));
    if (type) selects.push({ type, body: match[2] });
  }
  const selected = selects.find(item => item.type === expectedType);
  if (selected) {
    const options = selected.body.match(/<option\b[^>]*>[\s\S]*?<\/option>/gi) || [];
    options.forEach(option => {
      const label = (option.match(/>([\s\S]*?)<\/option>/i) || [])[1] || "";
      const value = (option.match(/\bvalue=["']([^"']+)["']/i) || [])[1] || "";
      const name = cleanText(label) || value;
      const hex = (option.match(/(?:data-color|data-hex|style)=["'][^"']*(#[0-9a-f]{3,6})/i) || [])[1] || "";
      add(name, hex);
    });
  } else if (expectedType === "Color") {
    const swatches = /<(?:button|a|label|li|span)\b([^>]*(?:data-option-name|data-attribute-name|data-option)=["']color["'][^>]*)>/gi;
    while ((match = swatches.exec(html))) {
      const attrs = match[1];
      const name = (attrs.match(/(?:data-option-value|data-value|aria-label|title)=["']([^"']+)["']/i) || [])[1];
      const hex = (attrs.match(/(?:data-color|data-hex|background-color\s*:)[\s]*["']?([^;"']+)/i) || [])[1] || "";
      if (name) add(name, hex);
    }
  }
  return { tipo: expectedType, variantes: [...found.values()].slice(0, 100) };
}

function parseVariantesSeleccionadas(raw) {
  if (!raw) return [];
  let items;
  try { items = JSON.parse(String(raw)); } catch { throw new Error("La selección de colores no es válida. Volvé a aplicar el scrap."); }
  if (!Array.isArray(items) || items.length > 100) throw new Error("La selección de colores no es válida.");
  const unique = new Map();
  for (const item of items) {
    const nombre = String(item?.nombre || "").trim().replace(/\s+/g, " ").slice(0, 40);
    const hex = String(item?.hex || "").trim().toUpperCase();
    if (!nombre || !/^#[0-9A-F]{6}$/.test(hex)) throw new Error("Revisá los colores seleccionados.");
    unique.set(nombre.toLocaleLowerCase("es"), { nombre, hex });
  }
  return [...unique.values()];
}

async function guardarVariantesSeleccionadas(userId, insumo, variantes) {
  if (!variantes.length) return;
  const catalogo = await PreferenciasColores.findOne({ userId });
  const preferencias = catalogo || new PreferenciasColores({ userId, categorias: [], colores: [] });
  const grupo = "__insumo_" + String(insumo._id);
  const claves = new Set((preferencias.colores || []).map(color => (color.categoria || "") + "|||" + color.nombre));
  const asignadas = new Set(insumo.coloresPermitidos || []);
  for (const variante of variantes) {
    const clave = grupo + "|||" + variante.nombre;
    if (!claves.has(clave)) preferencias.colores.push({ nombre: variante.nombre, categoria: grupo, hex: variante.hex });
    claves.add(clave);
    asignadas.add(clave);
  }
  preferencias.markModified("colores");
  await preferencias.save();
  insumo.coloresPermitidos = [...asignadas].slice(0, 100);
  await insumo.save();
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
  const coloresPermitidos = categoria === "VINILO" ? (Array.isArray(body.coloresPermitidos) ? body.coloresPermitidos : body.coloresPermitidos ? [body.coloresPermitidos] : []).map(value => String(value)) : [];
  return {
    nombre: String(body.nombre || "").trim(),
    categoria,
    cantidad,
    unidad,
    anchoCm,
    coloresPermitidos: [...new Set(coloresPermitidos)].slice(0, 100),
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
    try { safeUrl(d.urlProveedor); } catch (error) { return error.message || "Ingresá una URL HTTPS pública válida."; }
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
  const [insumos, proveedores, grupos, ultimaActualizacionPrecios, preferencias, preferenciasColores] = await Promise.all([
    Insumo.find().sort({ grupo: 1, orden: 1, createdAt: 1, _id: 1 }).lean(),
    Proveedor.find({ activo: true }).sort({ nombre: 1 }).lean(),
    GrupoInsumo.find().sort({ orden: 1, nombre: 1 }).lean(),
    UltimaActualizacionPrecios.findById("global").lean(),
    PreferenciasInsumos.findOne({ userId: String(req.session.user.id) }).lean(),
    PreferenciasColores.findOne({ userId: req.session.user.id }).lean()
  ]);
  const enlacesConUrl = insumos.filter((i) => i.urlProveedor);
  const clavesColores = new Set((preferenciasColores?.colores || []).map(color => (color.categoria || "") + "|||" + color.nombre));
  insumos.forEach(i => {
    let host = "";
    try { host = new URL(i.urlProveedor).hostname.toLowerCase().replace(/^www\./, ""); } catch {}
    const requiereVariantes = i.categoria === "VINILO" && ["insumospolgraf.com.ar", "capta.com.ar"].includes(host);
    const tieneTitulo = Boolean(String(i.nombre || "").trim());
    const tienePrecio = Number.isFinite(Number(i.precioTotal ?? i.precio)) && Number(i.precioTotal ?? i.precio) > 0;
    const tieneVariantes = !requiereVariantes || (i.coloresPermitidos || []).some(key => clavesColores.has(key));
    i.scrapCompleto = Boolean(i.urlProveedor && tieneTitulo && tienePrecio && tieneVariantes);
    i.scrapFaltantes = [!tieneTitulo ? "título" : "", !tienePrecio ? "precio" : "", !tieneVariantes ? "color/modelo" : ""].filter(Boolean);
  });
  const necesitaVerificarEnlaces = enlacesConUrl.some((i) => !i.enlaceVerificadoEn || Date.now() - new Date(i.enlaceVerificadoEn).getTime() > 24 * 60 * 60 * 1000);
  res.status(status).render("insumos", { insumos, proveedores, grupos, coloresCatalogo: preferenciasColores?.colores || [], ultimaActualizacionPrecios: ultimaActualizacionPrecios?.fecha || null, preferenciasInsumos: preferencias || { categoria: "", proveedor: "", orden: "manual" }, insumo: insumo || {}, mostrarFormulario: insumo !== null, necesitaVerificarEnlaces, error });
}
router.post("/preferencias", async (req, res) => {
  try {
    const categoria = String(req.body.categoria || "");
    const proveedor = String(req.body.proveedor || "").trim();
    const orden = String(req.body.orden || "manual");
    const categoriasValidas = ["", "VINILO", "ACCESORIO", "OTROS"];
    const ordenesValidos = ["manual", "precio-asc", "precio-desc", "nombre", "proveedor", "fecha"];
    if (!categoriasValidas.includes(categoria) || !ordenesValidos.includes(orden) || proveedor.length > 120) {
      return res.status(400).json({ ok: false, error: "Las preferencias recibidas no son válidas." });
    }
    await PreferenciasInsumos.findOneAndUpdate(
      { userId: String(req.session.user.id) },
      { $set: { categoria, proveedor, orden } },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true, runValidators: true }
    );
    return res.json({ ok: true });
  } catch (error) {
    console.error("Error al guardar preferencias de insumos:", error);
    return res.status(500).json({ ok: false, error: "No se pudieron guardar las preferencias." });
  }
});

router.get("/", async (req, res, next) => {
  try { await render(req, res); } catch (e) { next(e); }
});
router.get("/nuevo", (req, res, next) => render(req, res, { categoria: "VINILO", unidad: "metros", cantidad: 1 }).catch(next));

function findEleaVariant(html, anchoCm) {
  const targetWidth = Number(anchoCm);
  const scripts = html.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) || [];

  const getVariantWidth = (variant) => {
    const option = Array.isArray(variant.options)
      ? variant.options.find((item) => /ancho/i.test(String(item?.name || "")))
      : null;
    const optionValue = option?.value ?? variant.values?.[0]?.es ?? variant.values?.[0];
    const fromOption = String(optionValue || "").match(/\d+/);
    if (fromOption) return Number(fromOption[0]);
    const height = Number.parseFloat(String(variant.height || "").replace(",", "."));
    return Number.isFinite(height) ? height : null;
  };

  const findVariants = (node) => {
    if (!node || typeof node !== "object") return null;
    if (Array.isArray(node)) {
      for (const item of node) {
        const found = findVariants(item);
        if (found) return found;
      }
      return null;
    }

    if (Array.isArray(node.variants)) {
      const variant = node.variants.find((item) =>
        item && typeof item === "object" &&
        /^\d+$/.test(String(item.id ?? "")) &&
        getVariantWidth(item) === targetWidth
      );
      if (variant) {
        const price = Number(String(variant.price ?? "").replace(",", "."));
        return {
          id: String(variant.id),
          price: Number.isFinite(price) && price > 0 ? price : null
        };
      }
    }

    for (const value of Object.values(node)) {
      const found = findVariants(value);
      if (found) return found;
    }
    return null;
  };

  for (const script of scripts) {
    const source = script.replace(/^<script[^>]*>/i, "").replace(/<\/script>$/i, "").trim();
    if (!source || source.length > 5000000) continue;
    try {
      const result = findVariants(JSON.parse(decodeHtml(source)));
      if (result) return result;
    } catch {}
  }

  // Leer directamente cada arreglo "variants", incluso si el script lo envuelve
  // en una asignación JavaScript y no es JSON válido como documento completo.
  for (const script of scripts) {
    const source = decodeHtml(script);
    const marker = /"variants"\s*:\s*\[/g;
    let match;
    while ((match = marker.exec(source))) {
      const start = source.indexOf("[", match.index);
      let depth = 0;
      let inString = false;
      let escaped = false;
      let end = -1;
      for (let i = start; i < source.length; i++) {
        const char = source[i];
        if (inString) {
          if (escaped) escaped = false;
          else if (char === "\\") escaped = true;
          else if (char === '"') inString = false;
          continue;
        }
        if (char === '"') inString = true;
        else if (char === "[") depth++;
        else if (char === "]" && --depth === 0) { end = i; break; }
      }
      if (end < 0) continue;
      try {
        const variants = JSON.parse(source.slice(start, end + 1));
        const variant = variants.find((item) =>
          item && typeof item === "object" &&
          /^\d+$/.test(String(item.id ?? "")) &&
          getVariantWidth(item) === targetWidth
        );
        if (variant) {
          const price = Number(String(variant.price ?? "").replace(",", "."));
          return {
            id: String(variant.id),
            price: Number.isFinite(price) && price > 0 ? price : null
          };
        }
      } catch {}
      marker.lastIndex = end + 1;
    }
  }

  // Algunos temas incluyen el objeto de producto dentro de un atributo JSON.
  const dataAttrs = html.match(/\bdata-[\w-]+=["'][^"']{1,500000}["']/gi) || [];
  for (const attr of dataAttrs) {
    const jsonText = decodeHtml(attr.slice(attr.indexOf("=") + 1).replace(/^["']|["']$/g, ""));
    try {
      const result = findVariants(JSON.parse(jsonText));
      if (result) return result;
    } catch {}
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
  const host = productUrl.hostname.toLowerCase().replace(/^www[.]/, "");
  const extractor = host === "insumospolgraf.com.ar" ? "polgraf"
    : ["elea.com.ar", "www.elea.com.ar"].includes(host) ? "elea"
    : ["capta.com.ar", "www.capta.com.ar"].includes(host) ? "capta" : "";
  if (productUrl.protocol !== "https:" || productUrl.username || productUrl.password) {
    throw new Error("URL no permitida: utilizá un enlace HTTPS público.");
  }
  if (!extractor) {
    safeUrl(productUrl.toString());
    const proveedor = await Proveedor.findOne({ dominio: host, extractor: "automatico", activo: true }).lean();
    if (!proveedor) throw new Error("Ese dominio todavía no tiene un extractor registrado. Primero agregalo desde Proveedores con un enlace de ejemplo.");
    const producto = await extraerProducto(productUrl.toString());
    return { nombre: producto.nombre, precio: producto.precio, anchoCm: null, proveedor: proveedor.nombre };
  }
  if (!productUrl.pathname.startsWith("/productos/")) {
    throw new Error("La URL debe ser un producto de Polgraf, ELEA o CAPTA.");
  }

  let html = await descargarHtml(productUrl);
  let precioVariante = null;
  if (extractor === "elea") {
    if (![61, 122].includes(Number(anchoCm))) throw new Error("Para ELEA seleccioná el ancho de 61 o 122 cm.");
    const variante = findEleaVariant(html, Number(anchoCm));
    if (!variante) {
      throw new Error("ELEA no publicó una variante identificable de " + anchoCm + " cm. No se actualizó ningún precio para evitar guardar el valor de otro ancho.");
    }
    precioVariante = variante.price;
  }

  const nombre = findProductName(html);
  const precio = precioVariante ?? findProductPrice(html);
  if (!nombre || precio == null) throw new Error("No se pudo identificar el nombre o el precio normal publicado.");
  // Polgraf publica opciones de Color; Capta publica opciones de Modelo.
  const tipoVarianteProveedor = extractor === "polgraf" ? "Color" : extractor === "capta" ? "Modelo" : null;
  const variantes = tipoVarianteProveedor ? scrapeVinylVariants(html, tipoVarianteProveedor) : { tipo: null, variantes: [] };
  return { nombre, precio, anchoCm: extractor === "elea" ? Number(anchoCm) : null, tipoVariantes: variantes.tipo, variantes: variantes.variantes };
}


let verificacionEnlacesActiva = null;

async function comprobarEnlaceInsumo(insumo) {
  const fecha = new Date();
  try {
    const url = safeUrl(insumo.urlProveedor);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const esProveedorConocido = ["insumospolgraf.com.ar", "elea.com.ar", "capta.com.ar"].includes(host);
    const proveedor = esProveedorConocido ? true : await Proveedor.exists({ dominio: host, extractor: "automatico", activo: true });
    if (!proveedor) {
      return { estado: "no_verificable", detalle: "Dominio sin proveedor configurado.", fecha };
    }

    const opciones = {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; SistemaCalcosLinkCheck/1.0)", Accept: "text/html,application/xhtml+xml" },
      redirect: "manual",
      signal: AbortSignal.timeout(10000)
    };
    const response = await fetch(url.toString(), {
      ...opciones,
      method: "GET",
      headers: { ...opciones.headers, Range: "bytes=0-0" }
    });
    if (response.body) response.body.cancel().catch(() => {});

    if ([404, 410].includes(response.status)) {
      return { estado: "no_encontrado", detalle: "El proveedor respondió HTTP " + response.status + ".", fecha };
    }
    if (response.status >= 300 && response.status < 400) {
      return { estado: "no_verificable", detalle: "El enlace redirige a otra dirección.", fecha };
    }
    if (response.status >= 200 && response.status < 300) {
      const tipo = response.headers.get("content-type") || "";
      if (!/^text\/(html|xhtml)\b/i.test(tipo)) {
        return { estado: "no_verificable", detalle: "La dirección no devolvió una página de producto.", fecha };
      }
      return { estado: "ok", detalle: "Enlace disponible.", fecha };
    }
    return { estado: "no_verificable", detalle: "El proveedor respondió HTTP " + response.status + ".", fecha };
  } catch (error) {
    const mensaje = error?.name === "TimeoutError" || error?.name === "AbortError"
      ? "El proveedor tardó demasiado en responder."
      : (error.message || "No se pudo consultar el enlace.").slice(0, 200);
    return { estado: "no_verificable", detalle: mensaje, fecha };
  }
}

async function verificarEnlacesInsumos() {
  if (verificacionEnlacesActiva) return verificacionEnlacesActiva;
  verificacionEnlacesActiva = (async () => {
    const insumos = await Insumo.find({ urlProveedor: { $exists: true, $ne: "" } }).sort({ nombre: 1 });
    const resultados = [];
    let siguiente = 0;
    const workers = Array.from({ length: Math.min(4, insumos.length) }, async () => {
      while (siguiente < insumos.length) {
        const insumo = insumos[siguiente++];
        const resultado = await comprobarEnlaceInsumo(insumo);
        insumo.estadoEnlace = resultado.estado;
        insumo.detalleEnlace = resultado.detalle;
        insumo.enlaceVerificadoEn = resultado.fecha;
        await insumo.save();
        resultados.push({
          id: String(insumo._id),
          nombre: insumo.nombre,
          proveedor: insumo.proveedor || "Sin proveedor",
          url: insumo.urlProveedor,
          estado: resultado.estado,
          detalle: resultado.detalle
        });
      }
    });
    await Promise.all(workers);
    const counts = {
      total: resultados.length,
      ok: resultados.filter((r) => r.estado === "ok").length,
      no_encontrado: resultados.filter((r) => r.estado === "no_encontrado").length,
      no_verificable: resultados.filter((r) => r.estado === "no_verificable").length
    };
    return { counts, resultados, fecha: new Date() };
  })();
  try {
    return await verificacionEnlacesActiva;
  } finally {
    verificacionEnlacesActiva = null;
  }
}


router.post("/grupos", async (req, res, next) => {
  try {
    const nombre = String(req.body.nombre || "").trim().replace(/\s+/g, " ");
    if (!nombre || nombre.length > 80) {
      req.session.toast = { type: "error", message: "El nombre del grupo debe tener entre 1 y 80 caracteres." };
      return res.redirect("/insumos");
    }
    const existentes = await GrupoInsumo.find().select("nombre").lean();
    if (existentes.some((g) => g.nombre.toLocaleLowerCase("es") === nombre.toLocaleLowerCase("es"))) {
      const message = "Ya existe un grupo con ese nombre.";
      if (req.accepts("json")) return res.status(409).json({ ok: false, error: message });
      req.session.toast = { type: "error", message };
      return res.redirect("/insumos");
    }
    const ultimo = await GrupoInsumo.findOne().sort({ orden: -1 }).select("orden").lean();
    const grupo = await GrupoInsumo.create({ nombre, orden: (ultimo?.orden || 0) + 1 });
    if (req.accepts("json")) return res.status(201).json({ ok: true, grupo: { id: String(grupo._id), nombre: grupo.nombre } });
    req.session.toast = { type: "success", message: "Grupo creado. Arrastrá insumos para organizarlos." };
    return res.redirect("/insumos");
  } catch (e) {
    console.error("Error al crear grupo de insumos:", e);
    if (e && e.code === 11000) return res.status(409).json({ ok: false, error: "Ya existe un grupo con ese nombre." });
    if (req.accepts("json")) return res.status(500).json({ ok: false, error: "No se pudo crear el grupo. Revisá e intentá nuevamente." });
    next(e);
  }
});

router.post("/grupos/:id/renombrar", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Grupo no encontrado.");
    const nombre = String(req.body.nombre || "").trim().replace(/\s+/g, " ");
    if (!nombre || nombre.length > 80) {
      req.session.toast = { type: "error", message: "Ingresá un nombre válido para el grupo." };
      return res.redirect("/insumos");
    }
    const existentes = await GrupoInsumo.find({ _id: { $ne: req.params.id } }).select("nombre").lean();
    if (existentes.some((g) => g.nombre.toLowerCase() === nombre.toLowerCase())) {
      req.session.toast = { type: "error", message: "Ya existe otro grupo con ese nombre." };
      return res.redirect("/insumos");
    }
    const grupo = await GrupoInsumo.findById(req.params.id);
    if (!grupo) return res.status(404).send("Grupo no encontrado.");
    const anterior = grupo.nombre;
    grupo.nombre = nombre;
    await grupo.save();
    await Insumo.updateMany({ grupo: anterior }, { $set: { grupo: nombre } });
    req.session.toast = { type: "success", message: "Grupo renombrado correctamente." };
    res.redirect("/insumos");
  } catch (e) { next(e); }
});

router.post("/grupos/:id/eliminar", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Grupo no encontrado.");
    const grupo = await GrupoInsumo.findByIdAndDelete(req.params.id);
    if (!grupo) return res.status(404).send("Grupo no encontrado.");
    await Insumo.updateMany({ grupo: grupo.nombre }, { $set: { grupo: "", orden: 0 } });
    req.session.toast = { type: "error", message: "Grupo eliminado. Sus insumos quedaron en «Sin organizar»." };
    res.redirect("/insumos");
  } catch (e) { next(e); }
});

router.post("/organizacion", async (req, res) => {
  try {
    const items = JSON.parse(String(req.body.orden || "[]"));
    if (!Array.isArray(items) || items.length > 2000) {
      return res.status(400).json({ ok: false, error: "Orden inválido." });
    }

    const grupos = await GrupoInsumo.find().select("nombre").lean();
    const nombres = new Set(grupos.map((g) => g.nombre));
    const ids = items.map((item) => String(item.id || ""));

    if (new Set(ids).size !== ids.length || items.some((item) =>
      !mongoose.isValidObjectId(item.id) ||
      !(item.grupo === "" || nombres.has(String(item.grupo))) ||
      !Number.isInteger(Number(item.orden)) ||
      Number(item.orden) < 0
    )) {
      return res.status(400).json({ ok: false, error: "La organización contiene datos inválidos." });
    }

    const operaciones = items.map((item) => ({
      updateOne: {
        filter: { _id: item.id },
        update: { $set: { grupo: String(item.grupo), orden: Number(item.orden) } }
      }
    }));

    if (operaciones.length) {
      const resultado = await Insumo.bulkWrite(operaciones, { ordered: false });
      const encontrados = resultado.matchedCount ?? resultado.nMatched ?? 0;
      if (encontrados !== items.length) {
        return res.status(409).json({
          ok: false,
          error: `Se actualizaron ${encontrados} de ${items.length} materiales. Recargá la página e intentá nuevamente.`
        });
      }
    }

    return res.json({ ok: true, actualizados: items.length });
  } catch (error) {
    console.error("Error al guardar la organización de insumos:", error);
    return res.status(500).json({ ok: false, error: "El servidor no pudo guardar la organización." });
  }
});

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

  if (actualizados > 0) {
    await UltimaActualizacionPrecios.findByIdAndUpdate(
      "global",
      { $set: { fecha: new Date() } },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );
  }

  return { total: insumos.length, actualizados, fallidos };
}

router.post("/verificar-enlaces", async (req, res) => {
  try {
    const resultado = await verificarEnlacesInsumos();
    return res.json({ ok: true, ...resultado });
  } catch (error) {
    console.error("Error al verificar enlaces de insumos:", error);
    return res.status(500).json({ ok: false, error: "No se pudieron comprobar los enlaces." });
  }
});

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
    const variantes = d.categoria === "VINILO" ? parseVariantesSeleccionadas(req.body.coloresDetectadosJson) : [];
    const catalogo = await PreferenciasColores.findOne({ userId: req.session.user.id }).lean();
    const claves = new Set((catalogo?.colores || []).map(color => (color.categoria || "") + "|||" + color.nombre));
    if (d.coloresPermitidos.some(key => !claves.has(key))) return render(req, res, d, "Hay colores asignados que ya no existen. Actualizá la página.", 400);
    const nuevoInsumo = await Insumo.create(d);
    await guardarVariantesSeleccionadas(req.session.user.id, nuevoInsumo, variantes);
    req.session.toast = { type: "success", message: "Insumo agregado correctamente." };
    res.redirect("/insumos");
  } catch (e) { next(e); }
});

router.post("/:id/favorito", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ ok: false, error: "Insumo no encontrado." });
    }
    const insumo = await Insumo.findById(req.params.id);
    if (!insumo) return res.status(404).json({ ok: false, error: "Insumo no encontrado." });
    insumo.favorito = !insumo.favorito;
    await insumo.save();
    return res.json({ ok: true, favorito: insumo.favorito });
  } catch (error) {
    console.error("Error al actualizar favorito del insumo:", error);
    return res.status(500).json({ ok: false, error: "No se pudo actualizar el favorito." });
  }
});
router.get("/:id/editar", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Insumo no encontrado.");
    const insumo = await Insumo.findById(req.params.id).lean();
    if (!insumo) return res.status(404).send("Insumo no encontrado.");
    insumo.cantidad = insumo.cantidad ?? 1;
    insumo.precioTotal = insumo.precioTotal ?? insumo.precio;
    if (!["VINILO", "ACCESORIO", "OTROS"].includes(insumo.categoria)) insumo.categoria = "OTROS";
    insumo.coloresPermitidos = insumo.coloresPermitidos || [];
    await render(req, res, insumo);
  } catch (e) { next(e); }
});
router.post("/:id/editar", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Insumo no encontrado.");
    const d = datos(req.body), error = validar(d);
    if (error) return render(req, res, { ...d, _id: req.params.id }, error, 400);
    const variantes = d.categoria === "VINILO" ? parseVariantesSeleccionadas(req.body.coloresDetectadosJson) : [];
    const catalogo = await PreferenciasColores.findOne({ userId: req.session.user.id }).lean();
    const claves = new Set((catalogo?.colores || []).map(color => (color.categoria || "") + "|||" + color.nombre));
    if (d.coloresPermitidos.some(key => !claves.has(key))) return render(req, res, { ...d, _id: req.params.id }, "Hay colores asignados que ya no existen. Actualizá la página.", 400);
    const insumo = await Insumo.findByIdAndUpdate(req.params.id, {
      ...d,
      estadoEnlace: "sin_comprobar",
      detalleEnlace: "",
      enlaceVerificadoEn: null
    }, { runValidators: true, returnDocument: "after" });
    if (!insumo) return res.status(404).send("Insumo no encontrado.");
    await guardarVariantesSeleccionadas(req.session.user.id, insumo, variantes);
    req.session.toast = { type: "success", message: "Insumo actualizado correctamente." };
    res.redirect("/insumos");
  } catch (e) { next(e); }
});
router.post("/:id/eliminar", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Insumo no encontrado.");
    const insumo = await Insumo.findByIdAndDelete(req.params.id);
    if (!insumo) return res.status(404).send("Insumo no encontrado.");
    req.session.toast = { type: "error", message: "Insumo eliminado correctamente." };
    res.redirect("/insumos");
  } catch (e) { next(e); }
});
router.actualizarPrecios = actualizarPrecios;
module.exports = router;