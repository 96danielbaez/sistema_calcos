(() => {
  const category = document.getElementById("filter-category");
  const provider = document.getElementById("filter-provider");
  const clear = document.getElementById("clear-insumos-filters");
  const table = document.querySelector(".orders-table tbody");
  const visibleCount = document.getElementById("insumos-visible-count");
  if (!category || !provider || !clear || !table) return;

  const rows = Array.from(table.querySelectorAll("tr[data-category]"));
  const emptyRow = document.createElement("tr");
  emptyRow.className = "insumos-filter-empty";
  emptyRow.hidden = true;
  emptyRow.innerHTML = '<td colspan="9">No hay insumos que coincidan con esos filtros.</td>';
  table.appendChild(emptyRow);

  function applyFilters() {
    let visible = 0;
    for (const row of rows) {
      const matchesCategory = !category.value || row.dataset.category === category.value;
      const matchesProvider = !provider.value || row.dataset.provider === provider.value;
      const show = matchesCategory && matchesProvider;
      row.hidden = !show;
      if (show) visible++;
    }
    emptyRow.hidden = visible !== 0;
    if (visibleCount) visibleCount.textContent = String(visible);
  }

  category.addEventListener("change", applyFilters);
  provider.addEventListener("change", applyFilters);
  clear.addEventListener("click", () => {
    category.value = "";
    provider.value = "";
    applyFilters();
  });
})();