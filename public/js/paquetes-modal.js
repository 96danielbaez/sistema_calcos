(() => {
  const modal = document.getElementById("paquete-modal");
  if (!modal) return;
  const openButtons = [document.getElementById("open-paquete-modal"), document.getElementById("open-paquete-modal-empty")].filter(Boolean);
  const closeButtons = modal.querySelectorAll("[data-close-paquete-modal]");
  const firstField = modal.querySelector('input[name="nombre"]');
  const form = modal.querySelector("form");
  const list = document.getElementById("paquete-insumos-list");
  const addButton = document.getElementById("add-paquete-insumo");
  const jsonInput = document.getElementById("paquete-insumos-json");
  const optionsNode = document.getElementById("paquete-insumo-options");
  let previousFocus = null;
  let options = [];
  try { options = JSON.parse(optionsNode?.textContent || "[]"); } catch {}
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function addRow(data = {}) {
    if (!list || !options.length) return;
    const row = document.createElement("div");
    row.className = "paquete-insumo-row";
    row.innerHTML = '<select class="paquete-insumo-select" aria-label="Insumo"><option value="">Seleccionar insumo</option>' +
      options.map(item => '<option value="' + escapeHtml(item.id) + '">' + escapeHtml(item.nombre) + ' · ' + escapeHtml(item.unidad) + '</option>').join("") +
      '</select><label class="paquete-insumo-quantity"><span>Cantidad</span><input class="paquete-insumo-qty" type="number" min="0.01" step="any" placeholder="Cantidad" value="' + escapeHtml(data.cantidad ?? "1") + '"></label><button type="button" class="paquete-insumo-remove" aria-label="Quitar insumo" title="Quitar">×</button>';
    list.appendChild(row);
    if (data.insumoId) row.querySelector("select").value = data.insumoId;
  }
  function syncJson() {
    if (!list || !jsonInput) return;
    const items = [...list.querySelectorAll(".paquete-insumo-row")].map(row => ({
      insumoId: row.querySelector("select").value,
      cantidad: row.querySelector("input").value
    })).filter(item => item.insumoId);
    jsonInput.value = JSON.stringify(items);
  }
  if (addButton) addButton.addEventListener("click", () => addRow());
  if (list) {
    list.addEventListener("click", event => {
      if (event.target.closest(".paquete-insumo-remove")) {
        event.target.closest(".paquete-insumo-row")?.remove();
        syncJson();
      }
    });
    list.addEventListener("change", syncJson);
    list.addEventListener("input", syncJson);
  }
  if (form) form.addEventListener("submit", event => {
    syncJson();
    const rows = [...(list?.querySelectorAll(".paquete-insumo-row") || [])];
    const invalid = rows.some(row => row.querySelector("select").value && !(Number(row.querySelector("input").value) > 0));
    if (invalid) {
      event.preventDefault();
      window.showToast?.("Ingresá una cantidad válida para cada insumo seleccionado.", "error");
      return;
    }
  });
  function openModal() {
    previousFocus = document.activeElement;
    modal.hidden = false;
    document.body.classList.add("paquete-modal-open");
    window.requestAnimationFrame(() => firstField?.focus());
  }
  function closeModal() {
    modal.hidden = true;
    document.body.classList.remove("paquete-modal-open");
    previousFocus?.focus();
  }
  openButtons.forEach(button => button.addEventListener("click", openModal));
  closeButtons.forEach(button => button.addEventListener("click", closeModal));
  document.addEventListener("keydown", event => { if (event.key === "Escape" && !modal.hidden) closeModal(); });
  if (!modal.hidden) {
    document.body.classList.add("paquete-modal-open");
    window.requestAnimationFrame(() => firstField?.focus());
  }
})();