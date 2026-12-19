document.addEventListener("submit", (event) => {
  const form = event.target.closest(".delete-order-form");
  if (!form) return;

  const confirmed = window.confirm("¿Seguro que querés eliminar este pedido? Esta acción no se puede deshacer.");
  if (!confirmed) event.preventDefault();
});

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
        (activeFilter.startsWith("Pago:") && card.dataset.payment === activeFilter.slice(5)) ||
        (activeFilter === "Urgentes" && ["Urgente", "Alta"].includes(card.dataset.priority)) ||
        (activeFilter === "Atrasados" && card.dataset.overdue === "true") ||
        (activeFilter === "Finalizados" && ["Entregado", "Cancelado"].includes(status));
      const matchesSearch = (card.dataset.search || "").includes(query);
      const show = matchesFilter && matchesSearch;
      card.hidden = !show;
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
