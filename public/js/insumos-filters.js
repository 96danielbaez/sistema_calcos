(() => {
  const category = document.getElementById("filter-category");
  const provider = document.getElementById("filter-provider");
  const clear = document.getElementById("clear-insumos-filters");
  const sort = document.getElementById("sort-insumos");
  const groups = document.getElementById("insumos-groups");
  const visibleCount = document.getElementById("insumos-visible-count");
  if (!category || !provider || !clear || !groups) return;
  const rows = Array.from(groups.querySelectorAll("tr[data-id]"));

  function applyFilters() {
    let visible = 0;
    rows.forEach((row) => {
      const show = (!category.value || row.dataset.category === category.value) &&
        (!provider.value || row.dataset.provider === provider.value);
      row.hidden = !show;
      if (show) visible++;
    });
    groups.querySelectorAll(".insumos-group").forEach((section) => {
      const count = Array.from(section.querySelectorAll("tr[data-id]")).filter(row => !row.hidden).length;
      section.hidden = count === 0;
      const label = section.querySelector(".insumos-group-heading span");
      if (label) label.textContent = count + " materiales";
    });
    if (visibleCount) visibleCount.textContent = String(visible);
  }
  function applySort() {
    const mode = sort?.value || "manual";
    groups.querySelectorAll("tbody[data-drop-group]").forEach((tbody) => {
      const sorted = Array.from(tbody.querySelectorAll("tr[data-id]"));
      if (mode === "precio-asc") sorted.sort((a,b) => Number(a.dataset.price)-Number(b.dataset.price));
      else if (mode === "precio-desc") sorted.sort((a,b) => Number(b.dataset.price)-Number(a.dataset.price));
      else if (mode === "nombre") sorted.sort((a,b) => a.dataset.name.localeCompare(b.dataset.name,"es"));
      else if (mode === "proveedor") sorted.sort((a,b) => a.dataset.provider.localeCompare(b.dataset.provider,"es"));
      else if (mode === "fecha") sorted.sort((a,b) => Number(a.dataset.date)-Number(b.dataset.date));
      else sorted.sort((a,b) => Number(a.dataset.order)-Number(b.dataset.order));
      sorted.forEach(row => tbody.appendChild(row));
    });
    groups.classList.toggle("is-sorted", mode !== "manual");
  }
  category.addEventListener("change", applyFilters);
  provider.addEventListener("change", applyFilters);
  sort?.addEventListener("change", () => { applySort(); applyFilters(); });
  clear.addEventListener("click", () => { category.value=""; provider.value=""; applyFilters(); });
  applySort();
})();