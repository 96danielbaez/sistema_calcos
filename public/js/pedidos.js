document.addEventListener("DOMContentLoaded", () => {
  const list = document.getElementById("orders-list");
  const toggle = document.getElementById("orders-view-toggle");
  if (!list || !toggle) return;

  const storageKey = "sistema-calcos:orders-view:v1";
  const label = toggle.querySelector(".orders-view-toggle-label");
  const icon = toggle.querySelector("[aria-hidden='true']");

  const applyView = compact => {
    list.classList.toggle("is-compact", compact);
    toggle.setAttribute("aria-pressed", String(compact));
    toggle.title = compact ? "Cambiar a vista completa" : "Cambiar a vista compacta";
    if (label) label.textContent = compact ? "Vista completa" : "Vista compacta";
    if (icon) icon.textContent = compact ? "▦" : "☷";
  };

  let compact = false;
  try { compact = localStorage.getItem(storageKey) === "compact"; } catch {}
  applyView(compact);

  toggle.addEventListener("click", () => {
    compact = !list.classList.contains("is-compact");
    applyView(compact);
    try { localStorage.setItem(storageKey, compact ? "compact" : "full"); } catch {}
  });
});

document.addEventListener("DOMContentLoaded", () => {
  const list = document.getElementById("orders-list");
  if (!list) return;

  const search = document.getElementById("order-search");
  const count = document.getElementById("visible-count");
  const empty = document.getElementById("empty-filter-state");
  const filters = Array.from(document.querySelectorAll(".order-filter"));
  let activeFilter = "Todos";

  function updateList() {
    const query = (search?.value || "").trim().toLocaleLowerCase("es");
    let visible = 0;

    Array.from(document.querySelectorAll("#orders-list .order-card")).forEach((card) => {
      const status = card.dataset.status;
      const matchesFilter =
        activeFilter === "Todos" ||
        status === activeFilter ||
        (activeFilter === "Alta" && card.dataset.priority === "Alta") ||
        (activeFilter === "Atrasados" && card.dataset.overdue === "true") ||
        (activeFilter === "Finalizados" && ["Entregado", "Cancelado"].includes(status));
      const matchesSearch = (card.dataset.search || "").includes(query);
      const show = matchesFilter && matchesSearch;
      // Ocultar la tarjeta completa, incluyendo los botones laterales de prioridad y eliminar.
      const wrapper = card.closest(".order-card-wrapper");
      if (wrapper) wrapper.hidden = !show;
      else card.hidden = !show;
      if (show) visible += 1;
    });

    count.textContent = String(visible);
    empty.hidden = visible !== 0;
  }

  filters.forEach((button) => {
    button.addEventListener("click", () => {
      activeFilter = button.dataset.filter;
      filters.forEach((item) => item.classList.toggle("active", item === button));
      updateList();
    });
  });

  search?.addEventListener("input", updateList);
  document.addEventListener("orders:refreshed", updateList);
  updateList();
});

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll("[data-payment-form]").forEach((form) => {
    const paymentValue = form.querySelector("[data-payment-value]");
    const depositEntry = form.querySelector("[data-deposit-entry]");
    const deposit = form.querySelector("[data-deposit-input]");
    const choiceButtons = Array.from(form.querySelectorAll("[data-payment-choice]"));
    if (!paymentValue || !depositEntry || !deposit) return;

    choiceButtons.forEach((button) => {
      button.addEventListener("click", () => {
        const choice = button.dataset.paymentChoice;
        paymentValue.value = choice;
        choiceButtons.forEach((item) => item.classList.toggle("is-active", item === button));

        const isDeposit = choice === "Seña";
        depositEntry.hidden = !isDeposit;
        deposit.disabled = !isDeposit;
        deposit.required = isDeposit;

        if (!isDeposit) {
          form.requestSubmit();
        } else {
          deposit.focus();
        }
      });
    });
  });
});


document.addEventListener("DOMContentLoaded", () => {
  const grid = document.getElementById("delivery-calendar-grid");
  const monthLabel = document.getElementById("calendar-month-label");
  const selectedLabel = document.getElementById("calendar-selected-label");
  const eventsList = document.getElementById("calendar-orders-list");
  if (!grid || !monthLabel || !eventsList) return;

  let config = { diasLaborables: [1,2,3,4,5], diasCompra: [3], feriados: [] };
  try { config = JSON.parse(document.getElementById("calendar-config")?.textContent || "{}"); } catch {}
  const holidays = new Map((config.feriados || []).map(item => [item.fecha, item]));
  const events = [];
  const orders = Array.from(document.querySelectorAll(".order-card[data-order-date]"))
    .filter(card => card.dataset.status !== "Cancelado")
    .map(card => ({
      date: card.dataset.orderDate,
      delivery: card.dataset.delivery || "",
      number: card.dataset.orderNumber || "",
      client: card.dataset.orderClient || "",
      description: card.dataset.orderDescription || "",
      whatsapp: card.dataset.orderWhatsapp || "",
      instagram: card.dataset.orderInstagram || "",
      email: card.dataset.orderEmail || "",
      created: card.dataset.orderCreated || "",
      estimatedDelivery: card.dataset.orderEstimatedDelivery || "",
      realDelivery: card.dataset.orderRealDelivery || "",
      status: card.dataset.status || "Pendiente",
      payment: card.dataset.orderPayment || "",
      method: card.dataset.orderMethod || "",
      price: card.dataset.orderPrice || "",
      paid: card.dataset.orderPaid || "",
      balance: card.dataset.orderBalance || "",
      priority: card.dataset.orderPriority || "",
      overdue: card.dataset.overdue === "true"
    }));

  orders.forEach(order => {
    if (order.date) events.push({ date: order.date, type: "order", title: "Pedido #" + order.number, detail: order.client, order });
    if (order.delivery) events.push({ date: order.delivery, type: "delivery", title: "Entrega #" + order.number, detail: order.client, order });
  });

  const modal = document.getElementById("calendar-order-modal");
  const modalTitle = document.getElementById("calendar-order-modal-title");
  const modalContent = document.getElementById("calendar-order-modal-content");
  function addDetail(label, value) {
    if (!value) return;
    const item = document.createElement("div");
    item.className = "calendar-order-detail";
    const name = document.createElement("span");
    name.className = "calendar-order-detail-label";
    name.textContent = label;
    const content = document.createElement("strong");
    content.textContent = value;
    item.append(name, content);
    modalContent.appendChild(item);
  }
  function openOrderDetails(order) {
    modalTitle.textContent = "#" + order.number + " · " + order.client;
    modalContent.replaceChildren();
    addDetail("Estado del pedido", order.status);
    addDetail("Estado del pago", order.payment);
    addDetail("Prioridad", order.priority);
    addDetail("Descripción", order.description);
    addDetail("WhatsApp", order.whatsapp);
    addDetail("Instagram", order.instagram);
    addDetail("Correo", order.email);
    addDetail("Fecha del pedido", order.created);
    addDetail("Entrega estimada", order.estimatedDelivery);
    if (order.realDelivery) addDetail("Fecha real de entrega", order.realDelivery);
    if (order.status === "Entregado" && !order.realDelivery) addDetail("Fecha real de entrega", "Sin registrar");
    addDetail("Medio de pago", order.method);
    addDetail("Precio total", order.price);
    addDetail("Monto abonado", order.paid);
    if (order.balance && !order.balance.includes("0,00")) addDetail("Saldo pendiente", order.balance);
    modal.hidden = false;
    document.body.classList.add("calendar-modal-open");
    modal.querySelector("[data-modal-close]")?.focus();
  }
  function closeOrderDetails() {
    modal.hidden = true;
    document.body.classList.remove("calendar-modal-open");
  }
  modal?.querySelectorAll("[data-modal-close]").forEach(button => button.addEventListener("click", closeOrderDetails));
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && modal && !modal.hidden) closeOrderDetails();
  });

  const today = new Date();
  let displayedMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  let selectedDate = dateKey(today);
  const weekdays = ["L", "M", "X", "J", "V", "S", "D"];
  function dateKey(date) {
    return date.getFullYear() + "-" + String(date.getMonth()+1).padStart(2,"0") + "-" + String(date.getDate()).padStart(2,"0");
  }
  function parseDate(key) {
    const [year,month,day] = key.split("-").map(Number);
    return new Date(year,month-1,day);
  }
  function weekdayNumber(date) { return date.getDay() === 0 ? 7 : date.getDay(); }

  function eventsForDate(key) {
    const date = parseDate(key);
    const result = events.filter(item => item.date === key);
    const holiday = holidays.get(key);
    if (holiday) {
      result.push({ date:key, type: holiday.tipo === "feriado" ? "holiday" : "nonworking", title: holiday.tipo === "feriado" ? "Feriado" : "Día no laborable", detail: holiday.nombre + (holiday.alcance ? " · " + holiday.alcance : "") });
    } else if (!(config.diasLaborables || []).includes(weekdayNumber(date))) {
      result.push({ date:key, type:"nonworking", title:"Día no laborable", detail:"Descanso configurado" });
    }
    if ((config.diasCompra || []).includes(weekdayNumber(date))) {
      result.push({ date:key, type:"purchase", title:"Compra a proveedores", detail:"Día programado" });
    }
    const order = { holiday:0, nonworking:0, purchase:1, delivery:2, order:3 };
    return result.sort((a,b) => order[a.type]-order[b.type]);
  }

  function renderSelectedEvents() {
    const date = parseDate(selectedDate);
    selectedLabel.textContent = "Actividad · " + date.toLocaleDateString("es-AR",{day:"numeric",month:"long"});
    eventsList.replaceChildren();
    const dayEvents = eventsForDate(selectedDate);
    if (!dayEvents.length) {
      const empty = document.createElement("p");
      empty.className = "calendar-empty";
      empty.textContent = "No hay actividad programada para este día.";
      eventsList.appendChild(empty);
      return;
    }
    dayEvents.forEach(item => {
      const element = item.order ? document.createElement("button") : document.createElement("div");
      element.className = "calendar-order-item calendar-event-item event-" + item.type;
      if (item.order) {
        element.type = "button";
        element.addEventListener("click", () => openOrderDetails(item.order));
      }
      const titleRow = document.createElement("div");
      titleRow.className = "calendar-order-title-row";
      const title = document.createElement("span");
      title.className = "calendar-order-title";
      title.textContent = item.title;
      titleRow.appendChild(title);
      const meta = document.createElement("span");
      meta.className = "calendar-order-meta";
      const detail = document.createElement("span");
      detail.textContent = item.detail || "";
      meta.appendChild(detail);
      if (item.order) {
        const action = document.createElement("span");
        action.className = "calendar-order-action";
        action.textContent = "Ver pedido ↗";
        titleRow.appendChild(action);
      }
      element.append(titleRow,meta);
      eventsList.appendChild(element);
    });
  }

  function renderCalendar() {
    monthLabel.textContent = displayedMonth.toLocaleDateString("es-AR",{month:"long",year:"numeric"});
    grid.replaceChildren();
    weekdays.forEach(day => {
      const heading = document.createElement("span");
      heading.className = "calendar-weekday";
      heading.textContent = day;
      grid.appendChild(heading);
    });
    const first = new Date(displayedMonth.getFullYear(),displayedMonth.getMonth(),1);
    const offset = (first.getDay()+6)%7;
    const daysInMonth = new Date(displayedMonth.getFullYear(),displayedMonth.getMonth()+1,0).getDate();
    for(let i=0;i<offset;i++) {
      const blank=document.createElement("span");
      blank.className="calendar-day is-outside";
      grid.appendChild(blank);
    }
    for(let day=1;day<=daysInMonth;day++) {
      const date=new Date(displayedMonth.getFullYear(),displayedMonth.getMonth(),day);
      const key=dateKey(date);
      const dayEvents=eventsForDate(key);
      const button=document.createElement("button");
      button.type="button";
      button.className="calendar-day";
      button.textContent=String(day);
      button.setAttribute("aria-label",date.toLocaleDateString("es-AR",{dateStyle:"full"})+(dayEvents.length?", "+dayEvents.length+" actividades":""));
      if(key===dateKey(today)) button.classList.add("is-today");
      if(key===selectedDate) button.classList.add("is-selected");
      if(dayEvents.some(e=>e.type==="holiday")) button.classList.add("has-holiday");
      else if(dayEvents.some(e=>e.type==="nonworking")) button.classList.add("has-nonworking");
      if(dayEvents.length) {
        const dots=document.createElement("span");
        dots.className="calendar-day-dots";
        [...new Set(dayEvents.map(e=>({order:"dot-order",delivery:"dot-delivery",purchase:"dot-purchase",holiday:"dot-holiday",nonworking:"dot-off"}[e.type])))].slice(0,4).forEach(type=>{
          const dot=document.createElement("i");
          dot.className=type;
          dots.appendChild(dot);
        });
        button.appendChild(dots);
      } else {
        const spacer=document.createElement("span");
        spacer.className="calendar-day-dots";
        button.appendChild(spacer);
      }
      button.addEventListener("click",()=>{
        selectedDate=key;
        renderCalendar();
        renderSelectedEvents();
      });
      grid.appendChild(button);
    }
  }
  document.getElementById("calendar-prev")?.addEventListener("click",()=>{
    displayedMonth=new Date(displayedMonth.getFullYear(),displayedMonth.getMonth()-1,1);
    selectedDate=dateKey(displayedMonth);
    renderCalendar(); renderSelectedEvents();
  });
  document.getElementById("calendar-next")?.addEventListener("click",()=>{
    displayedMonth=new Date(displayedMonth.getFullYear(),displayedMonth.getMonth()+1,1);
    selectedDate=dateKey(displayedMonth);
    renderCalendar(); renderSelectedEvents();
  });
  renderCalendar();
  renderSelectedEvents();
});


document.addEventListener("submit", (event) => {
  const form = event.target.closest("[data-confirm-purchase]");
  if (!form) return;
  if (!window.confirm("¿Registrar que realizaste una compra a proveedores? El contador de pedidos volverá a empezar.")) {
    event.preventDefault();
  }
});


// Detalles financieros: el listener vive en un archivo externo porque Helmet bloquea scripts inline.
document.addEventListener("DOMContentLoaded", () => {
  const modal = document.getElementById("orders-finance-modal");
  const openButton = document.getElementById("open-finance-details");
  if (!modal || !openButton) return;

  const closeModal = () => {
    modal.hidden = true;
    document.body.classList.remove("orders-finance-open");
  };

  openButton.addEventListener("click", () => {
    modal.hidden = false;
    document.body.classList.add("orders-finance-open");
  });

  modal.querySelectorAll("[data-close-finance-details]").forEach(button => {
    button.addEventListener("click", closeModal);
  });

  modal.addEventListener("click", event => {
    if (event.target === modal) closeModal();
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !modal.hidden) closeModal();
  });
});


// Reordenar las tarjetas del resumen financiero mediante arrastrar y soltar.
document.addEventListener("DOMContentLoaded", () => {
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
document.addEventListener("DOMContentLoaded", () => {
  const selector = document.getElementById("finance-period");
  const panel = document.querySelector(".orders-finance-stats");
  if (!selector || !panel) return;

  const cards = {
    facturacion: { id: "finance-facturacion", caption: "finance-facturacion-caption", type: "currency" },
    cobrado: { id: "finance-cobrado", caption: "finance-cobrado-caption", type: "currency" },
    materiales: { id: "finance-materiales", caption: "finance-materiales-caption", type: "cost" },
    ganancia: { id: "finance-ganancia", caption: "finance-ganancia-caption", type: "profit" }
  };
  const labels = { dia: "del día", semana: "de la semana", mes: "del mes" };
  const money = number => Number(number || 0).toLocaleString("es-AR", {
    style: "currency", currency: "ARS", maximumFractionDigits: 2
  });
  const number = value => Number(value || 0).toLocaleString("es-AR", { maximumFractionDigits: 1 });

  const update = () => {
    const period = selector.value in labels ? selector.value : "mes";
    const suffix = period === "dia" ? "day" : period === "semana" ? "week" : "month";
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

  selector.addEventListener("change", update);
  ["pointerdown", "mousedown", "click", "dragstart"].forEach(type =>
    selector.addEventListener(type, event => event.stopPropagation())
  );
  update();
});
