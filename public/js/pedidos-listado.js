document.addEventListener("DOMContentLoaded", () => {
  const cardsView = document.getElementById("orders-list");
  const tableView = document.getElementById("orders-table-view");
  const tableBody = document.getElementById("orders-table-body");
  const tableEmpty = document.getElementById("orders-table-empty");
  const pageLabel = document.getElementById("orders-table-page-label");
  const pageControls = document.getElementById("orders-table-pagination");
  const search = document.getElementById("order-search");
  const status = document.getElementById("order-status-filter");
  const pageSize = document.getElementById("order-page-size");
  const switchButtons = Array.from(document.querySelectorAll("[data-orders-view]"));
  if (!cardsView || !tableView || !tableBody) return;

  let mode = "cards";
  let page = 1;
  const moneySafeDate = card => {
    const value = card.dataset.orderEstimatedDelivery || "";
    return value || "Sin fecha";
  };
  const makeCell = (row, value, className) => {
    const cell = document.createElement("td");
    if (className) cell.className = className;
    cell.textContent = value || "—";
    row.appendChild(cell);
    return cell;
  };
  const render = () => {
    const query = (search?.value || "").trim().replace(/^#/, "").toLocaleLowerCase("es");
    const selected = status?.value || "";
    const all = Array.from(cardsView.querySelectorAll(".order-card-wrapper > .order-card"));
    const matches = all.filter(card => {
      const searchable = [card.dataset.orderNumber, card.dataset.orderId, card.dataset.orderClient,
        card.dataset.orderDescription, card.dataset.orderWhatsapp, card.dataset.orderInstagram,
        card.dataset.orderEmail].join(" ").toLocaleLowerCase("es");
      const matchSearch = !query || searchable.includes(query);
      const matchStatus = !selected || (selected === "Prioridad"
        ? card.dataset.priority === "Alta" : card.dataset.status === selected);
      return matchSearch && matchStatus;
    });
    const size = Math.max(1, Number(pageSize?.value || 30));
    const pages = Math.max(1, Math.ceil(matches.length / size));
    page = Math.min(page, pages);
    const start = (page - 1) * size;
    tableBody.replaceChildren();

    matches.slice(start, start + size).forEach(card => {
      const row = document.createElement("tr");
      row.className = "orders-table-row";
      makeCell(row, "#" + (card.dataset.orderNumber || ""), "orders-table-number");

      const client = document.createElement("td");
      const name = document.createElement("strong");
      name.textContent = card.dataset.orderClient || "Sin cliente";
      const description = document.createElement("span");
      description.className = "orders-table-description";
      description.textContent = card.dataset.orderDescription || "Sin descripción";
      client.append(name, description);
      row.appendChild(client);

      const state = makeCell(row, card.dataset.status || "Pendiente", "orders-table-state");
      state.dataset.state = card.dataset.status || "Pendiente";
      const priority = makeCell(row, card.dataset.priority || "Normal", "orders-table-priority");
      if (card.dataset.priority === "Alta") priority.classList.add("is-high");
      makeCell(row, moneySafeDate(card), "orders-table-date");

      const action = document.createElement("td");
      const link = document.createElement("a");
      link.className = "orders-table-detail-link";
      link.href = card.dataset.orderEditUrl || "#";
      link.textContent = "Ver detalles ↗";
      action.appendChild(link);
      row.appendChild(action);
      tableBody.appendChild(row);
    });

    tableEmpty.hidden = matches.length > 0;
    pageControls.hidden = matches.length <= size;
    pageLabel.textContent = "Página " + page + " de " + pages + " · " + matches.length + " pedidos";
    pageControls.querySelector('[data-table-page="-1"]').disabled = page <= 1;
    pageControls.querySelector('[data-table-page="1"]').disabled = page >= pages;
  };

  const setMode = next => {
    mode = next;
    cardsView.closest(".orders-card-list")?.toggleAttribute("data-view-hidden", mode !== "cards");
    cardsView.hidden = mode !== "cards";
    tableView.hidden = mode !== "list";
    switchButtons.forEach(button => {
      const active = button.dataset.ordersView === mode;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    if (mode === "list") render();
  };

  switchButtons.forEach(button => button.addEventListener("click", () => setMode(button.dataset.ordersView)));
  [search, status, pageSize].filter(Boolean).forEach(control => {
    control.addEventListener(control === search ? "input" : "change", () => { page = 1; if (mode === "list") render(); });
  });
  pageControls.addEventListener("click", event => {
    const button = event.target.closest("[data-table-page]");
    if (!button) return;
    page = Math.max(1, page + Number(button.dataset.tablePage));
    render();
  });
  document.addEventListener("orders:refreshed", () => { if (mode === "list") render(); });
  setMode("cards");
});
