(() => {
  const category = document.getElementById("filter-category");
  const provider = document.getElementById("filter-provider");
  const clear = document.getElementById("clear-insumos-filters");
  const sort = document.getElementById("sort-insumos");
  const groups = document.getElementById("insumos-groups");
  const visibleCount = document.getElementById("insumos-visible-count");
  if (!category || !provider || !clear || !groups) return;
  const rows = Array.from(groups.querySelectorAll("tr[data-id]"));
  const token = groups.dataset.csrf;
  const preferencesUrl = groups.dataset.preferencesUrl;
  let saveTimer;

  function applyFilters() {
    let visible = 0;
    rows.forEach((row) => {
      const show = (!category.value || row.dataset.category === category.value) &&
        (!provider.value || row.dataset.provider === provider.value);
      row.hidden = !show;
      if (show) visible++;
    });
    groups.querySelectorAll(".insumos-group").forEach((section) => {
      const sectionRows = Array.from(section.querySelectorAll("tr[data-id]"));
      const count = sectionRows.filter(row => !row.hidden).length;
      // Los grupos vacíos deben seguir visibles para poder usarlos como destino
      // de materiales; solo ocultamos grupos que tienen materiales filtrados.
      section.hidden = sectionRows.length > 0 && count === 0;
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
  async function savePreferences() {
    if (!preferencesUrl) return;
    const body = new URLSearchParams({
      _csrf: token,
      categoria: category.value,
      proveedor: provider.value,
      orden: sort?.value || "manual"
    });
    const response = await fetch(preferencesUrl, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8", "Accept": "application/json" },
      body
    });
    if (!response.ok) throw new Error("No se pudieron guardar los filtros.");
  }
  function queueSave() {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => savePreferences().catch(error => console.error(error)), 180);
  }

  category.addEventListener("change", () => { applyFilters(); queueSave(); });
  provider.addEventListener("change", () => { applyFilters(); queueSave(); });
  sort?.addEventListener("change", () => { applySort(); applyFilters(); queueSave(); });
  clear.addEventListener("click", () => {
    category.value = "";
    provider.value = "";
    applyFilters();
    queueSave();
  });
  applySort();
  applyFilters();
})();