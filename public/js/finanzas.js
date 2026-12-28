// Actualiza únicamente el contenido de Finanzas mediante fetch; conserva scroll y controles globales.
async function applyFinanceFilter(url, button) {
  const content = document.querySelector(".app-content");
  if (!content) { window.location.assign(url.href); return; }
  const scrollY = window.scrollY;
  const originalText = button?.textContent;
  if (button) {
    button.disabled = true;
    button.textContent = "Aplicando…";
    button.setAttribute("aria-busy", "true");
  }
  try {
    const response = await fetch(url.pathname + url.search, {
      method: "GET",
      headers: { "X-Requested-With": "XMLHttpRequest" },
      credentials: "same-origin"
    });
    if (!response.ok) throw new Error("No se pudo actualizar Finanzas.");
    const markup = await response.text();
    const parsed = new DOMParser().parseFromString(markup, "text/html");
    const nextContent = parsed.querySelector(".app-content");
    if (!nextContent) throw new Error("La respuesta no contiene el panel de Finanzas.");
    content.replaceWith(nextContent);
    window.history.pushState({ finance: true }, "", url.pathname + url.search);
    document.dispatchEvent(new Event("finance:refresh"));
    window.scrollTo({ top: scrollY, behavior: "instant" });
  } catch (error) {
    console.error("Error al aplicar el filtro de Finanzas:", error);
    window.location.assign(url.href);
  } finally {
    if (button?.isConnected) {
      button.disabled = false;
      button.textContent = originalText || "Aplicar";
      button.removeAttribute("aria-busy");
    }
  }
}

// Reordenar las tarjetas del resumen financiero mediante arrastrar y soltar.
document.addEventListener("finance:refresh", () => {
  const panel = document.querySelector(".orders-finance-stats");
  if (!panel) return;

  const storageKey = "sistema-calcos:orders-finance-order:v1";
  const cards = () => Array.from(panel.querySelectorAll("[data-finance-card]"));
  let draggedCard = null;

  const saveOrder = () => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(cards().map(card => card.dataset.financeCard)));
    } catch {}
  };

  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
    if (Array.isArray(saved)) {
      const byKey = new Map(cards().map(card => [card.dataset.financeCard, card]));
      saved.forEach(key => {
        const card = byKey.get(key);
        if (card) {
          panel.appendChild(card);
          byKey.delete(key);
        }
      });
      byKey.forEach(card => panel.appendChild(card));
    }
  } catch {}

  cards().forEach(card => {
    card.addEventListener("dragstart", event => {
      draggedCard = card;
      card.classList.add("is-dragging");
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", card.dataset.financeCard);
    });

    card.addEventListener("dragover", event => {
      if (!draggedCard || draggedCard === card) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      const bounds = card.getBoundingClientRect();
      const after = event.clientY > bounds.top + bounds.height / 2;
      panel.insertBefore(draggedCard, after ? card.nextElementSibling : card);
    });

    card.addEventListener("drop", event => {
      if (!draggedCard) return;
      event.preventDefault();
      saveOrder();
    });

    card.addEventListener("dragend", () => {
      card.classList.remove("is-dragging");
      draggedCard = null;
      saveOrder();
    });
  });
});


// Selector compartido para actualizar todas las tarjetas del resumen financiero.
document.addEventListener("finance:refresh", () => {
  const selector = document.getElementById("finance-period");
  const panel = document.querySelector(".orders-finance-stats");
  if (!selector || !panel) return;

  const cards = {
    facturacion: { id: "finance-facturacion", caption: "finance-facturacion-caption", type: "currency" },
    cobrado: { id: "finance-cobrado", caption: "finance-cobrado-caption", type: "currency" },
    materiales: { id: "finance-materiales", caption: "finance-materiales-caption", type: "cost" },
    ganancia: { id: "finance-ganancia", caption: "finance-ganancia-caption", type: "profit" }
  };
  const labels = { dia: "de hoy", semana: "de esta semana", mes: "de este mes", personalizado: "del período seleccionado" };
  const money = number => Number(number || 0).toLocaleString("es-AR", {
    style: "currency", currency: "ARS", maximumFractionDigits: 2
  });
  const number = value => Number(value || 0).toLocaleString("es-AR", { maximumFractionDigits: 1 });

  const update = () => {
    const period = selector.value in labels ? selector.value : "mes";
    const suffix = period === "dia" ? "day" : period === "semana" ? "week" : period === "personalizado" ? "custom" : "month";
    const count = Number(panel.querySelector('[data-finance-card="rentabilidad"]')?.dataset["count" + suffix[0].toUpperCase() + suffix.slice(1)] || 0);

    Object.entries(cards).forEach(([key, config]) => {
      const card = panel.querySelector('[data-finance-card="' + key + '"]');
      const target = document.getElementById(config.id);
      const caption = document.getElementById(config.caption);
      if (!card || !target) return;
      const amount = Number(card.dataset["finance" + suffix[0].toUpperCase() + suffix.slice(1)] || 0);
      if (config.type === "cost") {
        target.textContent = "- " + money(amount);
      } else if (config.type === "profit") {
        target.textContent = (amount >= 0 ? "+ " : "") + money(amount);
        target.classList.toggle("is-positive", amount >= 0);
        target.classList.toggle("is-negative", amount < 0);
      } else {
        target.textContent = money(amount);
      }
      if (caption) caption.textContent = config.type === "currency" && key === "facturacion"
        ? count + " pedidos " + labels[period]
        : config.type === "currency" && key === "cobrado"
          ? "Cobros de pedidos " + labels[period]
          : config.type === "cost"
            ? "Materiales de pedidos " + labels[period]
            : "Facturación menos materiales " + labels[period];
    });

    const profitability = panel.querySelector('[data-finance-card="rentabilidad"]');
    const margin = Number(profitability?.dataset["margin" + suffix[0].toUpperCase() + suffix.slice(1)] || 0);
    const width = Math.max(0, Math.min(100, margin));
    const value = document.getElementById("profitability-value");
    const fill = document.getElementById("profitability-meter-fill");
    const meter = document.getElementById("profitability-meter");
    const caption = document.getElementById("profitability-caption");
    if (value) value.textContent = number(margin) + "%";
    if (fill) fill.style.width = width + "%";
    if (meter) meter.setAttribute("aria-valuenow", String(width));
    if (caption) caption.textContent = count + " pedidos " + labels[period] + " · Ganancia sobre facturación";
  };

  const dateFrom = document.getElementById("finance-date-from");
  const dateTo = document.getElementById("finance-date-to");
  const dateTriggers = Array.from(document.querySelectorAll(".finance-date-trigger"));
  const dateFormatter = new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });
  const parseISODate = value => {
    if (!value) return null;
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day);
  };
  const formatISODate = date => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  const closeCalendars = () => document.querySelectorAll(".finance-date-field.is-open").forEach(field => {
    field.classList.remove("is-open");
    field.querySelector(".finance-calendar")?.setAttribute("hidden", "");
    field.querySelector(".finance-date-trigger")?.setAttribute("aria-expanded", "false");
  });
  const renderCalendar = (field, input, monthDate) => {
    const popup = field.querySelector(".finance-calendar");
    const trigger = field.querySelector(".finance-date-trigger");
    const year = monthDate.getFullYear();
    const month = monthDate.getMonth();
    const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const selected = input.value;
    const today = formatISODate(new Date());
    const cells = [];
    for (let index = 0; index < 42; index++) {
      const dayNumber = index - firstWeekday + 1;
      const date = new Date(year, month, dayNumber);
      const iso = formatISODate(date);
      const outside = date.getMonth() !== month;
      cells.push('<button type="button" class="finance-calendar-day' +
        (iso === selected ? ' is-selected' : '') + (iso === today ? ' is-today' : '') +
        (outside ? ' is-outside' : '') + '" data-date="' + iso + '">' + date.getDate() + '</button>');
    }
    popup.innerHTML = '<div class="finance-calendar-head"><button type="button" class="finance-calendar-nav" data-calendar-move="-1" aria-label="Mes anterior">‹</button><strong class="finance-calendar-month">' +
      new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric" }).format(monthDate) +
      '</strong><button type="button" class="finance-calendar-nav" data-calendar-move="1" aria-label="Mes siguiente">›</button></div>' +
      '<div class="finance-calendar-weekdays"><span>Lun</span><span>Mar</span><span>Mié</span><span>Jue</span><span>Vie</span><span>Sáb</span><span>Dom</span></div>' +
      '<div class="finance-calendar-days">' + cells.join("") + '</div>' +
      '<div class="finance-calendar-foot"><button type="button" class="finance-calendar-today">Ir a hoy</button></div>';
    popup.querySelectorAll("[data-calendar-move]").forEach(button => button.addEventListener("click", () => {
      monthDate.setMonth(monthDate.getMonth() + Number(button.dataset.calendarMove));
      renderCalendar(field, input, monthDate);
    }));
    popup.querySelectorAll("[data-date]").forEach(button => button.addEventListener("click", () => {
      input.value = button.dataset.date;
      const value = field.querySelector(".finance-date-trigger-value");
      if (value) value.textContent = dateFormatter.format(parseISODate(input.value));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      closeCalendars();
    }));
    popup.querySelector(".finance-calendar-today")?.addEventListener("click", () => {
      const now = new Date();
      input.value = formatISODate(now);
      const value = field.querySelector(".finance-date-trigger-value");
      if (value) value.textContent = dateFormatter.format(now);
      input.dispatchEvent(new Event("change", { bubbles: true }));
      closeCalendars();
    });
    trigger?.setAttribute("aria-label", "Elegir fecha " + (input.id.endsWith("from") ? "desde" : "hasta"));
  };
  dateTriggers.forEach(trigger => trigger.addEventListener("click", () => {
    const field = trigger.closest(".finance-date-field");
    const input = document.getElementById(trigger.dataset.dateTarget);
    const popup = field?.querySelector(".finance-calendar");
    if (!field || !input || !popup) return;
    const wasOpen = !popup.hidden;
    closeCalendars();
    if (wasOpen) return;
    field.classList.add("is-open");
    popup.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    const selectedDate = parseISODate(input.value) || new Date();
    renderCalendar(field, input, new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
  }));
  if (!document.documentElement.dataset.financeCalendarDismissBound) {
    document.documentElement.dataset.financeCalendarDismissBound = "true";
    document.addEventListener("click", event => {
      if (!event.target.closest(".finance-date-field")) {
        document.querySelectorAll(".finance-date-field.is-open").forEach(field => {
          field.classList.remove("is-open");
          field.querySelector(".finance-calendar")?.setAttribute("hidden", "");
          field.querySelector(".finance-date-trigger")?.setAttribute("aria-expanded", "false");
        });
      }
    });
  }
  const periodForm = document.getElementById("finance-period-form");
  const presetButtons = Array.from(document.querySelectorAll(".finance-period-option"));
  const setActivePreset = period => {
    presetButtons.forEach(button => {
      const active = button.dataset.period === period;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  };
  presetButtons.forEach(button => button.addEventListener("click", () => {
    const period = button.dataset.period;
    selector.value = period;
    setActivePreset(period);
    const url = new URL(window.location.href);
    url.searchParams.set("periodo", period);
    url.searchParams.delete("desde");
    url.searchParams.delete("hasta");
    applyFinanceFilter(url);
  }));
  [dateFrom, dateTo].forEach(input => input?.addEventListener("change", () => {
    selector.value = "personalizado";
    setActivePreset("");
  }));
  const applySelectedDateRange = () => {
    selector.value = "personalizado";
    setActivePreset("");
    if (!dateFrom?.value || !dateTo?.value || dateFrom.value > dateTo.value) return;
    const url = new URL(window.location.href);
    url.searchParams.set("periodo", "personalizado");
    url.searchParams.set("desde", dateFrom.value);
    url.searchParams.set("hasta", dateTo.value);
    applyFinanceFilter(url);
  };
  [dateFrom, dateTo].forEach(input => input?.addEventListener("change", applySelectedDateRange));
  if (periodForm) periodForm.addEventListener("submit", event => {
    event.preventDefault();
    applySelectedDateRange();
  });
  setActivePreset(selector.value);
  ["pointerdown", "mousedown", "click", "dragstart"].forEach(type =>
    selector.addEventListener(type, event => event.stopPropagation())
  );
  update();
});


// Búsqueda, filtros y ordenamiento del detalle de pedidos.
document.addEventListener("finance:refresh", () => {
  const body = document.getElementById("finance-orders-body");
  if (!body) return;

  const search = document.getElementById("finance-order-search");
  const status = document.getElementById("finance-order-status");
  const sort = document.getElementById("finance-order-sort");
  const direction = document.getElementById("finance-order-direction");
  const count = document.getElementById("finance-order-result-count");
  const total = document.getElementById("finance-orders-total");
  const noResults = document.getElementById("finance-orders-no-results");
  const rows = Array.from(body.querySelectorAll(".finance-order-row"));
  const periodSelector = document.getElementById("finance-period");
  const materialRows = Array.from(document.querySelectorAll(".finance-material-row"));
  const materialsTotal = document.getElementById("finance-materials-total");
  const materialsCaption = document.getElementById("finance-materials-caption");
  const money = value => Number(value || 0).toLocaleString("es-AR", {
    style: "currency", currency: "ARS", maximumFractionDigits: 2
  });
  const pageSizeSelect = document.getElementById("finance-order-page-size");
  const pageSizeStorageKey = "sistema-calcos-finance-order-page-size";
  if (pageSizeSelect) {
    try {
      const savedPageSize = localStorage.getItem(pageSizeStorageKey);
      const validPageSizes = Array.from(pageSizeSelect.options, option => option.value);
      if (savedPageSize && validPageSizes.includes(savedPageSize)) {
        pageSizeSelect.value = savedPageSize;
      }
    } catch (_) {}
  }
  const pagination = document.getElementById("finance-order-pagination");
  const pagePrev = document.getElementById("finance-page-prev");
  const pageNext = document.getElementById("finance-page-next");
  const pageIndicator = document.getElementById("finance-page-indicator");
  let descending = true;
  let currentPage = 1;

  const render = () => {
    const term = (search?.value || "").trim().toLocaleLowerCase("es");
    const selectedStatus = status?.value || "";
    const sortBy = sort?.value || "venta";
    const period = periodSelector?.value || "mes";
    const periodKey = period === "dia" ? "day" : period === "semana" ? "week" : period === "personalizado" ? "custom" : "month";
    const visible = rows.filter(row => {
      if (row.dataset["period" + periodKey[0].toUpperCase() + periodKey.slice(1)] !== "1") return false;
      const number = String(row.dataset.orderNumber || "").toLocaleLowerCase("es");
      const id = String(row.dataset.orderId || "").toLocaleLowerCase("es");
      const padded = number.padStart(5, "0");
      const matchesSearch = !term || number.includes(term) || padded.includes(term) || id.includes(term);
      const matchesStatus = !selectedStatus || row.dataset.orderStatus === selectedStatus;
      return matchesSearch && matchesStatus;
    });

    visible.sort((a, b) => {
      if (sortBy === "default") {
        const comparison = (a.dataset.orderCreatedAt || "").localeCompare(b.dataset.orderCreatedAt || "");
        return descending ? -comparison : comparison;
      }
      if (sortBy === "fecha") {
        const comparison = (a.dataset.orderDate || "").localeCompare(b.dataset.orderDate || "");
        return descending ? -comparison : comparison;
      }
      const key = sortBy === "venta" ? "orderSale" : sortBy === "materiales" ? "orderMaterials" : "orderProfit";
      const difference = Number(a.dataset[key] || 0) - Number(b.dataset[key] || 0);
      return descending ? -difference : difference;
    });

    const pageSize = Math.max(1, Number(pageSizeSelect?.value || 30));
    const pageCount = Math.max(1, Math.ceil(visible.length / pageSize));
    currentPage = Math.min(currentPage, pageCount);
    const start = (currentPage - 1) * pageSize;
    const pageRows = visible.slice(start, start + pageSize);

    rows.forEach(row => { row.hidden = true; });
    pageRows.forEach(row => {
      row.hidden = false;
      body.insertBefore(row, noResults);
    });

    if (noResults) noResults.hidden = visible.length > 0;
    if (pagination) pagination.hidden = visible.length === 0;
    if (pageIndicator) pageIndicator.textContent = "Página " + currentPage + " de " + pageCount;
    if (pagePrev) pagePrev.disabled = currentPage <= 1;
    if (pageNext) pageNext.disabled = currentPage >= pageCount;
    materialRows.forEach(row => {
      const visibleInPeriod = row.dataset["period" + periodKey[0].toUpperCase() + periodKey.slice(1)] === "1";
      row.hidden = !visibleInPeriod;
      const meters = row.querySelector(".finance-material-meters");
      const cost = row.querySelector(".finance-material-cost");
      if (meters) meters.textContent = Number(row.dataset["meters" + periodKey[0].toUpperCase() + periodKey.slice(1)] || 0) + " m";
      if (cost) cost.textContent = money(row.dataset["cost" + periodKey[0].toUpperCase() + periodKey.slice(1)]);
    });
    const materialCost = materialRows.reduce((sum, row) => sum + Number(row.dataset["cost" + periodKey[0].toUpperCase() + periodKey.slice(1)] || 0), 0);
    if (materialsTotal) materialsTotal.textContent = money(materialCost);
    if (materialsCaption) materialsCaption.textContent = "Materiales utilizados en los pedidos " + (period === "dia" ? "de hoy" : period === "semana" ? "de esta semana" : period === "personalizado" ? "del período seleccionado" : "de este mes") + ". Se cuenta 1 metro por pedido y combinación de vinilo/color.";
    if (count) count.textContent = visible.length ? (start + 1) + "–" + Math.min(start + pageSize, visible.length) + " de " + visible.length + " resultados" : "0 resultados";
    if (total) total.textContent = visible.length + (visible.length === 1 ? " pedido" : " pedidos");
    if (direction) {
      direction.querySelector("span[aria-hidden]")?.replaceChildren(document.createTextNode(descending ? "↓" : "↑"));
      const label = direction.querySelector("span:not([aria-hidden])");
      const isDateSort = sortBy === "fecha" || sortBy === "default";
      if (label) label.textContent = isDateSort
        ? (descending ? "Más recientes" : "Más antiguos")
        : (descending ? "Mayor a menor" : "Menor a mayor");
      direction.setAttribute("aria-label", isDateSort
        ? (descending ? "Ordenar de más antiguo a más reciente" : "Ordenar de más reciente a más antiguo")
        : "Cambiar orden");
      direction.title = isDateSort
        ? (descending ? "Más recientes primero" : "Más antiguos primero")
        : "Cambiar entre mayor y menor";
      direction.disabled = false;
    }
  };

  periodSelector?.addEventListener("change", () => { currentPage = 1; render(); });
  pageSizeSelect?.addEventListener("change", () => {
    currentPage = 1;
    try { localStorage.setItem(pageSizeStorageKey, pageSizeSelect.value); } catch (_) {}
    render();
  });
  pagePrev?.addEventListener("click", () => { currentPage = Math.max(1, currentPage - 1); render(); });
  pageNext?.addEventListener("click", () => { currentPage += 1; render(); });
  search?.addEventListener("input", () => { currentPage = 1; render(); });
  status?.addEventListener("change", () => { currentPage = 1; render(); });
  sort?.addEventListener("change", () => { currentPage = 1; render(); });
  direction?.addEventListener("click", () => {
    descending = !descending;
    render();
  });
  render();
});


// Inicialización inicial y recarga parcial del módulo sin perder la posición de scroll.
document.addEventListener("DOMContentLoaded", () => document.dispatchEvent(new Event("finance:refresh")), { once: true });


/* Ticket financiero: misma presentación y contenido que el ticket de /pedidos. */
(() => {
  const ticketModal = document.getElementById("finance-order-details-modal");
  const ticketContent = document.getElementById("finance-order-details-content");
  const ticketTitle = document.getElementById("finance-order-details-title");
  function ticketValue(row, key) { return row.dataset[key] || ""; }
  function ticketAdd(label, value) {
    if (value === undefined || value === null || value === "") return;
    const item = document.createElement("div");
    item.className = "calendar-order-detail";
    const name = document.createElement("span");
    name.className = "calendar-order-detail-label";
    name.textContent = label;
    const content = document.createElement("strong");
    content.textContent = value;
    item.append(name, content);
    ticketContent.appendChild(item);
  }
  function ticketAddPair(entries) {
    const pair = document.createElement("div");
    pair.className = "calendar-order-detail-pair";
    entries.forEach(([label, value]) => {
      if (value === undefined || value === null || value === "") return;
      const item = document.createElement("div");
      item.className = "calendar-order-detail";
      const name = document.createElement("span");
      name.className = "calendar-order-detail-label";
      name.textContent = label;
      const content = document.createElement("strong");
      content.textContent = value;
      item.append(name, content);
      pair.appendChild(item);
    });
    if (pair.childElementCount) ticketContent.appendChild(pair);
  }
  function ticketMoney(value) {
    return window.money ? window.money(value) : "$" + (Number(value) || 0).toLocaleString("es-AR");
  }
  function ticketPaymentSummary(row) {
    const total = Number(ticketValue(row, "orderAmountTotal")) || 0;
    const amount = Number(ticketValue(row, "orderAmount")) || 0;
    const status = ticketValue(row, "orderPayment");
    const deposit = status === "Seña" ? amount : null;
    const paid = status === "Abonado" ? (amount || total) : null;
    const summary = document.createElement("section");
    summary.className = "order-ticket-payment-summary";
    const cards = document.createElement("div");
    cards.className = "order-ticket-payment-cards";
    [["Precio estimado", ticketMoney(total), "estimated"], ["Seña", deposit === null ? "—" : ticketMoney(deposit), "deposit"], ["Precio abonado", paid === null ? "—" : ticketMoney(paid), "paid"]].forEach(([label, value, kind]) => {
      const card = document.createElement("div");
      card.className = "order-ticket-payment-card is-" + kind;
      const title = document.createElement("span");
      title.textContent = label;
      const amountNode = document.createElement("strong");
      amountNode.textContent = value;
      card.append(title, amountNode);
      cards.appendChild(card);
    });
    summary.appendChild(cards);
    ticketContent.appendChild(summary);
  }
  function openTicket(row) {
    if (!ticketModal || !ticketContent || !ticketTitle) return;
    const number = ticketValue(row, "orderNumber");
    const client = ticketValue(row, "orderClient");
    ticketTitle.replaceChildren();
    const ticketNumber = document.createElement("span");
    ticketNumber.className = "calendar-order-ticket-number";
    ticketNumber.textContent = "#" + String(number).padStart(5, "0");
    const ticketClient = document.createElement("span");
    ticketClient.className = "calendar-order-ticket-client-name";
    ticketClient.textContent = client || "Sin cliente";
    ticketTitle.append(ticketNumber, document.createTextNode(" "), ticketClient);
    ticketContent.replaceChildren();
    ticketAdd("Descripción", ticketValue(row, "orderDescription"));
    ticketAddPair([["Estado", ticketValue(row, "status")], ["Prioridad", ticketValue(row, "priority")]]);
    ticketAdd("WhatsApp", ticketValue(row, "orderWhatsapp"));
    ticketAdd("Instagram", ticketValue(row, "orderInstagramValue"));
    ticketAdd("Correo", ticketValue(row, "orderEmailValue"));
    ticketAdd("Otro contacto", ticketValue(row, "orderOtherContact"));
    ticketAddPair([["Fecha del pedido", ticketValue(row, "orderDate")], ["Fecha de entrega", ticketValue(row, "orderDeliveryDate")]]);
    ticketAddPair([["Estado del pago", ticketValue(row, "orderPayment")], ["Medio de pago", ticketValue(row, "orderMethod")]]);
    ticketAdd("Información adicional", ticketValue(row, "orderNotes"));
    try {
      const vinyls = JSON.parse(row.dataset.orderVinyls || "[]");
      const insumos = JSON.parse(row.dataset.orderInsumos || "[]");
      const materials = [
        ...vinyls.map(v => ({
          nombre: v.insumoNombre || v.nombre || "Vinilo",
          detalle: [v.colorNombre, (Number(v.cantidad || 1)).toLocaleString("es-AR") + " m"].filter(Boolean).join(" · "),
          color: /^#[0-9A-F]{6}$/i.test(String(v.colorHex || "")) ? v.colorHex : "#e8e3ed"
        })),
        ...insumos.map(item => ({
          nombre: item.nombre || "Insumo",
          detalle: [Number(item.cantidad || 0).toLocaleString("es-AR"), item.unidad || "unidad"].filter(Boolean).join(" "),
          color: "#b9a8d5"
        }))
      ];
      if (materials.length) {
        const section = document.createElement("section");
        section.className = "order-ticket-materials";
        const heading = document.createElement("h3");
        heading.className = "order-ticket-materials-heading";
        heading.textContent = "Insumos del pedido";
        const list = document.createElement("ul");
        list.className = "order-ticket-materials-list";
        materials.forEach(material => {
          const item = document.createElement("li");
          item.className = "order-ticket-material";
          const swatch = document.createElement("span");
          swatch.className = "order-ticket-material-swatch";
          swatch.style.setProperty("--ticket-material-color", material.color);
          const text = document.createElement("span");
          text.className = "order-ticket-material-text";
          const name = document.createElement("strong");
          name.textContent = material.nombre;
          const detail = document.createElement("small");
          detail.textContent = material.detalle;
          text.append(name);
          if (material.detalle) text.append(detail);
          item.append(swatch, text);
          list.appendChild(item);
        });
        section.append(heading, list);
        ticketContent.appendChild(section);
      }
    } catch (error) {
      console.warn("No se pudieron mostrar los insumos del ticket:", error);
    }
    ticketPaymentSummary(row);
    ticketModal.hidden = false;
    document.body.classList.add("calendar-modal-open");
  }
  document.addEventListener("click", event => {
    const trigger = event.target.closest("[data-show-finance-ticket]");
    if (trigger) {
      event.preventDefault();
      event.stopPropagation();
      const row = trigger.closest(".finance-order-row");
      if (row) openTicket(row);
      return;
    }
    if (event.target.closest("#finance-order-details-modal [data-finance-ticket-close]")) {
      ticketModal.hidden = true;
      document.body.classList.remove("calendar-modal-open");
    }
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && ticketModal && !ticketModal.hidden) {
      ticketModal.hidden = true;
      document.body.classList.remove("calendar-modal-open");
    }
  });
})();


// Orden de objetivos: listener global independiente del modal y de las recargas SPA/AJAX.
(() => {
  const sortGoalCards = (panel, direction) => {
    const list = panel?.querySelector(".goal-list");
    if (!list) return;
    const cards = Array.from(list.querySelectorAll(".goal-card"));
    cards.sort((a, b) => {
      const aTime = Date.parse(a.dataset.createdAt || "");
      const bTime = Date.parse(b.dataset.createdAt || "");
      const comparison = Number.isFinite(aTime) && Number.isFinite(bTime)
        ? aTime - bTime
        : (a.dataset.goalId || "").localeCompare(b.dataset.goalId || "");
      return direction === "asc" ? comparison : -comparison;
    });
    cards.forEach(card => {
      list.appendChild(card);
      const detailList = card.querySelector("[data-goal-page-list]");
      if (!detailList) return;
      const rows = Array.from(detailList.querySelectorAll(".goal-detail-row"));
      rows.sort((a, b) => {
        const aDate = Date.parse(a.dataset.orderDate || "");
        const bDate = Date.parse(b.dataset.orderDate || "");
        const comparison = Number.isFinite(aDate) && Number.isFinite(bDate)
          ? aDate - bDate
          : (a.dataset.orderNumber || "").localeCompare(b.dataset.orderNumber || "", "es", { numeric: true });
        return direction === "asc" ? comparison : -comparison;
      });
      rows.forEach(row => detailList.appendChild(row));
      detailList.dataset.page = "1";
    });
    document.dispatchEvent(new Event("goal-orders:sorted"));
  };

  document.addEventListener("change", event => {
    if (!event.target?.matches?.("#finance-goal-sort")) return;
    sortGoalCards(document.getElementById("finance-goals-panel"), event.target.value);
  });

  const applyInitialOrder = () => {
    const selector = document.getElementById("finance-goal-sort");
    if (selector) sortGoalCards(document.getElementById("finance-goals-panel"), selector.value);
  };
  applyInitialOrder();
  document.addEventListener("finance:refresh", applyInitialOrder);
  document.addEventListener("goal-orders:refresh", applyInitialOrder);
})();

/* Mis objetivos: operaciones AJAX y actualización exclusiva del panel. */
(() => {
  const modal = document.getElementById("finance-goal-modal");
  const panelSelector = "#finance-goals-panel";
  if (!modal) return;
  let opener = null;
  let updating = false;

  const openModal = trigger => {
    opener = trigger || document.activeElement;
    modal.classList.add("is-open");
    document.body.classList.add("modal-open");
    modal.querySelector('input[name="titulo"]')?.focus({ preventScroll: true });
  };
  const closeModal = () => {
    modal.classList.remove("is-open");
    document.body.classList.remove("modal-open");
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  };

  document.addEventListener("click", event => {
    const openButton = event.target.closest("[data-goal-modal-open]");
    const closeButton = event.target.closest("[data-goal-modal-close]");
    if (openButton) {
      event.preventDefault();
      openModal(openButton);
    } else if (closeButton) {
      event.preventDefault();
      closeModal();
    }
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && modal.classList.contains("is-open")) {
      event.preventDefault();
      closeModal();
    }
  });

  const sortGoalCards = (panel, direction) => {
    const list = panel?.querySelector(".goal-list");
    if (!list) return;
    const cards = Array.from(list.querySelectorAll(".goal-card"));
    cards.sort((a, b) => {
      const aCreated = a.dataset.createdAt || "";
      const bCreated = b.dataset.createdAt || "";
      const comparison = aCreated && bCreated
        ? aCreated.localeCompare(bCreated)
        : (a.dataset.goalId || "").localeCompare(b.dataset.goalId || "");
      return direction === "asc" ? comparison : -comparison;
    });
    cards.forEach(card => {
      list.appendChild(card);
      const detailList = card.querySelector("[data-goal-page-list]");
      if (!detailList) return;
      const rows = Array.from(detailList.querySelectorAll(".goal-detail-row"));
      rows.sort((a, b) => {
        const aDate = Date.parse(a.dataset.orderDate || "");
        const bDate = Date.parse(b.dataset.orderDate || "");
        const comparison = Number.isFinite(aDate) && Number.isFinite(bDate)
          ? aDate - bDate
          : (a.dataset.orderNumber || "").localeCompare(b.dataset.orderNumber || "", "es", { numeric: true });
        return direction === "asc" ? comparison : -comparison;
      });
      rows.forEach(row => detailList.appendChild(row));
      detailList.dataset.page = "1";
    });
    document.dispatchEvent(new Event("goal-orders:refresh"));
  };

  // El selector se maneja globalmente fuera de este inicializador para que
  // también funcione si el modal de objetivos todavía no existe al cargar el script.
  // (El listener delegado global se registra una sola vez al final del archivo.)

  async function refreshGoalsPanel() {
    const currentPanel = document.querySelector(panelSelector);
    if (!currentPanel) throw new Error("No se encontró el panel Mis objetivos.");
    const previousSort = currentPanel.querySelector("#finance-goal-sort")?.value || "desc";
    const url = new URL(window.location.href);
    url.hash = "";
    url.searchParams.set("_goals_refresh", Date.now().toString());
    const response = await fetch(url.pathname + url.search, {
      method: "GET", cache: "no-store",
      headers: { "X-Requested-With": "XMLHttpRequest" },
      credentials: "same-origin"
    });
    if (!response.ok) throw new Error("No se pudo consultar el panel actualizado.");
    const parsed = new DOMParser().parseFromString(await response.text(), "text/html");
    const freshPanel = parsed.querySelector(panelSelector);
    if (!freshPanel) throw new Error("La respuesta no contiene Mis objetivos.");
    const freshSort = freshPanel.querySelector("#finance-goal-sort");
    if (freshSort) freshSort.value = previousSort;
    currentPanel.replaceWith(freshPanel);
    sortGoalCards(freshPanel, previousSort);
    document.dispatchEvent(new Event("goal-orders:refresh"));
  }

  async function sendGoalForm(form) {
    if (updating) return;
    updating = true;
    const submit = form.querySelector('button[type="submit"]');
    if (submit) submit.disabled = true;
    try {
      const response = await fetch(form.action, {
        method: "POST", body: new URLSearchParams(new FormData(form)), cache: "no-store",
        credentials: "same-origin",
        headers: { "X-Requested-With": "XMLHttpRequest", "Accept": "application/json" }
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) throw new Error(result?.message || `No se pudo guardar el cambio (HTTP ${response.status}).`);
      if (form.matches(".finance-goal-modal-form")) closeModal();
      await refreshGoalsPanel();
    } catch (error) {
      console.error("Error al actualizar Mis objetivos:", error);
      if (typeof window.showToast === "function") window.showToast(error.message || "No se pudo actualizar Mis objetivos.", "error");
    } finally {
      updating = false;
      if (submit?.isConnected) submit.disabled = false;
    }
  }

  // Captura el submit antes que otros manejadores globales para impedir navegación nativa.
  document.addEventListener("submit", event => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !form.matches(".finance-goal-modal-form")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    sendGoalForm(form);
  }, true);

  document.addEventListener("delete-confirmed", event => {
    const form = event.detail?.form;
    if (form instanceof HTMLFormElement && form.hasAttribute("data-ajax-delete")) sendGoalForm(form);
  });
})();

/* Paginación local del detalle de pedidos incluidos en cada objetivo. */
(() => {
  const pageSize = 10;

  function renderGoalOrderPages() {
    document.querySelectorAll("[data-goal-page-list]").forEach(list => {
      const rows = Array.from(list.querySelectorAll(".goal-detail-row"));
      const pagination = list.parentElement.querySelector("[data-goal-pagination]");
      if (!pagination) return;
      const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
      const page = Math.min(pageCount, Math.max(1, Number(list.dataset.page || 1)));
      list.dataset.page = String(page);
      rows.forEach((row, index) => {
        row.hidden = index < (page - 1) * pageSize || index >= page * pageSize;
      });
      const label = pagination.querySelector("[data-goal-page-label]");
      const previous = pagination.querySelector("[data-goal-page-prev]");
      const next = pagination.querySelector("[data-goal-page-next]");
      if (label) label.textContent = `Página ${page} de ${pageCount} · ${rows.length} pedidos`;
      if (previous) previous.disabled = page <= 1;
      if (next) next.disabled = page >= pageCount;
    });
  }

  document.addEventListener("click", event => {
    const button = event.target.closest("[data-goal-page-prev], [data-goal-page-next]");
    if (!button) return;
    const pagination = button.closest("[data-goal-pagination]");
    const list = pagination?.previousElementSibling;
    if (!list?.matches("[data-goal-page-list]")) return;
    const current = Number(list.dataset.page || 1);
    list.dataset.page = String(Math.max(1, current + (button.hasAttribute("data-goal-page-next") ? 1 : -1)));
    renderGoalOrderPages();
  });

  document.addEventListener("goal-orders:refresh", renderGoalOrderPages);
  document.addEventListener("goal-orders:sorted", renderGoalOrderPages);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", renderGoalOrderPages, { once: true });
  } else {
    renderGoalOrderPages();
  }
})();
