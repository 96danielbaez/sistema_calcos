document.addEventListener("DOMContentLoaded", () => {
  function init(form, initial = null) {
    const selector = form.querySelector("[data-vinyl-selector]");
    if (!selector || selector.dataset.initialized === "true") return;
    selector.dataset.initialized = "true";
    const list = selector.querySelector("[data-vinyl-list]");
    const template = selector.querySelector("[data-vinyl-template]") || form.querySelector("[data-vinyl-template]");
    const hidden = selector.querySelector("[data-vinyl-json]");
    if (!list || !template || !hidden) return;

    function sync() {
      const values = Array.from(list.querySelectorAll("[data-vinyl-row]")).map(row => {
        const material = row.querySelector("[data-vinyl-material]");
        const color = row.querySelector("[data-vinyl-color]");
        const option = color.selectedOptions[0];
        return {
          insumoId: material.value,
          colorNombre: option?.dataset.name || color.value,
          colorCategoria: option?.dataset.category || "",
          colorHex: option?.dataset.hex || "",
          cantidad: Number(row.dataset.quantity || 1),
          paqueteItemIndex: row.dataset.packageItemIndex === undefined ? null : Number(row.dataset.packageItemIndex),
          paqueteMetroIndex: row.dataset.packageMetroIndex === undefined ? null : Number(row.dataset.packageMetroIndex)
        };
      }).filter(item => item.insumoId && item.colorNombre && item.colorHex);
      hidden.value = JSON.stringify(values);
    }

    function addRow(value = {}, locked = false) {
      const row = template.content.firstElementChild.cloneNode(true);
      const material = row.querySelector("[data-vinyl-material]");
      const color = row.querySelector("[data-vinyl-color]");
      const preview = row.querySelector("[data-vinyl-preview]");
      const quantity = Number(value.cantidad || 1);
      row.dataset.quantity = String(quantity);
      if (value.paqueteItemIndex !== undefined && value.paqueteItemIndex !== null) row.dataset.packageItemIndex = String(value.paqueteItemIndex);
      else delete row.dataset.packageItemIndex;
      if (value.paqueteMetroIndex !== undefined && value.paqueteMetroIndex !== null) row.dataset.packageMetroIndex = String(value.paqueteMetroIndex);
      else delete row.dataset.packageMetroIndex;
      const quantityLabel = row.querySelector("[data-vinyl-quantity]");
      if (quantityLabel) quantityLabel.textContent = quantity.toLocaleString("es-AR") + " m";
      material.value = value.insumoId || "";
      material.disabled = locked;
      const removeButton = row.querySelector("[data-vinyl-remove]");
      if (removeButton) removeButton.hidden = locked;
      function filterColors() {
        const selectedMaterial = material.selectedOptions[0];
        let allowed = [];
        try { allowed = JSON.parse(selectedMaterial?.dataset.colors || "[]"); } catch {}
        Array.from(color.options).forEach(option => {
          if (!option.dataset.name) return;
          const key = (option.dataset.category || "") + "|||" + option.dataset.name;
          const visible = allowed.includes(key);
          option.hidden = !visible;
          option.disabled = !visible;
        });
        const placeholder = color.options[0];
        if (placeholder) placeholder.textContent = material.value
          ? (allowed.length ? "Elegir color" : "Este insumo no tiene colores asignados")
          : "Primero elegí un vinilo";
        if (color.selectedOptions[0]?.disabled) color.value = "";
        color.disabled = !material.value || allowed.length === 0;
      }
      filterColors();
      const matchingOption = Array.from(color.options).find(option => !option.disabled && option.dataset.name === (value.colorNombre || "") && (option.dataset.category || "") === (value.colorCategoria || ""));
      if (matchingOption) color.value = matchingOption.value;
      else color.value = "";
      function paint() {
        const option = color.selectedOptions[0];
        const hex = option?.dataset.hex || "transparent";
        preview.style.backgroundColor = hex;
        preview.title = option?.dataset.name ? option.dataset.name + " · " + hex : "Sin color seleccionado";
        sync();
      }
      material.addEventListener("change", () => { filterColors(); paint(); });
      color.addEventListener("change", paint);
      row.querySelector("[data-vinyl-remove]").addEventListener("click", () => { row.remove(); sync(); });
      list.appendChild(row);
      paint();
    }

    function set(values, options = {}) {
      list.replaceChildren();
      const locked = options.locked === true;
      selector.querySelector("[data-vinyl-add]")?.toggleAttribute("hidden", locked);
      (Array.isArray(values) ? values : []).forEach(value => addRow(value, locked));
      sync();
    }
    selector.addEventListener("click", event => {
      if (event.target.closest("[data-vinyl-add]")) addRow();
    });
    set(initial !== null ? initial : (() => { try { return JSON.parse(hidden.value || "[]"); } catch { return []; } })());
    form.addEventListener("submit", sync);
    form._setVinyls = set;
  }

  document.querySelectorAll("form").forEach(form => init(form));
  window.PedidoVinilos = {
    set(form, values, options = {}) {
      if (!form?._setVinyls) init(form, []);
      form?._setVinyls?.(values, options);
    }
  };
});