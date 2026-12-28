require("dotenv").config();

const dns = require("node:dns");
const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const cron = require("node-cron");
const session = require("express-session");
const { MongoStore } = require("connect-mongo");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const authRoutes = require("./routes/auth");
const requireAuth = require("./middleware/requireAuth");
const csrfProtection = require("./middleware/csrfProtection");
const pedidosRoutes = require("./routes/pedidos");
const insumosRoutes = require("./routes/insumos");
const proveedoresRoutes = require("./routes/proveedores");
const paquetesRoutes = require("./routes/paquetes");
const cotizarRoutes = require("./routes/cotizar");
const menuRoutes = require("./routes/menu");
const planificadorRoutes = require("./routes/planificador");
const comprasRoutes = require("./routes/compras");
const objetivosRoutes = require("./routes/objetivos");
const finanzasRoutes = require("./routes/finanzas");
const actividadRoutes = require("./routes/actividad");
const ActivityLog = require("./models/ActivityLog");
const PreferenciasMenu = require("./models/PreferenciasMenu");
const PreferenciasPlanificador = require("./models/PreferenciasPlanificador");
const PreferenciasColores = require("./models/PreferenciasColores");
const Insumo = require("./models/Insumo");
const { safeUrl } = require("./services/extractorProductos");
const Pedido = require("./models/Pedido");
const Counter = require("./models/Counter");
const User = require("./models/User");

const app = express();
const PORT = process.env.PORT || 3000;

// Opcional: permite usar DNS públicos para resolver registros SRV de MongoDB Atlas.
// En .env: DNS_SERVERS=1.1.1.1,8.8.8.8
if (process.env.DNS_SERVERS) {
  const dnsServers = process.env.DNS_SERVERS.split(",").map((server) => server.trim()).filter(Boolean);
  if (dnsServers.length > 0) {
    try {
      dns.setServers(dnsServers);
      console.log("Servidores DNS configurados:", dnsServers.join(", "));
    } catch (error) {
      console.error("No se pudieron configurar los servidores DNS:", error.message);
      process.exit(1);
    }
  }
}

if (!process.env.MONGODB_URI || !process.env.SESSION_SECRET) {
  console.error("Faltan MONGODB_URI o SESSION_SECRET en el archivo .env");
  process.exit(1);
}

if (process.env.SESSION_SECRET.length < 32) {
  console.error("SESSION_SECRET debe tener al menos 32 caracteres.");
  process.exit(1);
}

// Si se ejecuta detrás de un proxy HTTPS de confianza, configurar TRUST_PROXY=1.
// No habilitarlo indiscriminadamente en servidores expuestos directamente.
if (process.env.TRUST_PROXY === "1") {
  app.set("trust proxy", 1);
}

app.set("view engine", "ejs");
app.set("views", "./views");
app.disable("x-powered-by");
app.use(helmet());
app.use(express.urlencoded({ extended: false, limit: "50kb" }));
app.use(express.static("public"));

app.use(session({
  name: "sistema_calcos.sid",
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({
    mongoUrl: process.env.MONGODB_URI,
    collectionName: "sessions",
    ttl: 60 * 60 * 8
  }),
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 1000 * 60 * 60 * 8
  }
}));

// Debe ejecutarse después del parser y del middleware de sesiones.
app.use(csrfProtection);

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: "Demasiados intentos. Esperá unos minutos y volvé a intentar."
});

const resetPedidosLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: "Demasiados intentos de reinicio. Esperá 15 minutos antes de volver a intentar."
});

app.use((req, res, next) => {
  res.locals.currentUser = req.session.user || null;
  res.locals.toast = null;

  // Las notificaciones se muestran una sola vez después de una redirección.
  if (req.method === "GET" && req.session.toast) {
    res.locals.toast = req.session.toast;
    delete req.session.toast;
  }

  next();
});



// Registra operaciones exitosas sin almacenar contraseñas, contactos ni sesiones.
function registrarActividad(req, res, next) {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method) || !req.session?.user) return next();

  const requestPath = String(req.path || "").slice(0, 240);
  if (/^\/(login|logout|actividad)(\/|$)/.test(requestPath)) return next();
  // La eliminación de pedidos registra su actividad antes de responder.
  if (/^\/pedidos\/[a-f\d]{24}\/eliminar$/i.test(requestPath)) return next();
  if (/\/(extraer|verificar-enlaces|recargar|actualizar-precios|organizacion|orden)(\/|$)/.test(requestPath)) return next();

  const partes = requestPath.split("/").filter(Boolean);
  const section = partes[0] || "sistema";
  const idMatch = requestPath.match(/\/([a-f\d]{24})(?:\/|$)/i);
  const entityId = idMatch ? idMatch[1] : "";
  const suffix = partes[partes.length - 1] || "";
  const labels = {
    pedidos: "pedido", insumos: "insumo", compras: "compra",
    paquetes: "paquete", proveedores: "proveedor", ajustes: "configuración",
    planificador: "jornada laboral", finanzas: "finanzas"
  };
  const entityType = labels[section] || section;
  const fieldLabels = {
    estado: "estado", prioridad: "prioridad", estadoPago: "estado de pago",
    montoAbonado: "monto abonado", medioPago: "medio de pago", precio: "precio",
    cantidad: "cantidad", recibido: "recepción", proveedor: "proveedor",
    fechaProgramada: "fecha programada", fechaCompra: "fecha de compra",
    total: "total", categoria: "categoría", unidad: "unidad",
    diaCompra: "día de compra", horariosJson: "horarios", coloresJson: "colores"
  };
  const fields = Object.entries(req.body || {})
    .filter(([key]) => Boolean(fieldLabels[key]))
    .map(([key, value]) => {
      if (["horariosJson", "coloresJson"].includes(key)) return fieldLabels[key];
      if (!["string", "number", "boolean"].includes(typeof value)) return fieldLabels[key];
      const safeValue = String(value).trim().slice(0, 60);
      return safeValue ? fieldLabels[key] + ": " + safeValue : fieldLabels[key];
    });
  let action = "actualizacion";
  let verb = "Actualizó";

  if (/reiniciar-pedidos/.test(requestPath)) {
    action = "eliminacion";
    verb = "Reinició";
  } else if (suffix === "eliminar" || suffix === "eliminar-registros" || req.method === "DELETE") {
    action = "eliminacion";
    verb = "Eliminó";
  } else if (suffix === "editar" || (section === "proveedores" && suffix === "actualizar")) {
    action = "edicion";
    verb = "Editó";
  } else if (req.method === "POST" && (requestPath === "/" + section || (section === "pedidos" && partes.length === 1))) {
    action = "creacion";
    verb = "Creó";
  } else if (suffix === "prioridad") {
    verb = "Cambió la prioridad de";
  } else if (suffix === "recepcion") {
    verb = "Actualizó la recepción de";
  } else if (suffix === "marcar") {
    verb = "Actualizó";
  }

  let summary;
  if (section === "ajustes" && suffix === "reiniciar-pedidos") {
    summary = "Reinició los pedidos y restableció la numeración";
  } else {
    summary = verb + " " + entityType;
    if (entityId) summary += " (" + entityId.slice(0, 8) + ")";
  }
  if (fields.length && action !== "eliminacion") summary += " · Campos: " + fields.join(", ");

  const actor = req.session.user;
  res.once("finish", () => {
    if (res.statusCode < 200 || res.statusCode >= 400) return;
    ActivityLog.create({
      actorId: actor.id,
      actorName: String(actor.name || "Usuario").slice(0, 120),
      section,
      action,
      entityType,
      entityId,
      summary: summary.slice(0, 240),
      path: requestPath,
      fields: fields.slice(0, 20)
    }).catch(error => console.error("[Actividad] No se pudo guardar el registro:", error.message));
  });
  next();
}

app.use(registrarActividad);

// Orden personalizado del menú lateral, guardado por usuario.
const MENU_ITEMS = [
  { id: "pedidos", label: "Pedidos", icon: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3.5" width="14" height="17" rx="2"/><path d="M9 3.5h6v3H9zM9 11h6M9 15h6M9 18h3"/></svg>', href: "/pedidos" },
  { id: "insumos", label: "Insumos y materiales", icon: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m4.5 7.7 7.5 4.4 7.5-4.4M12 12.1V21M8 5.3l8 4.6"/></svg>', href: "/insumos" },
  { id: "proveedores", label: "Proveedores", icon: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h11v11H3zM14 11h4l3 3v4h-7z"/><circle cx="7.5" cy="18.5" r="1.8"/><circle cx="17.5" cy="18.5" r="1.8"/><path d="M6 10h5M6 13h3"/></svg>', href: "/proveedores" },
  { id: "compras", label: "Compras", icon: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4h2l2.2 11.2a2 2 0 0 0 2 1.6h8.5a2 2 0 0 0 1.9-1.4L21 9H6"/><circle cx="10" cy="20" r="1"/><circle cx="18" cy="20" r="1"/><path d="M9 12h9"/></svg>', href: "/compras" },
  { id: "finanzas", label: "Finanzas", icon: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19V5M4 19h17"/><path d="m7 15 4-4 3 2 6-7"/></svg>', href: "/finanzas" },
  { id: "paquetes", label: "Paquetes y servicios", icon: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m4.5 7.7 7.5 4.4 7.5-4.4M12 12.1V21"/></svg>', href: "/paquetes" },
  { id: "actividad", label: "Actividad", icon: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg>', href: "/actividad" },
  { id: "cotizar", label: "Calculadora de corte", icon: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20 19.5 4.5M6.5 4.5h13v13"/><path d="M4 9V4h5M15 20h5v-5"/><path d="M8 16h.01M12 12h.01"/></svg>', href: "/calculadora" }
];

app.use(async (req, res, next) => {
  if (!req.session.user) {
    res.locals.menuItems = MENU_ITEMS;
    return next();
  }
  try {
    const preferencias = await PreferenciasMenu.findOne({ userId: req.session.user.id }).lean();
    const orden = [...new Set((preferencias?.orden || []).map((id) => id === "objetivos" ? "finanzas" : id))];
    const porId = new Map(MENU_ITEMS.map((item) => [item.id, item]));
    res.locals.menuItems = [
      ...orden.map((id) => porId.get(id)).filter(Boolean),
      ...MENU_ITEMS.filter((item) => !orden.includes(item.id))
    ];
    next();
  } catch (error) {
    next(error);
  }
});

app.get("/", (req, res) => {
  if (req.session.user) return res.redirect("/pedidos");
  res.redirect("/login");
});

app.use("/", authRoutes(loginLimiter));

app.post("/ajustes/colores", requireAuth, async (req, res, next) => {
  const wantsJson = req.get("X-Requested-With") === "XMLHttpRequest";
  const fail = (message, status = 400) => {
    if (wantsJson) return res.status(status).json({ ok: false, message });
    req.session.toast = { type: "error", message };
    return res.redirect("/ajustes");
  };
  try {
    let payload;
    try { payload = JSON.parse(String(req.body.coloresJson || "{}")); } catch { payload = null; }
    const colores = Array.isArray(payload) ? payload : payload?.colores;
    const categorias = Array.isArray(payload?.categorias) ? payload.categorias : [];
    if (!Array.isArray(colores) || colores.length > 100 || categorias.length > 30) {
      return fail("La lista de colores no es válida.");
    }
    const categoriasNormalizadas = [...new Set(categorias.map(value => String(value || "").trim().replace(/\s+/g, " ").slice(0, 40)).filter(Boolean))];
    const categoriasClaves = new Set(categoriasNormalizadas.map(value => value.toLocaleLowerCase("es")));
    const idsInsumosVinilo = new Set((await Insumo.find({ categoria: "VINILO" }).select("_id").lean()).map(item => String(item._id)));
    const normalizados = [];
    const nombres = new Set();
    for (const item of colores) {
      const nombre = String(item?.nombre || "").trim().replace(/\s+/g, " ").slice(0, 40);
      const categoria = String(item?.categoria || "").trim().replace(/\s+/g, " ").slice(0, 40);
      const hex = String(item?.hex || "").trim().toUpperCase();
      const grupoInsumo = categoria.match(/^__insumo_([a-f\d]{24})$/i);
      const categoriaValida = !categoria || categoriasClaves.has(categoria.toLocaleLowerCase("es")) || (grupoInsumo && idsInsumosVinilo.has(grupoInsumo[1]));
      if (!nombre || !/^#[0-9A-F]{6}$/.test(hex) || !categoriaValida) {
        return fail("Revisá los nombres y códigos de los colores.");
      }
      const clave = categoria.toLocaleLowerCase("es") + "::" + nombre.toLocaleLowerCase("es");
      if (nombres.has(clave)) {
        return fail("No puede haber colores con nombres repetidos.");
      }
      nombres.add(clave);
      normalizados.push({ nombre, categoria, hex });
    }
    const userId = req.session.user.id;
    const preferenciasAnteriores = await PreferenciasColores.findOne({ userId }).lean();
    const coloresAnteriores = preferenciasAnteriores?.colores || [];
    const clavesActualizadas = new Map();
    const clavesValidas = new Set(normalizados.map(color => (color.categoria || "") + "|||" + color.nombre));
    for (const anterior of coloresAnteriores) {
      const claveAnterior = String(anterior.categoria || "") + "|||" + String(anterior.nombre || "");
      if (clavesValidas.has(claveAnterior)) continue;
      const candidatos = normalizados.filter(color =>
        color.nombre.toLocaleLowerCase("es") === String(anterior.nombre || "").toLocaleLowerCase("es") &&
        color.hex === String(anterior.hex || "").toUpperCase()
      );
      const destino = candidatos.length === 1 ? candidatos[0] : candidatos.find(color => !color.categoria);
      if (!destino) continue;
      const claveNueva = (destino.categoria || "") + "|||" + destino.nombre;
      if (claveAnterior !== claveNueva) clavesActualizadas.set(claveAnterior, claveNueva);
    }
    const insumosConColores = await Insumo.find({ categoria: "VINILO" });
    for (const insumo of insumosConColores) {
      const actuales = new Set(insumo.coloresPermitidos || []);
      const antes = [...actuales];
      for (const [anterior, nueva] of clavesActualizadas) {
        if (actuales.has(anterior)) { actuales.delete(anterior); actuales.add(nueva); }
      }
      for (const clave of [...actuales]) {
        if (!clavesValidas.has(clave)) actuales.delete(clave);
      }
      if (antes.length !== actuales.size || antes.some(clave => !actuales.has(clave))) {
        insumo.coloresPermitidos = [...actuales];
        await insumo.save();
      }
    }
    await PreferenciasColores.findOneAndUpdate(
      { userId },
      { $set: { colores: normalizados, categorias: categoriasNormalizadas } },
      { upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    if (wantsJson) return res.json({ ok: true, message: "Cambios guardados." });
    req.session.toast = { type: "success", message: "Colores guardados correctamente." };
    res.redirect("/ajustes");
  } catch (error) {
    console.error("[Catálogo de colores] Error al persistir preferencias:", error);
    if (wantsJson) return res.status(500).json({ ok: false, message: process.env.NODE_ENV === "production" ? "El servidor no pudo guardar los colores. Revisá el registro del servidor." : (error.message || "No se pudieron guardar los cambios.") });
    next(error);
  }
});

function decodeColorHtml(value) {
  return String(value || "").replace(/&nbsp;|&#160;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}
function scrapeVinylColors(html) {
  const found = new Map();
  const colorHex = (name) => {
    const value = String(name || "").toLocaleLowerCase("es");
    const map = { negro:"#202020", black:"#202020", blanco:"#FFFFFF", white:"#FFFFFF", rojo:"#D62828", red:"#D62828", azul:"#1769AA", blue:"#1769AA", amarillo:"#F5D328", yellow:"#F5D328", verde:"#238B45", green:"#238B45", naranja:"#F28C28", orange:"#F28C28", violeta:"#7546A8", purple:"#7546A8", morado:"#7546A8", rosa:"#E889B5", pink:"#E889B5", gris:"#888888", gray:"#888888", grey:"#888888", plata:"#BFC3C7", silver:"#BFC3C7", dorado:"#C6A04A", gold:"#C6A04A", celeste:"#72B9E8", turquoise:"#40B8B0", turquesa:"#40B8B0" };
    for (const [key, hex] of Object.entries(map)) if (new RegExp("(^|[^a-z])" + key + "([^a-z]|$)", "i").test(value)) return hex;
    return "#B8B8B8";
  };
  const add = (rawName, rawHex = "") => {
    const nombre = decodeColorHtml(String(rawName || "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim().slice(0, 40);
    if (!nombre || /^(seleccionar|elegir|color|modelo|variante|choose|select|sin stock)$/i.test(nombre)) return;
    const hexMatch = String(rawHex).match(/#(?:[0-9a-f]{3}|[0-9a-f]{6})\b/i);
    let hex = hexMatch ? hexMatch[0].toUpperCase() : colorHex(nombre);
    if (hex.length === 4) hex = "#" + [...hex.slice(1)].map(ch => ch + ch).join("").toUpperCase();
    const key = nombre.toLocaleLowerCase("es");
    if (!found.has(key)) found.set(key, { nombre, hex });
  };

  const getSelectType = (attrs, before) => {
    const attrType = attrs.match(/(?:name|id|class|aria-label|data-option-name|data-attribute-name)=["'][^"']*(color|colour|modelo|model)[^"']*["']/i);
    if (attrType) return /modelo|model/i.test(attrType[1]) ? "Modelo" : "Color";

    // Leer el label asociado inmediatamente antes del select, no palabras
    // encontradas en cualquier parte de la ficha.
    const lastOpen = before.toLowerCase().lastIndexOf("<label");
    const lastClose = before.toLowerCase().lastIndexOf("</label>");
    let labelHtml = "";
    if (lastOpen > lastClose) {
      labelHtml = before.slice(lastOpen).replace(/^<label\b[^>]*>/i, "");
    } else if (lastClose >= 0) {
      const open = before.toLowerCase().lastIndexOf("<label", lastClose);
      if (open >= 0) labelHtml = before.slice(open).replace(/^<label\b[^>]*>/i, "").replace(/<\/label>[\s\S]*$/i, "");
    }
    const label = decodeColorHtml(labelHtml.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim().replace(/:$/, "");
    if (/^modelo$/i.test(label)) return "Modelo";
    if (/^colou?r$/i.test(label)) return "Color";

    // Algunas plantillas asocian el nombre por atributos en el contenedor
    // inmediato; se limita la lectura a una ventana pequeña del selector.
    const nearby = before.slice(-220);
    const nearbyLabel = nearby.match(/(?:^|>|\s)(Color|Modelo)\s*:?\s*(?:<\/(?:span|strong|div|p)>[\s]*)*$/i);
    if (nearbyLabel) return /^modelo$/i.test(nearbyLabel[1]) ? "Modelo" : "Color";
    return "";
  };

  const selectRe = /<select\b([^>]*)>([\s\S]*?)<\/select>/gi;
  const selects = [];
  let match;
  while ((match = selectRe.exec(html))) {
    const before = html.slice(Math.max(0, match.index - 700), match.index);
    const tipo = getSelectType(match[1], before);
    if (tipo) selects.push({ html: match[2], tipo });
  }

  // Un producto tiene un único atributo de variante relevante para este
  // importador. Si existe MODELO, priorizarlo; de lo contrario usar COLOR.
  const selected = selects.find(item => item.tipo === "Modelo")
    || selects.find(item => item.tipo === "Color");
  const tipo = selected?.tipo || "";

  if (selected) {
    const options = selected.html.match(/<option\b[^>]*>[\s\S]*?<\/option>/gi) || [];
    for (const option of options) {
      const label = (option.match(/>([\s\S]*?)<\/option>/i) || [])[1] || "";
      const value = (option.match(/\bvalue=["']([^"']+)["']/i) || [])[1] || "";
      const optionName = label.replace(/<[^>]*>/g, " ").trim() || value;
      const hex = (option.match(/(?:data-color|data-hex|style)=["'][^"']*(#[0-9a-f]{3,6})/i) || [])[1] || "";
      add(optionName, hex);
    }
  } else {
    // Respaldo para proveedores que publican swatches sin un <select>.
    const swatchRe = /<(?:button|a|label|li|span)\b([^>]*(?:data-option-name|data-attribute-name|data-option)=["']color["'][^>]*)>/gi;
    while ((match = swatchRe.exec(html))) {
      const attrs = match[1];
      const name = (attrs.match(/(?:data-option-value|data-value|aria-label|title)=["']([^"']+)["']/i) || [])[1];
      const hex = (attrs.match(/(?:data-color|data-hex|background-color\s*:)\s*["']?([^;"']+)/i) || [])[1] || "";
      if (name) add(name, hex);
    }
  }
  return { tipo: tipo || "Color", variantes: [...found.values()].slice(0, 100) };
}

app.post("/ajustes/colores/extraer", requireAuth, async (req, res) => {
  try {
    const id = String(req.body.insumoId || "");
    if (!/^[a-f\d]{24}$/i.test(id)) return res.status(400).json({ ok: false, message: "Seleccioná un insumo válido." });
    const insumo = await Insumo.findOne({ _id: id, categoria: "VINILO" }).lean();
    if (!insumo) return res.status(404).json({ ok: false, message: "No se encontró ese insumo VINILO." });
    if (!insumo.urlProveedor) return res.status(400).json({ ok: false, message: "Este insumo no tiene una URL de producto cargada." });
    const url = safeUrl(insumo.urlProveedor);
    const response = await fetch(url.toString(), {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; SistemaCalcos/1.0)", Accept: "text/html,application/xhtml+xml" },
      redirect: "manual",
      signal: AbortSignal.timeout(18000)
    });
    if (response.status >= 300 && response.status < 400) return res.status(422).json({ ok: false, message: "El proveedor redirigió la consulta. Actualizá la URL del insumo con el enlace final." });
    if (!response.ok) return res.status(502).json({ ok: false, message: "El proveedor no permitió consultar el producto (HTTP " + response.status + ")." });
    if (!/^text\/(html|xhtml)\b/i.test(response.headers.get("content-type") || "")) return res.status(422).json({ ok: false, message: "El enlace del insumo no devolvió una página HTML." });
    const html = await response.text();
    if (html.length > 5000000) return res.status(413).json({ ok: false, message: "La página del proveedor es demasiado grande para analizarla." });
    const resultadoVariantes = scrapeVinylColors(html);
    const colores = resultadoVariantes.variantes;
    if (!colores.length) return res.status(422).json({ ok: false, message: "No pude detectar las opciones de color o modelo de este producto. El proveedor puede estar cargándolas dinámicamente." });
    return res.json({ ok: true, insumo: insumo.nombre, proveedor: insumo.proveedor || url.hostname, tipo: resultadoVariantes.tipo, colores });
  } catch (error) {
    console.error("[Catálogo de colores] Error al extraer colores:", error);
    return res.status(502).json({ ok: false, message: error.message || "No se pudieron extraer los colores del proveedor." });
  }
});

app.post("/ajustes/reiniciar-pedidos", requireAuth, resetPedidosLimiter, async (req, res, next) => {
  const wantsJson = req.get("X-Requested-With") === "XMLHttpRequest";
  try {
    const password = String(req.body.password || "");
    if (!password) {
      return res.status(400).json({ ok: false, message: "Ingresá tu contraseña para confirmar el reinicio." });
    }

    const user = await User.findById(req.session.user.id).select("passwordHash");
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ ok: false, message: "La contraseña no es correcta. No se modificó ningún pedido." });
    }

    let deletedCount = 0;
    const transaction = await mongoose.startSession();
    try {
      await transaction.withTransaction(async () => {
        const result = await Pedido.deleteMany({}).session(transaction);
        deletedCount = result.deletedCount || 0;
        await Counter.findOneAndUpdate(
          { _id: "pedidos" },
          { $set: { seq: 0 } },
          { upsert: true, returnDocument: "after", setDefaultsOnInsert: true, session: transaction }
        );
      });
    } finally {
      await transaction.endSession();
    }

    const message = "Reinicio completado: " + deletedCount + " pedidos eliminados y numeración restablecida desde #00001.";
    req.session.toast = { type: "success", message };
    if (wantsJson) return res.json({ ok: true, message });
    return res.redirect("/ajustes");
  } catch (error) {
    if (wantsJson) {
      console.error("[Reinicio de pedidos] Error:", error);
      return res.status(500).json({ ok: false, message: "No se pudo completar el reinicio. No vuelvas a intentarlo hasta verificar el estado de los pedidos." });
    }
    next(error);
  }
});

app.get("/ajustes", requireAuth, async (req, res, next) => {
  try {
    const [settings, preferenciasColores, insumosVinilo] = await Promise.all([PreferenciasPlanificador.findOneAndUpdate(
      { userId: req.session.user.id },
      { $setOnInsert: { diaCompra: 3, diasCompra: [3], horarios: [{ dias: [1, 2, 3, 4, 5], horaInicio: "09:00", horaFin: "18:00" }], diasLaborables: [1, 2, 3, 4, 5], horaInicio: "09:00", horaFin: "18:00" } },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
     ).lean(), PreferenciasColores.findOne({ userId: req.session.user.id }).lean(), Insumo.find({ categoria: "VINILO" }).select("nombre proveedor urlProveedor").sort({ nombre: 1 }).lean()]);
    const horariosLaborales = Array.isArray(settings.horarios) && settings.horarios.length
      ? settings.horarios.map(item => ({ dias: Array.isArray(item.dias) ? item.dias : [], horaInicio: item.horaInicio || "09:00", horaFin: item.horaFin || "18:00" }))
      : [{ dias: settings.diasLaborables || [1, 2, 3, 4, 5], horaInicio: settings.horaInicio || "09:00", horaFin: settings.horaFin || "18:00" }];
    res.render("ajustes", { settings, colores: preferenciasColores?.colores || [], categoriasColores: preferenciasColores?.categorias || [], insumosVinilo, horariosLaborales, dias: ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"] });
  } catch (error) { next(error); }
});

// Compatibilidad: las URLs antiguas de Inicio llevan directamente a Pedidos.
app.use("/panel", requireAuth, (req, res) => res.redirect(301, "/pedidos"));



app.use("/pedidos", pedidosRoutes);
app.use("/detalles", (req, res) => res.redirect(301, "/pedidos"));
app.use("/insumos", insumosRoutes);
app.use("/proveedores", proveedoresRoutes);
app.use("/paquetes", paquetesRoutes);
app.use("/calculadora", cotizarRoutes);
// Redirecciones de compatibilidad para las URLs anteriores.
app.use("/pedido", (req, res) => res.redirect(301, "/pedidos" + req.url));

app.use("/cotizar", (req, res) => res.redirect(301, "/calculadora" + req.url));

app.use("/menu", menuRoutes);
app.use("/planificador", planificadorRoutes);
app.use("/compras", comprasRoutes);
app.use("/finanzas/objetivos", objetivosRoutes);
app.use("/finanzas", finanzasRoutes);
app.use("/actividad", actividadRoutes);
// Objetivos existe únicamente dentro de Finanzas: /finanzas/objetivos.

app.use((req, res) => {
  res.status(404).send("Página no encontrada.");
});

// Evita enviar trazas y detalles internos al navegador.
app.use((error, req, res, next) => {
  console.error("Error de la aplicación:", error);
  if (res.headersSent) return next(error);
  res.status(500).send(
    process.env.NODE_ENV === "production"
      ? "Ocurrió un error interno. Intentá nuevamente más tarde."
      : "Ocurrió un error interno. Revisá la consola del servidor."
  );
});

mongoose.connect(process.env.MONGODB_URI)
  .then(() => {
    cron.schedule("0 0 * * *", async () => {
      console.log("[Precios] Iniciando actualización automática diaria.");
      try {
        const resultado = await insumosRoutes.actualizarPrecios();
        console.log("[Precios] Actualización automática finalizada:", resultado);
      } catch (error) {
        console.error("[Precios] Falló la actualización automática:", error);
      }
    }, { timezone: "America/Argentina/Buenos_Aires" });

    cron.schedule("0 0 * * *", async () => {
      const limite = new Date(Date.now() - 7 * 86400000);
      try {
        const resultado = await Pedido.updateMany({
          archivadoEn: null,
          estado: { $in: ["Entregado", "Cancelado"] },
          $or: [
            { estadoFinalizadoEn: { $lte: limite } },
            { estadoFinalizadoEn: null, updatedAt: { $lte: limite } }
          ]
        }, { $set: { archivadoEn: new Date() } });
        if (resultado.modifiedCount) console.log("[Pedidos] " + resultado.modifiedCount + " pedidos archivados automáticamente.");
      } catch (error) { console.error("[Pedidos] Falló el archivado automático:", error); }
    }, { timezone: "America/Argentina/Buenos_Aires" });
    console.log("Archivado automático de pedidos entregados/cancelados programado a los 7 días.");
    console.log("Actualización automática de precios programada todos los días a las 00:00 (Argentina).");
    app.listen(PORT, () => console.log(`Sistema Calcos disponible en http://localhost:${PORT}`));
  })
  .catch((error) => {
    console.error("No se pudo conectar con MongoDB:", error.message);
    process.exit(1);
  });
