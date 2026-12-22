document.addEventListener("DOMContentLoaded", () => {
  const list = document.getElementById("orders-list");
  if (!list) return;

  const search = document.getElementById("order-search");
  const count = document.getElementById("visible-count");
  const empty = document.getElementById("empty-filter-state");
  const filters = Array.from(document.querySelectorAll(".order-filter"));
  const cards = Array.from(list.querySelectorAll(".order-card"));
  let activeFilter = "Todos";

  function updateList() {
    const query = (search?.value || "").trim().toLocaleLowerCase("es");
    let visible = 0;

    cards.forEach((card) => {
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
  const ordersList = document.getElementById("calendar-orders-list");
  if (!grid || !monthLabel || !ordersList) return;

  const orders = Array.from(document.querySelectorAll(".order-card[data-delivery]"))
    .filter((card) => card.dataset.delivery && card.dataset.status !== "Cancelado")
    .map((card) => ({
      date: card.dataset.delivery,
      number: card.dataset.orderNumber || "",
      client: card.dataset.orderClient || "",
      description: card.dataset.orderDescription || "",
      whatsapp: card.dataset.orderWhatsapp || "",
      instagram: card.dataset.orderInstagram || "",
      email: card.dataset.orderEmail || "",
      created: card.dataset.orderCreated || "",
      deliveryLabel: card.dataset.orderDeliveryLabel || "",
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
    if (order.estimatedDelivery) addDetail("Entrega estimada", order.estimatedDelivery);
    if (order.realDelivery) addDetail("Fecha real de entrega", order.realDelivery);
    if (order.status === "Entregado" && !order.realDelivery) addDetail("Fecha real de entrega", "Sin registrar");
    addDetail("Medio de pago", order.method);
    addDetail("Precio total", order.price);
    addDetail("Monto abonado", order.paid);
    if (order.balance && order.balance !== "$ 0,00" && order.balance !== "$ 0,00") {
      addDetail("Saldo pendiente", order.balance);
    }
    modal.hidden = false;
    document.body.classList.add("calendar-modal-open");
    modal.querySelector("[data-modal-close]")?.focus();
  }

  function closeOrderDetails() {
    modal.hidden = true;
    document.body.classList.remove("calendar-modal-open");
  }

  modal?.querySelectorAll("[data-modal-close]").forEach((button) => {
    button.addEventListener("click", closeOrderDetails);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && modal && !modal.hidden) closeOrderDetails();
  });

    const today = new Date();
  let displayedMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  let selectedDate = dateKey(today);
  const weekdays = ["L", "M", "X", "J", "V", "S", "D"];

  function dateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return year + "-" + month + "-" + day;
  }

  function parseDate(key) {
    const parts = key.split("-").map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function renderSelectedOrders() {
    const matches = orders.filter((order) => order.date === selectedDate)
      .sort((a, b) => a.number.localeCompare(b.number));
    selectedLabel.textContent = "Entregas · " + parseDate(selectedDate).toLocaleDateString("es-AR", {
      day: "numeric", month: "long"
    });
    ordersList.replaceChildren();

    if (!matches.length) {
      const empty = document.createElement("p");
      empty.className = "calendar-empty";
      empty.textContent = "No hay entregas programadas para este día.";
      ordersList.appendChild(empty);
      return;
    }

    matches.forEach((order) => {
      const link = document.createElement("button");
      link.type = "button";
      link.className = "calendar-order-item";
      link.addEventListener("click", () => openOrderDetails(order));
      const title = document.createElement("span");
      title.className = "calendar-order-title";
      title.textContent = "#" + order.number + " · " + order.client;
      const meta = document.createElement("span");
      meta.className = "calendar-order-meta";
      const status = document.createElement("span");
      status.className = "calendar-order-status";
      status.textContent = order.status;
      if (order.status === "Terminado" || order.status === "Entregado") status.classList.add("status-done");
      if (order.overdue) status.classList.add("status-overdue");
      const action = document.createElement("span");
      action.textContent = "Ver pedido ↗";
      meta.append(status, action);
      link.append(title, meta);
      ordersList.appendChild(link);
    });
  }

  function renderCalendar() {
    monthLabel.textContent = displayedMonth.toLocaleDateString("es-AR", { month: "long", year: "numeric" });
    grid.replaceChildren();
    weekdays.forEach((day) => {
      const heading = document.createElement("span");
      heading.className = "calendar-weekday";
      heading.textContent = day;
      grid.appendChild(heading);
    });

    const first = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth() + 1, 0).getDate();

    for (let i = 0; i < offset; i++) {
      const blank = document.createElement("span");
      blank.className = "calendar-day is-outside";
      grid.appendChild(blank);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth(), day);
      const key = dateKey(date);
      const dayOrders = orders.filter((order) => order.date === key);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "calendar-day";
      button.textContent = String(day);
      button.setAttribute("aria-label", date.toLocaleDateString("es-AR", { dateStyle: "full" }) +
        (dayOrders.length ? ", " + dayOrders.length + " entregas" : ""));
      if (key === dateKey(today)) button.classList.add("is-today");
      if (key === selectedDate) button.classList.add("is-selected");

      if (dayOrders.length) {
        const dots = document.createElement("span");
        dots.className = "calendar-day-dots";
        const types = new Set(dayOrders.map((order) => {
          if (order.overdue) return "dot-overdue";
          return ["Terminado", "Entregado"].includes(order.status) ? "dot-done" : "dot-pending";
        }));
        Array.from(types).slice(0, 3).forEach((type) => {
          const dot = document.createElement("i");
          dot.className = type;
          dots.appendChild(dot);
        });
        button.appendChild(dots);
      } else {
        const spacer = document.createElement("span");
        spacer.className = "calendar-day-dots";
        button.appendChild(spacer);
      }

      button.addEventListener("click", () => {
        selectedDate = key;
        renderCalendar();
        renderSelectedOrders();
      });
      grid.appendChild(button);
    }
  }

  document.getElementById("calendar-prev")?.addEventListener("click", () => {
    displayedMonth = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth() - 1, 1);
    selectedDate = dateKey(displayedMonth);
    renderCalendar();
    renderSelectedOrders();
  });
  document.getElementById("calendar-next")?.addEventListener("click", () => {
    displayedMonth = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth() + 1, 1);
    selectedDate = dateKey(displayedMonth);
    renderCalendar();
    renderSelectedOrders();
  });

  renderCalendar();
  renderSelectedOrders();
});




document.addEventListener("submit", (event) => {
  const form = event.target.closest("[data-confirm-purchase]");
  if (!form) return;
  if (!window.confirm("¿Registrar que realizaste una compra a proveedores? El contador de pedidos volverá a empezar.")) {
    event.preventDefault();
  }
});
