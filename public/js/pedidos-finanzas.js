// Resumen financiero integrado en Pedidos.
document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("orders-finance-period-form");
  if (!form) return;
  const period = document.getElementById("orders-finance-period");
  const from = document.getElementById("orders-finance-from");
  const to = document.getElementById("orders-finance-to");
  const presets = [...form.querySelectorAll("[data-orders-finance-period]")];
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
    const selected = input.value;
    const today = formatISODate(new Date());
    const cells = [];
    for (let index = 0; index < 42; index++) {
      const date = new Date(year, month, index - firstWeekday + 1);
      const iso = formatISODate(date);
      cells.push('<button type="button" class="finance-calendar-day' +
        (iso === selected ? ' is-selected' : '') + (iso === today ? ' is-today' : '') +
        (date.getMonth() !== month ? ' is-outside' : '') + '" data-date="' + iso + '">' + date.getDate() + '</button>');
    }
    popup.innerHTML = '<div class="finance-calendar-head"><button type="button" class="finance-calendar-nav" data-calendar-move="-1" aria-label="Mes anterior">‹</button><strong class="finance-calendar-month">' +
      new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric" }).format(monthDate) +
      '</strong><button type="button" class="finance-calendar-nav" data-calendar-move="1" aria-label="Mes siguiente">›</button></div>' +
      '<div class="finance-calendar-weekdays"><span>Lun</span><span>Mar</span><span>Mié</span><span>Jue</span><span>Vie</span><span>Sáb</span><span>Dom</span></div>' +
      '<div class="finance-calendar-days">' + cells.join("") + '</div><div class="finance-calendar-foot"><button type="button" class="finance-calendar-today">Ir a hoy</button></div>';
    popup.querySelectorAll("[data-calendar-move]").forEach(button => button.addEventListener("click", () => {
      monthDate.setMonth(monthDate.getMonth() + Number(button.dataset.calendarMove));
      renderCalendar(field, input, monthDate);
    }));
    const selectDate = value => {
      input.value = value;
      const label = field.querySelector(".finance-date-trigger-value");
      if (label) label.textContent = dateFormatter.format(parseISODate(value));
      closeCalendars();
      period.value = "personalizado";
      presets.forEach(button => {
        button.classList.remove("is-active");
        button.setAttribute("aria-pressed", "false");
      });
      if (from.value && to.value && from.value <= to.value) form.requestSubmit();
    };
    popup.querySelectorAll("[data-date]").forEach(button => button.addEventListener("click", () => selectDate(button.dataset.date)));
    popup.querySelector(".finance-calendar-today")?.addEventListener("click", () => selectDate(formatISODate(new Date())));
    trigger?.setAttribute("aria-label", "Elegir fecha " + (input.id.endsWith("from") ? "desde" : "hasta"));
  };
  form.querySelectorAll(".finance-date-trigger").forEach(trigger => trigger.addEventListener("click", () => {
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
    const selected = parseISODate(input.value) || new Date();
    renderCalendar(field, input, new Date(selected.getFullYear(), selected.getMonth(), 1));
  }));
  document.addEventListener("click", event => {
    if (!event.target.closest("#orders-finance-period-form .finance-date-field")) closeCalendars();
  });
  presets.forEach(button => button.addEventListener("click", () => {
    period.value = button.dataset.ordersFinancePeriod;
    from.value = "";
    to.value = "";
    form.requestSubmit();
  }));
  form.addEventListener("submit", event => {
    if (from.value || to.value) {
      if (!from.value || !to.value || from.value > to.value) {
        event.preventDefault();
        window.alert("Elegí un rango de fechas válido.");
        return;
      }
      period.value = "personalizado";
    }
  });

  // Reordenamiento de tarjetas financieras con persistencia local.
  const stats = document.querySelector(".orders-finance-stats");
  if (stats) {
    const storageKey = "sistema-calcos:orders-finance-order:v1";
    const cards = () => Array.from(stats.querySelectorAll("[data-finance-card]"));
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
      if (Array.isArray(saved)) {
        const byKey = new Map(cards().map(card => [card.dataset.financeCard, card]));
        saved.forEach(key => {
          const card = byKey.get(key);
          if (card) { stats.appendChild(card); byKey.delete(key); }
        });
      }
    } catch {}
    let dragged = null;
    const saveOrder = () => {
      try { localStorage.setItem(storageKey, JSON.stringify(cards().map(card => card.dataset.financeCard))); } catch {}
    };
    cards().forEach(card => {
      card.addEventListener("dragstart", event => {
        dragged = card;
        card.classList.add("is-dragging");
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", card.dataset.financeCard);
      });
      card.addEventListener("dragover", event => {
        if (!dragged || dragged === card) return;
        event.preventDefault();
        const bounds = card.getBoundingClientRect();
        const horizontal = stats.scrollWidth > stats.clientWidth;
        const after = horizontal ? event.clientX > bounds.left + bounds.width / 2 : event.clientY > bounds.top + bounds.height / 2;
        stats.insertBefore(dragged, after ? card.nextElementSibling : card);
      });
      card.addEventListener("drop", event => { if (dragged) { event.preventDefault(); saveOrder(); } });
      card.addEventListener("dragend", () => {
        card.classList.remove("is-dragging");
        dragged = null;
        saveOrder();
      });
    });
  }

  const body = document.getElementById("orders-finance-body");
  if (!body) return;
  const rows = [...body.querySelectorAll(".orders-finance-row")];
  const search = document.getElementById("orders-finance-search");
  const status = document.getElementById("orders-finance-status");
  const sort = document.getElementById("orders-finance-sort");
  const count = document.getElementById("orders-finance-count");
  const empty = document.getElementById("orders-finance-no-results");
  const render = () => {
    const term = (search?.value || "").trim().toLocaleLowerCase("es");
    const state = status?.value || "";
    const visible = rows.filter(row => {
      const searchable = [row.dataset.number, row.dataset.id, row.dataset.client].join(" ").toLocaleLowerCase("es");
      return (!term || searchable.includes(term)) && (!state || row.dataset.status === state);
    });
    const key = sort?.value || "fecha";
    visible.sort((a,b) => {
      if (key === "fecha") return b.dataset.date.localeCompare(a.dataset.date) || Number(b.dataset.number)-Number(a.dataset.number);
      const field = key === "venta" ? "sale" : key === "materiales" ? "materials" : "profit";
      return Number(b.dataset[field] || 0) - Number(a.dataset[field] || 0);
    });
    rows.forEach(row => { row.hidden = true; });
    visible.forEach(row => body.insertBefore(row, empty));
    if (empty) empty.hidden = visible.length > 0;
    if (count) count.textContent = visible.length + (visible.length === 1 ? " resultado" : " resultados");
  };
  [search,status,sort].forEach(input => input?.addEventListener(input === search ? "input" : "change", render));
  render();
});
