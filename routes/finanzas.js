const express = require("express");
const Pedido = require("../models/Pedido");
const Insumo = require("../models/Insumo");
const Paquete = require("../models/Paquete");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const [pedidosRaw, insumos, paquetes] = await Promise.all([
      Pedido.find({ estado: { $ne: "Cancelado" } }).sort({ fechaPedido: -1, numero: -1 }).lean(),
      Insumo.find().sort({ nombre: 1 }).lean(),
      Paquete.find().sort({ orden: 1, nombre: 1 }).lean()
    ]);

    const insumosPorId = new Map(insumos.map(item => [String(item._id), item]));
    const materialesMap = new Map();
    const pedidos = pedidosRaw.map(pedido => {
      // Cada pedido aporta 1 metro por cada combinación de insumo/color,
      // aunque el mismo color aparezca repetido dentro de ese pedido.
      const usadosEnPedido = new Set();
      let costoMateriales = 0;
      for (const vinilo of (pedido.vinilos || [])) {
        const insumoId = String(vinilo.insumoId || "");
        const color = String(vinilo.colorCategoria || "") + "|||" + String(vinilo.colorNombre || "");
        const clavePedido = insumoId + "::" + color;
        if (!insumoId || !vinilo.colorNombre || usadosEnPedido.has(clavePedido)) continue;
        usadosEnPedido.add(clavePedido);

        const insumo = insumosPorId.get(insumoId);
        const clave = insumoId + "::" + color;
        const actual = materialesMap.get(clave) || {
          clave, insumoId, insumo: insumo?.nombre || vinilo.insumoNombre || "Insumo eliminado",
          color: vinilo.colorNombre, categoriaColor: vinilo.colorCategoria || "",
          metros: 0, precioMetro: Number(insumo?.precio || 0), costo: 0, sinPrecio: !insumo
        };
        actual.metros += 1;
        actual.costo = actual.metros * actual.precioMetro;
        actual.sinPrecio = !insumo || !Number.isFinite(actual.precioMetro);
        materialesMap.set(clave, actual);
        costoMateriales += Number(insumo?.precio || 0);
      }
      return {
        ...pedido,
        costoMateriales,
        ganancia: Number(pedido.precio || 0) - costoMateriales,
        abonado: Number(pedido.montoAbonado || 0),
        paqueteNombre: pedido.paqueteNombre || "Sin paquete"
      };
    });

    const materiales = [...materialesMap.values()].sort((a,b) =>
      a.insumo.localeCompare(b.insumo, "es") || a.color.localeCompare(b.color, "es")
    );
    const costoTotal = materiales.reduce((sum, item) => sum + item.costo, 0);
    const facturacion = pedidos.reduce((sum, pedido) => sum + Number(pedido.precio || 0), 0);
    const cobrado = pedidos.reduce((sum, pedido) => sum + Math.min(Number(pedido.precio || 0), pedido.abonado), 0);
    const ganancia = facturacion - costoTotal;
    const margen = facturacion > 0 ? ganancia / facturacion * 100 : 0;

    const porPaqueteMap = new Map();
    for (const pedido of pedidos) {
      const key = pedido.paqueteNombre;
      const row = porPaqueteMap.get(key) || { nombre: key, cantidad: 0, facturacion: 0, costo: 0, ganancia: 0 };
      row.cantidad += 1;
      row.facturacion += Number(pedido.precio || 0);
      row.costo += pedido.costoMateriales;
      row.ganancia += pedido.ganancia;
      porPaqueteMap.set(key, row);
    }
    const paquetesResumen = [...porPaqueteMap.values()].sort((a,b) => b.facturacion - a.facturacion);
    const faltantes = materiales.filter(item => item.sinPrecio || item.precioMetro <= 0);

    const money = value => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 2 }).format(Number(value) || 0);
    res.render("finanzas", {
      money,
      pedidos, materiales, paquetesResumen, paquetes,
      resumen: { pedidos: pedidos.length, costoTotal, facturacion, cobrado, ganancia, margen },
      faltantes
    });
  } catch (error) { next(error); }
});

module.exports = router;
