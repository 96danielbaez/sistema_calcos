(() => {
  const form = document.getElementById("finance-costing-form");
  if (!form) return;

  const quotePanel = document.getElementById("finance-quote-panel");
  const manualPanel = document.getElementById("finance-manual-panel");
  const quoteSelect = document.getElementById("finance-quote-select");
  const items = document.getElementById("finance-manual-items");
  const addButton = document.getElementById("finance-add-item");
  const template = () => {
    const row = document.createElement("div");
    row.className = "finance-manual-item";
    const inventoryOptions = document.getElementById("finance-inventory-options")?.innerHTML || '<option value="">No descontar del stock</option>';
    row.innerHTML = '<label class="finance-field finance-item-name"><span>Insumo / concepto</span><input name="itemNombre" list="finance-material-options" maxlength="160" placeholder="Ej. Vinilo holográfico"><select name="itemInsumoId" aria-label="Vincular con inventario">' + inventoryOptions + '</select></label>' +
      '<label class="finance-field"><span>Cantidad</span><input name="itemCantidad" type="number" min="0.01" step="any" placeholder="1"></label>' +
      '<label class="finance-field"><span>Unidad</span><input name="itemUnidad" maxlength="30" placeholder="metros"></label>' +
      '<label class="finance-field"><span>Precio unitario</span><input name="itemPrecioUnitario" type="number" min="0" step="0.01" placeholder="0,00"></label>' +
      '<button type="button" class="finance-remove-item" aria-label="Eliminar concepto" title="Eliminar concepto">×</button>';
    return row;
  };

  function updateMode() {
    const selected = form.querySelector('input[name="origen"]:checked')?.value || "manual";
    const quoteMode = selected === "cotizacion";
    quotePanel.hidden = !quoteMode;
    manualPanel.hidden = quoteMode;
    if (quoteSelect) quoteSelect.required = quoteMode;
    manualPanel.querySelectorAll("input, select").forEach(input => {
      input.disabled = quoteMode;
    });
    if (quoteSelect) quoteSelect.disabled = !quoteMode;
  }

  form.querySelectorAll('input[name="origen"]').forEach(radio => radio.addEventListener("change", updateMode));
  updateMode();

  addButton?.addEventListener("click", () => {
    if (items && items.children.length < 50) items.appendChild(template());
  });

  items?.addEventListener("click", event => {
    const button = event.target.closest(".finance-remove-item");
    if (!button) return;
    const row = button.closest(".finance-manual-item");
    if (items.children.length > 1) row.remove();
    else row.querySelectorAll("input, select").forEach(input => { input.value = ""; });
  });

  items?.addEventListener("change", event => {
    const row = event.target.closest(".finance-manual-item");
    if (!row) return;
    const stockSelect = event.target.closest('select[name="itemInsumoId"]');
    if (stockSelect) {
      const option = stockSelect.selectedOptions[0];
      if (option?.value) {
        row.querySelector('[name="itemNombre"]').value = option.dataset.name || option.textContent.trim();
        row.querySelector('[name="itemUnidad"]').value = option.dataset.unit || "";
        row.querySelector('[name="itemPrecioUnitario"]').value = option.dataset.price || "";
      }
      return;
    }
    const input = event.target.closest('input[list="finance-material-options"]');
    if (!input) return;
    const option = [...document.querySelectorAll("#finance-material-options option")].find(item => item.value === input.value);
    if (!option) return;
    const unit = row.querySelector('[name="itemUnidad"]');
    const price = row.querySelector('[name="itemPrecioUnitario"]');
    if (unit && !unit.value) unit.value = option.dataset.unit || "";
    if (price && !price.value) price.value = option.dataset.price || "";
  });

  form.addEventListener("submit", event => {
    if (form.querySelector('input[name="origen"]:checked')?.value === "cotizacion" && !quoteSelect?.value) {
      event.preventDefault();
      quoteSelect?.focus();
      quoteSelect?.setCustomValidity("Seleccioná una cotización guardada.");
      quoteSelect?.reportValidity();
      quoteSelect?.addEventListener("change", () => quoteSelect.setCustomValidity(""), { once: true });
    }
  });
})();
