// Reordenar las tarjetas del resumen financiero mediante arrastrar y soltar. del resumen financiero mediante arrastrar y soltar.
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
