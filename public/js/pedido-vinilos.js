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
          colorHex: option?.dataset.hex || ""
        };
      }).filter(item => item.insumoId && item.colorNombre && item.colorHex);
      hidden.value = JSON.stringify(values);
    }

    function addRow(value = {}) {
      const row = template.content.firstElementChild.cloneNode(true);
      const material = row.querySelector("[data-vinyl-material]");
      const color = row.querySelector("[data-vinyl-color]");
      const preview = row.querySelector("[data-vinyl-preview]");
      material.value = value.insumoId || "";
      const matchingOption = Array.from(color.options).find(option => option.dataset.name === (value.colorNombre || "") && (option.dataset.category || "") === (value.colorCategoria || ""));
      if (matchingOption) color.value = matchingOption.value;
      else color.value = value.colorNombre || "";
      function paint() {
        const option = color.selectedOptions[0];
        const hex = option?.dataset.hex || "transparent";
        preview.style.backgroundColor = hex;
        preview.title = option?.dataset.name ? (option.dataset.category ? option.dataset.category + " · " : "") + option.dataset.name + " · " + hex : "Sin color seleccionado";
        sync();
      }
      material.addEventListener("change", sync);
      color.addEventListener("change", paint);
      row.querySelector("[data-vinyl-remove]").addEventListener("click", () => { row.remove(); sync(); });
      list.appendChild(row);
      paint();
    }

    function set(values) {
      list.replaceChildren();
      (Array.isArray(values) ? values : []).forEach(addRow);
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
    set(form, values) {
      if (!form?._setVinyls) init(form, []);
      form?._setVinyls?.(values);
    }
  };
});