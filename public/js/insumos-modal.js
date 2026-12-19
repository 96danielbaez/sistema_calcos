(() => {
  const modal = document.getElementById("insumo-modal");
  if (!modal) return;

  const openButtons = [
    document.getElementById("open-insumo-modal"),
    document.getElementById("open-insumo-modal-empty")
  ].filter(Boolean);
  const closeButtons = modal.querySelectorAll("[data-close-insumo-modal]");
  const form = modal.querySelector("form.order-form");
  const firstField = modal.querySelector('input[name="urlProveedor"]');
  const title = document.getElementById("insumo-modal-title");
  let previousFocus = null;

  function prepareNewInsumo() {
    if (!form) return;

    form.action = "/insumos";
    form.reset();

    const setValue = (selector, value) => {
      const field = form.querySelector(selector);
      if (field) field.value = value;
    };

    setValue('[name="urlProveedor"]', "");
    setValue('[name="nombre"]', "");
    setValue('[name="categoria"]', "VINILO");
    setValue('[name="unidad"]', "metros");
    setValue('[name="anchoCm"]', "");
    setValue('[name="cantidad"]', "1");
    setValue('[name="precioTotal"]', "");
    setValue("#precioUnitarioPreview", "");
    setValue('[name="proveedor"]', "");
    setValue('[name="notas"]', "");

    const category = form.querySelector('[name="categoria"]');
    category?.dispatchEvent(new Event("change", { bubbles: true }));

    const scrapeUrl = form.querySelector("#scrapeUrl");
    scrapeUrl?.dispatchEvent(new Event("input", { bubbles: true }));

    const scrapeStatus = form.querySelector("#scrapeStatus");
    if (scrapeStatus) {
      scrapeStatus.textContent = "Se completarán el nombre y el precio normal publicado.";
      delete scrapeStatus.dataset.state;
    }

    const scrapeButton = form.querySelector("#applyScrape");
    if (scrapeButton) {
      scrapeButton.disabled = false;
      scrapeButton.textContent = "Aplicar scrap";
    }

    if (title) title.textContent = "Nuevo insumo";
  }

  function openModal(isNew = false) {
    if (isNew) prepareNewInsumo();
    previousFocus = document.activeElement;
    modal.hidden = false;
    document.body.classList.add("insumo-modal-open");
    window.requestAnimationFrame(() => firstField?.focus());
  }

  function closeModal() {
    if (/^\/insumos\/[^/]+\/editar\/?$/.test(window.location.pathname)) {
      window.history.replaceState(window.history.state, "", "/insumos/");
    }
    modal.hidden = true;
    document.body.classList.remove("insumo-modal-open");
    previousFocus?.focus();
  }

  openButtons.forEach(button => button.addEventListener("click", () => openModal(true)));
  closeButtons.forEach(button => button.addEventListener("click", closeModal));

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !modal.hidden) closeModal();
  });

  if (!modal.hidden) {
    document.body.classList.add("insumo-modal-open");
    window.requestAnimationFrame(() => firstField?.focus());
  }
})();
