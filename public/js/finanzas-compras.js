(() => {
  const form = document.getElementById("finance-purchase-form");
  const rows = document.getElementById("finance-purchase-items");
  const add = document.getElementById("finance-purchase-add");
  if (!form || !rows) return;

  const options = [...form.querySelectorAll('select[name="insumoId"]')][0]?.innerHTML || "";
  function createRow() {
    const row = document.createElement("div");
    row.className = "finance-purchase-item";
    row.innerHTML = '<label class="finance-field"><span>Material</span><select name="insumoId" required>' + options + '</select></label>' +
      '<label class="finance-field"><span>Cantidad</span><input name="cantidad" type="number" min="0.001" step="any" placeholder="1" required></label>' +
      '<label class="finance-field"><span>Precio por unidad (ARS)</span><input name="precioUnitario" type="number" min="0" step="0.01" placeholder="0,00" required></label>' +
      '<button type="button" class="finance-remove-item" aria-label="Eliminar material">×</button>';
    return row;
  }
  add?.addEventListener("click", () => {
    if (rows.children.length < 50) rows.appendChild(createRow());
  });
  rows.addEventListener("click", event => {
    const button = event.target.closest(".finance-remove-item");
    if (!button) return;
    if (rows.children.length > 1) button.closest(".finance-purchase-item").remove();
    else {
      const row = button.closest(".finance-purchase-item");
      row.querySelector("select").value = "";
      row.querySelectorAll("input").forEach(input => input.value = "");
    }
  });
  rows.addEventListener("change", event => {
    const select = event.target.closest('select[name="insumoId"]');
    if (!select) return;
    const option = select.selectedOptions[0];
    const row = select.closest(".finance-purchase-item");
    const price = row.querySelector('[name="precioUnitario"]');
    if (option?.dataset.price && !price.value) price.value = option.dataset.price;
  });
  document.getElementById("finance-reorder-list")?.addEventListener("click", event => {
    const button = event.target.closest("[data-add-reorder]");
    if (!button) return;
    const recommendation = button.closest("[data-reorder-item]");
    const id = recommendation?.dataset.insumoId;
    const quantity = recommendation?.dataset.suggestedQuantity;
    if (!id || !(Number(quantity) > 0)) return;
    let row = [...rows.querySelectorAll(".finance-purchase-item")].find(item => item.querySelector('select[name="insumoId"]').value === id);
    if (!row) {
      row = createRow();
      rows.appendChild(row);
      row.querySelector('select[name="insumoId"]').value = id;
    }
    row.querySelector('[name="cantidad"]').value = quantity;
    const price = row.querySelector('[name="precioUnitario"]');
    if (!price.value) price.value = row.querySelector('select[name="insumoId"]').selectedOptions[0]?.dataset.price || "";
    form.scrollIntoView({ behavior: "smooth", block: "start" });
    row.querySelector('[name="cantidad"]').focus();
  });

  form.addEventListener("submit", event => {
    const selected = [...rows.querySelectorAll('select[name="insumoId"]')].map(s => s.value).filter(Boolean);
    if (new Set(selected).size !== selected.length) {
      event.preventDefault();
      alert("No repitas el mismo material en varias filas. Sumá las cantidades en una sola línea.");
    }
  });
})();
