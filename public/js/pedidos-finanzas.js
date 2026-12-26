
// Resumen financiero integrado en Pedidos.
document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("orders-finance-period-form");
  if (!form) return;
  const period = document.getElementById("orders-finance-period");
  const from = document.getElementById("orders-finance-from");
  const to = document.getElementById("orders-finance-to");
  const presets = [...form.querySelectorAll("[data-orders-finance-period]")];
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

  const body = document.getElementById("orders-finance-body");
  if (!body) return;
  const rows = [...body.querySelectorAll(".orders-finance-row")];
  const search = document.getElementById("orders-finance-search");
  const status = document.getElementById("orders-finance-status");
  const sort = document.getElementById("orders-finance-sort");
  const count = document.getElementById("orders-finance-count");
  const empty = document.getElementById("orders-finance-no-results");
  const render = () => {
    const term = (search.value || "").trim().toLocaleLowerCase("es");
    const state = status.value;
    const visible = rows.filter(row => {
      const searchable = [row.dataset.number, row.dataset.id, row.dataset.client].join(" ").toLocaleLowerCase("es");
      return (!term || searchable.includes(term)) && (!state || row.dataset.status === state);
    });
    const key = sort.value;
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
