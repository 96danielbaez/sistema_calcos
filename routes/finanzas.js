const express = require("express");
const Pedido = require("../models/Pedido");
const Insumo = require("../models/Insumo");
const Objetivo = require("../models/Objetivo");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const pedidos = await Pedido.find().lean();
    const pedidosFinanzas = pedidos.filter(pedido => pedido.estado !== "Cancelado");
    const insumos = await Insumo.find().sort({ nombre: 1 }).lean();
    const insumosPorId = new Map(insumos.map(item => [String(item._id), item]));
    // fechaPedido se guarda como fecha calendario a las 00:00 UTC.
    // Calcular los períodos con el día de Argentina, no con la zona horaria del servidor.
    const ahora = new Date();
    const partesArgentina = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Argentina/Buenos_Aires",
      year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(ahora);
    const fechaArgentina = Object.fromEntries(partesArgentina.map(parte => [parte.type, parte.value]));
    const hoyISO = `${fechaArgentina.year}-${fechaArgentina.month}-${fechaArgentina.day}`;
    const [anioHoy, mesHoy, diaHoy] = hoyISO.split("-").map(Number);
    const hoyUTC = new Date(Date.UTC(anioHoy, mesHoy - 1, diaHoy));
    const inicioSemanaUTC = new Date(hoyUTC);
    inicioSemanaUTC.setUTCDate(inicioSemanaUTC.getUTCDate() - ((inicioSemanaUTC.getUTCDay() + 6) % 7));
    const inicioMesUTC = new Date(Date.UTC(anioHoy, mesHoy - 1, 1));
    const fechaKey = date => date.toISOString().slice(0, 10);
    const parseFechaISO = value => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return null;
      const [year, month, day] = value.split("-").map(Number);
      const date = new Date(Date.UTC(year, month - 1, day));
      return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? value : null;
    };
    const desde = parseFechaISO(req.query.desde);
    const hasta = parseFechaISO(req.query.hasta);
    const personalizadoActivo = req.query.periodo === "personalizado" && desde && hasta && desde <= hasta;
    const iniciosPeriodo = { dia: hoyISO, semana: fechaKey(inicioSemanaUTC), mes: fechaKey(inicioMesUTC) };
    const perteneceAlPeriodo = (pedido, periodo) => {
      const fecha = new Date(pedido.fechaPedido);
      if (Number.isNaN(fecha.getTime())) return false;
      const fechaPedidoISO = fechaKey(fecha);
      if (periodo === "personalizado") return Boolean(personalizadoActivo && fechaPedidoISO >= desde && fechaPedidoISO <= hasta);
      return Boolean(iniciosPeriodo[periodo] && fechaPedidoISO >= iniciosPeriodo[periodo] && fechaPedidoISO <= hoyISO);
    };
    const materialesMap = new Map();
    const materialesPorPeriodo = {
      dia: new Map(), semana: new Map(), mes: new Map(), personalizado: new Map()
    };

    const pedidosDetalleFinanzas = pedidosFinanzas.map(pedido => {
      const usados = new Set();
      let costoMateriales = 0;
      for (const vinilo of (pedido.vinilos || [])) {
        const insumoId = String(vinilo.insumoId || "");
        const color = String(vinilo.colorCategoria || "") + "|||" + String(vinilo.colorNombre || "");
        const clave = insumoId + "::" + color;
        if (!insumoId || !vinilo.colorNombre || usados.has(clave)) continue;
        usados.add(clave);
        const insumo = insumosPorId.get(insumoId);
        const precioMetro = Number(insumo?.precio || 0);
        const material = materialesMap.get(clave) || {
          clave, insumoId, insumo: insumo?.nombre || vinilo.insumoNombre || "Insumo eliminado",
          urlProveedor: insumo?.urlProveedor || "",
          proveedor: insumo?.proveedor || "",
          color: vinilo.colorNombre, categoriaColor: vinilo.colorCategoria || "", unidad: "m",
          metros: 0, precioMetro, costo: 0,
          sinPrecio: !insumo || precioMetro <= 0
        };
        material.metros += 1;
        material.costo = material.metros * material.precioMetro;
        material.sinPrecio = !insumo || !Number.isFinite(material.precioMetro) || material.precioMetro <= 0;
        materialesMap.set(clave, material);
        for (const periodo of Object.keys(materialesPorPeriodo)) {
          if (!perteneceAlPeriodo(pedido, periodo)) continue;
          const mapaPeriodo = materialesPorPeriodo[periodo];
          const materialPeriodo = mapaPeriodo.get(clave) || {
            metros: 0, precioMetro, costo: 0
          };
          materialPeriodo.metros += 1;
          materialPeriodo.costo = materialPeriodo.metros * materialPeriodo.precioMetro;
          mapaPeriodo.set(clave, materialPeriodo);
        }
        costoMateriales += precioMetro;
      }

      // Los componentes del paquete quedan guardados como una foto en el pedido.
      // Así, cambios posteriores del paquete no alteran los costos históricos.
      for (const componente of (pedido.insumos || [])) {
        const insumoId = String(componente.insumoId || "");
        const cantidad = Number(componente.cantidad || 0);
        if (!insumoId || !Number.isFinite(cantidad) || cantidad <= 0) continue;
        const clave = insumoId + "::PAQUETE";
        const insumo = insumosPorId.get(insumoId);
        const precioUnidad = Number(insumo?.precio || 0);
        const material = materialesMap.get(clave) || {
          clave, insumoId, insumo: insumo?.nombre || componente.nombre || "Insumo eliminado",
          urlProveedor: insumo?.urlProveedor || "", proveedor: insumo?.proveedor || "",
          color: "—", categoriaColor: "", unidad: componente.unidad || "unidad",
          metros: 0, precioMetro: precioUnidad, costo: 0,
          sinPrecio: !insumo || precioUnidad <= 0
        };
        material.metros += cantidad;
        material.costo = material.metros * material.precioMetro;
        material.sinPrecio = !insumo || !Number.isFinite(material.precioMetro) || material.precioMetro <= 0;
        materialesMap.set(clave, material);
        for (const periodo of Object.keys(materialesPorPeriodo)) {
          if (!perteneceAlPeriodo(pedido, periodo)) continue;
          const mapaPeriodo = materialesPorPeriodo[periodo];
          const materialPeriodo = mapaPeriodo.get(clave) || {
            metros: 0, precioMetro: precioUnidad, costo: 0
          };
          materialPeriodo.metros += cantidad;
          materialPeriodo.precioMetro = precioUnidad;
          materialPeriodo.costo = materialPeriodo.metros * materialPeriodo.precioMetro;
          mapaPeriodo.set(clave, materialPeriodo);
        }
        costoMateriales += cantidad * precioUnidad;
      }
      return {
        ...pedido,
        periodoDia: perteneceAlPeriodo(pedido, "dia"),
        periodoSemana: perteneceAlPeriodo(pedido, "semana"),
        periodoMes: perteneceAlPeriodo(pedido, "mes"),
        periodoPersonalizado: perteneceAlPeriodo(pedido, "personalizado"),
        costoMateriales,
        ganancia: Number(pedido.precio || 0) - costoMateriales,
        paqueteNombre: pedido.paqueteNombre || "Sin paquete"
      };
    });

    const materialesFinanzas = [...materialesMap.values()].map(material => {
      const porPeriodo = {};
      for (const periodo of Object.keys(materialesPorPeriodo)) {
        const item = materialesPorPeriodo[periodo].get(material.clave);
        porPeriodo[periodo] = item || { metros: 0, costo: 0 };
      }
      return {
        ...material,
        metrosDia: porPeriodo.dia.metros, costoDia: porPeriodo.dia.costo,
        metrosSemana: porPeriodo.semana.metros, costoSemana: porPeriodo.semana.costo,
        metrosMes: porPeriodo.mes.metros, costoMes: porPeriodo.mes.costo,
        metrosPersonalizado: porPeriodo.personalizado.metros, costoPersonalizado: porPeriodo.personalizado.costo
      };
    }).sort((a,b) =>
      a.insumo.localeCompare(b.insumo, "es") || a.color.localeCompare(b.color, "es")
    );
    const costoTotal = materialesFinanzas.reduce((sum, item) => sum + item.costo, 0);
    const facturacion = pedidosFinanzas.reduce((sum, pedido) => sum + Number(pedido.precio || 0), 0);
    const cobrado = pedidosFinanzas.reduce((sum, pedido) => sum + Math.min(Number(pedido.precio || 0), Number(pedido.montoAbonado || 0)), 0);
    const ganancia = facturacion - costoTotal;

    const paquetesMap = new Map();
    for (const pedido of pedidosDetalleFinanzas) {
      const key = pedido.paqueteNombre;
      const row = paquetesMap.get(key) || { nombre: key, cantidad: 0, facturacion: 0, costo: 0, ganancia: 0 };
      row.cantidad += 1;
      row.facturacion += Number(pedido.precio || 0);
      row.costo += pedido.costoMateriales;
      row.ganancia += pedido.ganancia;
      paquetesMap.set(key, row);
    }
    const paquetesResumenFinanzas = [...paquetesMap.values()].sort((a,b) => b.facturacion - a.facturacion);
    const faltantesFinanzas = materialesFinanzas.filter(item => item.sinPrecio || item.precioMetro <= 0);
    const resumenFinanzas = {
      pedidos: pedidosFinanzas.length, costoTotal, facturacion, cobrado, ganancia,
      margen: facturacion > 0 ? ganancia / facturacion * 100 : 0
    };

    // Resumen diario, semanal y mensual según la fecha en que se tomó cada pedido.
    const rentabilidadPorPeriodo = {};
    for (const periodo of ["dia", "semana", "mes", ...(personalizadoActivo ? ["personalizado"] : [])]) {
      const pedidosPeriodo = pedidosDetalleFinanzas.filter(pedido => perteneceAlPeriodo(pedido, periodo));
      const totalFacturacion = pedidosPeriodo.reduce((sum, pedido) => sum + Number(pedido.precio || 0), 0);
      const totalCosto = pedidosPeriodo.reduce((sum, pedido) => sum + Number(pedido.costoMateriales || 0), 0);
      const totalCobrado = pedidosPeriodo.reduce((sum, pedido) => sum + Math.min(Number(pedido.precio || 0), Number(pedido.montoAbonado || 0)), 0);
      const totalGanancia = totalFacturacion - totalCosto;
      rentabilidadPorPeriodo[periodo] = {
        margen: totalFacturacion > 0 ? totalGanancia / totalFacturacion * 100 : 0,
        facturacion: totalFacturacion, cobrado: totalCobrado, costo: totalCosto,
        ganancia: totalGanancia, pedidos: pedidosPeriodo.length
      };
    }

    const periodoSeleccionado = personalizadoActivo
      ? "personalizado"
      : (["dia", "semana", "mes"].includes(req.query.periodo) ? req.query.periodo : "dia");
    const fechaISO = fecha => [
      fecha.getFullYear(),
      String(fecha.getMonth() + 1).padStart(2, "0"),
      String(fecha.getDate()).padStart(2, "0")
    ].join("-");
    const desdeSeleccionado = personalizadoActivo
      ? req.query.desde
      : iniciosPeriodo[periodoSeleccionado];
    const hastaSeleccionado = personalizadoActivo
      ? req.query.hasta
      : hoyISO;

    const objetivos = await Objetivo.find({ userId: req.session.user.id }).sort({ createdAt: -1, _id: -1 }).lean();
    const hoyObjetivos = new Date(Date.UTC(anioHoy, mesHoy - 1, diaHoy));
    const dentroDelPeriodoObjetivo = (fecha, periodo) => {
      const date = new Date(fecha);
      if (Number.isNaN(date.getTime())) return false;
      const key = date.toISOString().slice(0, 10);
      const todayKey = hoyObjetivos.toISOString().slice(0, 10);
      if (periodo === "unico") return true;
      if (periodo === "anual") return key.slice(0, 4) === todayKey.slice(0, 4);
      if (periodo === "mensual") return key.slice(0, 7) === todayKey.slice(0, 7);
      const inicio = new Date(hoyObjetivos);
      inicio.setUTCDate(inicio.getUTCDate() - ((inicio.getUTCDay() + 6) % 7));
      return date >= inicio && date <= new Date(hoyObjetivos.getTime() + 86400000 - 1);
    };
    const pedidosParaObjetivos = pedidosDetalleFinanzas.map(p => ({
      _id: String(p._id), numero: p.numero, nombre: p.nombre || "Sin cliente",
      descripcion: p.descripcion || p.paqueteNombre || "Sin descripción",
      fechaPedido: p.fechaPedido, estado: p.estado,
      facturacion: Number(p.precio || 0), ganancia: Number(p.ganancia || 0)
    }));
    const objetivosVista = objetivos.map(objetivo => {
      const excluidos = (objetivo.pedidosExcluidos || []).map(String);
      const pedidosPeriodo = pedidosParaObjetivos
        .filter(p => p.estado !== "Cancelado" && dentroDelPeriodoObjetivo(p.fechaPedido, objetivo.periodo))
        .sort((a,b) => new Date(b.fechaPedido) - new Date(a.fechaPedido));
      const incluidos = pedidosPeriodo.filter(p => !excluidos.includes(p._id));
      const valor = objetivo.tipo === "ahorro"
        ? Number(objetivo.avanceManual || 0)
        : objetivo.tipo === "pedidos" ? incluidos.length
        : incluidos.reduce((sum,p) => sum + Number(p[objetivo.tipo] || 0), 0);
      const actual = Math.max(0, valor);
      return {
        ...objetivo, actual, porcentaje: Math.min(100, actual / objetivo.meta * 100),
        pedidosDetalle: pedidosPeriodo.map(p => ({ ...p, incluido: !excluidos.includes(p._id) })),
        pedidosIncluidos: incluidos.length
      };
    });

    res.render("finanzas", {
      resumenFinanzas, rentabilidadPorPeriodo, pedidosDetalleFinanzas, objetivos: objetivosVista,
      materialesFinanzas, paquetesResumenFinanzas, faltantesFinanzas,
      filtroFinanzas: {
        periodo: periodoSeleccionado,
        desde: desdeSeleccionado,
        hasta: hastaSeleccionado,
        personalizadoActivo: Boolean(personalizadoActivo)
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
