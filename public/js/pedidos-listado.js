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
  if (!tableView || !tableBody) return;

  let mode = "cards";
  let page = 1;
  const allRows = Array.from(tableBody.querySelectorAll(".orders-table-row"));
  const resultCount = document.getElementById("orders-result-count");
  const panelTitle = document.getElementById("orders-panel-title");
  const panelSubtitle = document.getElementById("orders-panel-subtitle");
  const visibleCount = document.getElementById("visible-count");
  const render = () => {
    const query = (search?.value || "").trim().replace(/^#/, "").toLocaleLowerCase("es");
    const selected = status?.value || "";
    const matches = allRows.filter(row => {
      const searchable = [row.dataset.orderNumber, row.dataset.orderId, row.dataset.orderClient,
        row.dataset.orderDescription, row.dataset.orderWhatsapp, row.dataset.orderInstagram,
        row.dataset.orderEmail].join(" ").toLocaleLowerCase("es");
      const matchSearch = !query || searchable.includes(query);
      const matchStatus = !selected || (selected === "Prioridad"
        ? row.dataset.priority === "Alta" : row.dataset.status === selected);
      return matchSearch && matchStatus;
    });
    const size = Math.max(1, Number(pageSize?.value || 30));
    const pages = Math.max(1, Math.ceil(matches.length / size));
    page = Math.min(page, pages);
    const start = (page - 1) * size;
    const visibleRows = new Set(matches.slice(start, start + size));
    allRows.forEach(row => { row.hidden = !visibleRows.has(row); });
    tableEmpty.hidden = matches.length > 0;
    pageControls.hidden = matches.length <= size;
    pageLabel.textContent = "Página " + page + " de " + pages + " · " + matches.length + " pedidos";
    if (resultCount) resultCount.textContent = matches.length + " pedidos en total";
    if (visibleCount) visibleCount.textContent = String(matches.length);
    if (panelTitle) panelTitle.textContent = "Todos los pedidos";
    if (panelSubtitle) panelSubtitle.textContent = "pedidos registrados, incluidos los archivados";
    pageControls.querySelector('[data-table-page="-1"]').disabled = page <= 1;
    pageControls.querySelector('[data-table-page="1"]').disabled = page >= pages;
  };

  const setMode = next => {
    mode = next;
    document.querySelectorAll("[data-cards-only]").forEach(element => { element.hidden = mode !== "cards"; });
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
