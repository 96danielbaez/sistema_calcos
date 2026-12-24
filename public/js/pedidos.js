document.addEventListener("DOMContentLoaded", () => {
  let count, empty, resultCount, pagination, pageIndicator, pagePrev, pageNext;
  let search, statusFilter, pageSizeSelect, list;
  const syncElements = () => {
    count = document.getElementById("visible-count");
    empty = document.getElementById("empty-filter-state");
    resultCount = document.getElementById("orders-result-count");
    pagination = document.getElementById("orders-pagination");
    pageIndicator = document.getElementById("orders-page-indicator");
    pagePrev = document.getElementById("orders-page-prev");
    pageNext = document.getElementById("orders-page-next");
    search = document.getElementById("order-search");
    statusFilter = document.getElementById("order-status-filter");
    pageSizeSelect = document.getElementById("order-page-size");
    list = document.getElementById("orders-list");
  };
  syncElements();
  let currentPage = 1;
  const groupPages = new Map();
  const getCards = () => Array.from(list?.querySelectorAll(".order-card-wrapper > .order-card") || []);
  const getGroup = card => {
    const status = card.dataset.status || "Otros";
    if (card.dataset.priority === "Alta" && !["Entregado", "Cancelado"].includes(status)) return "PRIORIDAD ALTA";
    if (status === "Pendiente") return "PENDIENTE";
    if (status === "En curso") return "EN CURSO";
    if (status === "Por entregar") return "POR ENTREGAR";
    if (status === "Entregado") return "ENTREGADO";
    if (status === "Cancelado") return "CANCELADO";
    return status.toLocaleUpperCase("es") || "OTROS";
  };
  const groupOrder = ["PRIORIDAD ALTA", "PENDIENTE", "EN CURSO", "POR ENTREGAR", "ENTREGADO", "CANCELADO"];
  const render = (options = {}) => {
    syncElements();
    if (!list) {
      if (count) count.textContent = "0";
      if (resultCount) resultCount.textContent = "0 resultados";
      if (empty) empty.hidden = false;
      if (pagination) pagination.hidden = false;
      if (pageIndicator) pageIndicator.textContent = "Página 1 de 1";
      if (pagePrev) pagePrev.disabled = true;
      if (pageNext) pageNext.disabled = true;
      return;
    }
    const query = (search?.value || "").trim().replace(/^#/, "").toLocaleLowerCase("es");
    const selectedStatus = statusFilter?.value || "";
    const cards = getCards();
    // Guardar las posiciones ANTES de mover las tarjetas al fragmento.
    // Si se mide después de construirlo, ya perdieron su posición original.
    // La pizarra mantiene su animación FLIP aunque el sistema solicite movimiento reducido.
    const reduceMotion = false;
    const previousCards = options.previousPositions instanceof Map ? options.previousPositions : new Map();
    const previousGroups = new Map();
    if (!reduceMotion) {
      if (!(options.previousPositions instanceof Map)) {
        list.querySelectorAll(".order-card-wrapper > .order-card").forEach(card => {
          const key = card.dataset.orderId || card.dataset.orderNumber;
          const wrapper = card.closest(".order-card-wrapper");
          if (key && wrapper) previousCards.set(key, wrapper.getBoundingClientRect());
        });
      }
      list.querySelectorAll(":scope > .orders-card-group").forEach(section => {
        const name = section.querySelector(".orders-group-heading")?.textContent || "";
        if (name) previousGroups.set(name, section);
      });
    }
    const visible = cards.filter(card => {
      const number = String(card.dataset.orderNumber || "").toLocaleLowerCase("es");
      const id = String(card.dataset.orderId || "").toLocaleLowerCase("es");
      const matchesSearch = !query || number.includes(query) || number.padStart(5, "0").includes(query) || id.includes(query);
      const matchesStatus = !selectedStatus || (selectedStatus === "Prioridad"
        ? card.dataset.priority === "Alta" : card.dataset.status === selectedStatus);
      return matchesSearch && matchesStatus;
    });
    const pageSize = Math.max(1, Number(pageSizeSelect?.value || 30));
    const fragment = document.createDocumentFragment();
    let pageCount = 1;

    if (!selectedStatus) {
      const grouped = new Map();
      visible.forEach(card => {
        const name = getGroup(card);
        if (!grouped.has(name)) grouped.set(name, []);
        grouped.get(name).push(card);
      });
      [...grouped.keys()].sort((a,b) => {
        const ai = groupOrder.indexOf(a), bi = groupOrder.indexOf(b);
        return (ai < 0 ? groupOrder.length : ai) - (bi < 0 ? groupOrder.length : bi) || a.localeCompare(b,"es");
      }).forEach(name => {
        const groupCards = grouped.get(name);
        const pages = Math.max(1, Math.ceil(groupCards.length / pageSize));
        const page = Math.min(groupPages.get(name) || 1, pages);
        groupPages.set(name, page);
        const from = (page - 1) * pageSize;
        const cardsForPage = groupCards.slice(from, from + pageSize);

        const section = document.createElement("section");
        section.className = "orders-card-group";
        const header = document.createElement("div");
        header.className = "orders-card-group-header";
        const heading = document.createElement("h3");
        heading.className = "orders-group-heading";
        heading.textContent = name;
        const total = document.createElement("span");
        total.className = "orders-group-count";
        total.textContent = groupCards.length + (groupCards.length === 1 ? " pedido" : " pedidos");
        header.append(heading, total);

        const grid = document.createElement("div");
        grid.className = "orders-card-group-grid";
        cardsForPage.forEach(card => {
          const wrapper = card.closest(".order-card-wrapper");
          if (wrapper) { wrapper.hidden = false; grid.appendChild(wrapper); }
        });
        section.append(header, grid);

        if (pages > 1) {
          const controls = document.createElement("div");
          controls.className = "orders-group-pagination";
          const prev = document.createElement("button");
          prev.type = "button";
          prev.className = "finance-page-button";
          prev.dataset.groupPage = name;
          prev.dataset.groupDirection = "-1";
          prev.textContent = "Anterior";
          prev.disabled = page <= 1;
          const label = document.createElement("span");
          label.textContent = "Página " + page + " de " + pages;
          const next = document.createElement("button");
          next.type = "button";
          next.className = "finance-page-button";
          next.dataset.groupPage = name;
          next.dataset.groupDirection = "1";
          next.textContent = "Siguiente";
          next.disabled = page >= pages;
          controls.append(prev, label, next);
          section.appendChild(controls);
        }
        fragment.appendChild(section);
      });
    } else {
      const pages = Math.max(1, Math.ceil(visible.length / pageSize));
      currentPage = Math.min(currentPage, pages);
      pageCount = pages;
      const from = (currentPage - 1) * pageSize;
      const section = document.createElement("section");
      section.className = "orders-card-group";
      const header = document.createElement("div");
      header.className = "orders-card-group-header";
      const heading = document.createElement("h3");
      heading.className = "orders-group-heading";
      heading.textContent = selectedStatus === "Prioridad" ? "PRIORIDAD ALTA" : selectedStatus.toLocaleUpperCase("es");
      const total = document.createElement("span");
      total.className = "orders-group-count";
      total.textContent = visible.length + (visible.length === 1 ? " pedido" : " pedidos");
      header.append(heading, total);
      const grid = document.createElement("div");
      grid.className = "orders-card-group-grid";
      if (visible.length) {
        visible.slice(from, from + pageSize).forEach(card => {
          const wrapper = card.closest(".order-card-wrapper");
          if (wrapper) { wrapper.hidden = false; grid.appendChild(wrapper); }
        });
      } else {
        const noResults = document.createElement("div");
        noResults.className = "orders-group-empty";
        noResults.textContent = "No hay pedidos para este filtro.";
        grid.appendChild(noResults);
      }
      section.append(header, grid);
      fragment.appendChild(section);
    }

    const displayed = new Set(Array.from(fragment.querySelectorAll(".order-card-wrapper > .order-card")));
    const hiddenWrappers = document.createElement("div");
    hiddenWrappers.className = "orders-card-hidden";
    hiddenWrappers.hidden = true;
    cards.filter(card => !displayed.has(card)).forEach(card => {
      const wrapper = card.closest(".order-card-wrapper");
      if (wrapper) { wrapper.hidden = false; hiddenWrappers.appendChild(wrapper); }
    });
    if (hiddenWrappers.childElementCount) fragment.appendChild(hiddenWrappers);
    const preservedListScroll = list.scrollTop;
    const preservedWindowScroll = window.scrollY;
    list.replaceChildren(fragment);
    list.scrollTop = preservedListScroll;
    requestAnimationFrame(() => {
      list.scrollTop = preservedListScroll;
      if (Math.abs(window.scrollY - preservedWindowScroll) > 1) window.scrollTo({ top: preservedWindowScroll, behavior: "instant" });
    });

    if (!reduceMotion) {
      const currentGroups = new Set();
      let groupEntranceIndex = 0;
      list.querySelectorAll(":scope > .orders-card-group").forEach(section => {
        const name = section.querySelector(".orders-group-heading")?.textContent || "";
        currentGroups.add(name);
        if (!previousGroups.has(name)) {
          const delay = Math.min(groupEntranceIndex * 35, 140);
          groupEntranceIndex++;
          // Usar la propiedad translate evita sobrescribir transforms y estilos del grupo.
          section.animate([
            {opacity:0, translate:"0px 10px"},
            {opacity:1, translate:"0px 0px"}
          ], {duration:520, delay, easing:"cubic-bezier(.22,.61,.36,1)"});
        }
      });

      // Salida visual de grupos eliminados mediante una copia flotante.
      previousGroups.forEach((section, name) => {
        if (currentGroups.has(name)) return;
        const rect = section.getBoundingClientRect();
        const ghost = section.cloneNode(true);
        Object.assign(ghost.style, {
          position:"fixed", left:rect.left+"px", top:rect.top+"px",
          width:rect.width+"px", height:rect.height+"px", margin:"0",
          zIndex:"999", pointerEvents:"none"
        });
        document.body.appendChild(ghost);
        const animation = ghost.animate([
          {opacity:1, translate:"0px 0px"},
          {opacity:0, translate:"0px -8px"}
        ], {duration:340, easing:"cubic-bezier(.4,0,.2,1)", fill:"forwards"});
        animation.onfinish = () => ghost.remove();
      });

      // Las tarjetas entran y se reubican sin modificar la propiedad transform del diseño.
      let entranceIndex = 0;
      let movedIndex = 0;
      list.querySelectorAll(".orders-card-group-grid > .order-card-wrapper > .order-card").forEach(card => {
        const key = card.dataset.orderId || card.dataset.orderNumber;
        const wrapper = card.closest(".order-card-wrapper");
        if (!wrapper) return;
        const before = key && previousCards.get(key);
        const after = wrapper.getBoundingClientRect();

        if (!before) {
          const delay = Math.min(entranceIndex * 38, 150);
          entranceIndex++;
          wrapper.animate([
            {opacity:0, translate:"0px 8px"},
            {opacity:1, translate:"0px 0px"}
          ], {duration:560, delay, easing:"cubic-bezier(.22,.61,.36,1)"});
          return;
        }

        const dx = before.left - after.left;
        const dy = before.top - after.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;

        const delay = Math.min(movedIndex * 38, 190);
        movedIndex++;
        wrapper.animate([
          {translate:dx+"px "+dy+"px"},
          {translate:"0px 0px"}
        ], {duration:780, delay, easing:"cubic-bezier(.22,.61,.36,1)"});
      });
    }

    if (count) count.textContent = String(visible.length);
    if (resultCount) resultCount.textContent = !selectedStatus
      ? visible.length + " pedidos distribuidos en sus grupos"
      : visible.length ? ((currentPage - 1) * pageSize + 1) + "–" + Math.min(currentPage * pageSize, visible.length) + " de " + visible.length + " resultados" : "0 resultados";
    if (empty) empty.hidden = selectedStatus || visible.length !== 0;
    if (pagination) pagination.hidden = false;
    if (pageIndicator) pageIndicator.textContent = "Página " + currentPage + " de " + pageCount;
    if (pagePrev) pagePrev.disabled = !selectedStatus || currentPage <= 1;
    if (pageNext) pageNext.disabled = !selectedStatus || currentPage >= pageCount;
  };
  document.addEventListener("input", event => {
    if (event.target.matches("#order-search")) { currentPage = 1; groupPages.clear(); render(); }
  });
  document.addEventListener("change", event => {
    if (event.target.matches("#order-status-filter, #order-page-size")) { currentPage = 1; groupPages.clear(); render(); }
  });
  document.addEventListener("click", event => {
    const groupButton = event.target.closest("[data-group-page]");
    if (groupButton) {
      const name = groupButton.dataset.groupPage;
      groupPages.set(name, Math.max(1, (groupPages.get(name) || 1) + Number(groupButton.dataset.groupDirection)));
      render();
      return;
    }
    if (event.target.closest("#orders-page-prev")) { currentPage = Math.max(1, currentPage - 1); render(); }
    else if (event.target.closest("#orders-page-next")) { currentPage++; render(); }
  });
  document.addEventListener("orders:refreshed", event => {
    syncElements();
    // AJAX entrega las posiciones medidas antes de sustituir el DOM.
    // El propio render agrupa las tarjetas y anima desde esas posiciones reales.
    render({ previousPositions: event.detail?.previousPositions });
  });
  render();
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
      overdue: card.dataset.overdue === "true",
      vinyls: (() => { try { return JSON.parse(card.dataset.orderVinyls || "[]"); } catch { return []; } })(),
      notes: card.dataset.orderNotes || "",
      otherContact: card.dataset.orderOtherContact || ""
    }));

  orders.forEach(order => {
    const displayNumber = String(order.number || "").padStart(4, "0");
    if (order.date) events.push({ date: order.date, type: "order", title: "Pedido #" + displayNumber, order });
    if (order.delivery) events.push({ date: order.delivery, type: "delivery", title: "Entrega #" + displayNumber, order });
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
    if (order.vinyls?.length) {
      const colors = order.vinyls.map(item => [item.colorNombre, item.cantidad ? item.cantidad + " m" : ""].filter(Boolean).join(" · ")).join(" / ");
      addDetail("Vinilos y colores", colors);
    } else addDetail("Vinilos y colores", "Sin colores asignados");
    addDetail("Información adicional", order.notes);
    addDetail("Otro contacto", order.otherContact);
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
        element.setAttribute("aria-label", "Abrir ticket del pedido #" + item.order.number);
        element.addEventListener("click", () => {
          const card = Array.from(document.querySelectorAll(".order-card[data-order-number]"))
            .find(candidate => candidate.dataset.orderNumber === item.order.number);
          const detailsButton = card?.closest(".order-card-wrapper")?.querySelector("[data-show-order-details]");
          detailsButton?.click();
        });
      }
      const titleRow = document.createElement("div");
      titleRow.className = "calendar-order-title-row";
      const title = document.createElement("span");
      title.className = "calendar-order-title";
      title.textContent = item.title;
      titleRow.appendChild(title);
      const meta = document.createElement("span");
      meta.className = "calendar-order-meta";
      if (item.detail) {
        const detail = document.createElement("span");
        detail.textContent = item.detail;
        meta.appendChild(detail);
      }
      if (item.order) {
        const action = document.createElement("span");
        action.className = "calendar-order-action";
        action.textContent = "Ver pedido ↗";
        titleRow.appendChild(action);
      }
      element.append(titleRow);
      if (item.detail) element.appendChild(meta);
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


/* Detalles del pedido: modal propio, independiente del calendario. */
document.addEventListener("click", event => {
  const trigger = event.target.closest("[data-show-order-details]");
  if (!trigger) return;
  event.preventDefault();
  event.stopPropagation();

  const card = trigger.closest(".order-card-wrapper")?.querySelector(".order-card");
  const modal = document.getElementById("order-details-modal");
  const title = document.getElementById("order-details-modal-title");
  const content = document.getElementById("order-details-modal-content");
  if (!card || !modal || !title || !content) return;

  let vinyls = [];
  try { vinyls = JSON.parse(card.dataset.orderVinyls || "[]"); } catch {}
  title.textContent = "#" + (card.dataset.orderNumber || "") + " · " + (card.dataset.orderClient || "");
  content.replaceChildren();

  const add = (label, value) => {
    if (value === undefined || value === null || String(value).trim() === "") return;
    const item = document.createElement("div");
    item.className = "order-details-item";
    if (label === "Medio de pago" || label === "Estado de pago") item.classList.add("order-details-item-no-border");
    const name = document.createElement("span");
    name.className = "order-details-label";
    name.textContent = label;
    const detail = document.createElement("strong");
    detail.textContent = String(value);
    item.append(name, detail);
    content.appendChild(item);
    return item;
  };

  add("Estado del pedido", card.dataset.status);
  add("Prioridad", card.dataset.orderPriority);
  add("Descripción", card.dataset.orderDescription);
  add("Vinilos y colores", vinyls.length
    ? vinyls.map(item => [item.nombre || item.viniloNombre || item.colorNombre, item.colorNombre && item.nombre ? item.colorNombre : "", item.cantidad ? item.cantidad + " m" : ""].filter(Boolean).join(" · ")).join(" / ")
    : "Sin colores asignados");
  add("Información adicional", card.dataset.orderNotes);
  add("WhatsApp", card.dataset.orderWhatsapp);
  add("Instagram", card.dataset.orderInstagram);
  add("Correo", card.dataset.orderEmail);
  add("Otro contacto", card.dataset.orderOtherContact);
  const dateRow = document.createElement("div");
  dateRow.className = "order-details-date-row";
  const addDate = (label, value) => {
    if (value === undefined || value === null || String(value).trim() === "") return;
    const item = document.createElement("div");
    item.className = "order-details-item";
    const name = document.createElement("span");
    name.className = "order-details-label";
    name.textContent = label;
    const detail = document.createElement("strong");
    detail.textContent = String(value);
    item.append(name, detail);
    dateRow.appendChild(item);
  };
  addDate("Fecha del pedido", card.dataset.orderCreated);
  addDate("Fecha estimada", card.dataset.orderEstimatedDelivery);
  if (dateRow.childElementCount) content.appendChild(dateRow);
  add("Medio de pago", card.dataset.orderMethod);
  add("Estado de pago", card.dataset.orderPayment);
  const financialSummary = document.createElement("div");
  financialSummary.className = "order-details-financial-summary";
  [
    ["Precio total", card.dataset.orderPrice],
    ["Saldo pendiente", card.dataset.orderBalance],
    ["Saldo abonado", card.dataset.orderPaid]
  ].forEach(([label, value]) => {
    const item = document.createElement("div");
    item.className = "order-details-financial-item";
    const name = document.createElement("span");
    name.textContent = label;
    const amount = document.createElement("strong");
    amount.textContent = value || "$ 0,00";
    item.append(name, amount);
    financialSummary.appendChild(item);
  });
  content.appendChild(financialSummary);

  modal.hidden = false;
  document.body.classList.add("order-details-modal-open");
  modal.querySelector("[data-order-details-close]")?.focus();
});

document.addEventListener("click", event => {
  if (!event.target.closest("#order-details-modal [data-order-details-close]")) return;
  const modal = document.getElementById("order-details-modal");
  if (modal) modal.hidden = true;
  document.body.classList.remove("order-details-modal-open");
});
document.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  const modal = document.getElementById("order-details-modal");
  if (modal && !modal.hidden) {
    modal.hidden = true;
    document.body.classList.remove("order-details-modal-open");
  }
});

