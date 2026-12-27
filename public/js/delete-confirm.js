(() => {
  const modal = document.getElementById("delete-confirm-modal");
  if (!modal) return;
  // El modal se declara desde el parcial del menú, pero debe vivir directamente en body.
  // Así position:fixed se calcula respecto de la ventana y no del topbar sticky con backdrop-filter.
  if (modal.parentElement !== document.body) document.body.appendChild(modal);
  const message = modal.querySelector("#delete-confirm-message");
  const cancelButtons = modal.querySelectorAll("[data-delete-cancel]");
  const acceptButton = modal.querySelector("[data-delete-accept]");
  let pendingForm = null;
  let pendingAction = null;
  let previousFocus = null;
  function closeModal() {
    modal.hidden = true;
    document.body.classList.remove("delete-confirm-open");
    pendingForm = null;
    pendingAction = null;
    if (previousFocus && typeof previousFocus.focus === "function") {
      try { previousFocus.focus({ preventScroll: true }); }
      catch { previousFocus.focus(); }
    }
  }
  function openModal(form) {
    pendingForm = form;
    previousFocus = document.activeElement;
    message.textContent = form.dataset.confirmMessage || "¿Estás seguro de que querés eliminar este elemento? Esta acción no se puede deshacer.";
    modal.hidden = false;
    document.body.classList.add("delete-confirm-open");
    acceptButton.focus();
  }
  window.showDeleteConfirm = (text, onConfirm) => {
    pendingForm = null;
    pendingAction = typeof onConfirm === "function" ? onConfirm : null;
    previousFocus = document.activeElement;
    message.textContent = text || "¿Estás seguro de que querés eliminar este elemento? Esta acción no se puede deshacer.";
    modal.hidden = false;
    document.body.classList.add("delete-confirm-open");
    acceptButton.focus();
  };
  document.addEventListener("submit", (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    const action = form.getAttribute("action") || "";
    const isDelete = form.hasAttribute("data-confirm-delete") || form.classList.contains("delete-order-form") || /\/eliminar(?:[/?#]|$)/i.test(action);
    if (!isDelete || form.dataset.confirmed === "true") return;
    event.preventDefault();
    openModal(form);
  });
  cancelButtons.forEach((button) => button.addEventListener("click", closeModal));
  acceptButton.addEventListener("click", () => {
    if (pendingAction) {
      const action = pendingAction;
      closeModal();
      action();
      return;
    }
    if (!pendingForm) return;
    const form = pendingForm;
    form.dataset.confirmed = "true";
    closeModal();

    const executeDelete = () => {
      // En Archivados, eliminar mediante navegación nativa. Evita que un
      // POST procesado por el servidor quede sin reflejarse por un fallo de
      // fetch/actualización AJAX, especialmente al borrar el último registro.
      const archivedView = form.matches(".order-delete-form") &&
        new URL(window.location.href).searchParams.get("vista") === "archivados";
      if (archivedView) {
        HTMLFormElement.prototype.submit.call(form);
        return;
      }
      if (form.hasAttribute("data-ajax-delete")) {
        // La confirmación es de un solo uso: permitir volver a confirmar
        // si el mismo formulario se reutiliza para eliminar otro pedido.
        form.removeAttribute("data-confirmed");
        form.dispatchEvent(new CustomEvent("delete-confirmed", { bubbles: true, detail: { form } }));
        return;
      }
      HTMLFormElement.prototype.submit.call(form);
    };

    const item = form.closest(".order-card-wrapper, [data-removable-item], .insumo-card, .paquete-card, .provider-card, tr");
    if (item) {
      item.style.setProperty("--ui-exit-height", item.getBoundingClientRect().height + "px");
      item.classList.add("ui-exit");
      window.setTimeout(executeDelete, 170);
    } else {
      executeDelete();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (modal.hidden) return;
    if (event.key === "Escape") { event.preventDefault(); closeModal(); }
    else if (event.key === "Tab") { event.preventDefault(); acceptButton.focus(); }
  });
})();