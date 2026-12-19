(() => {
  const nav = document.querySelector("[data-sidebar-nav]");
  const editor = document.querySelector("[data-sidebar-editor]");
  if (!nav || !editor) return;

  const editButton = editor.querySelector("[data-menu-edit]");
  const saveButton = editor.querySelector("[data-menu-save]");
  const cancelButton = editor.querySelector("[data-menu-cancel]");
  const status = editor.querySelector("[data-menu-status]");
  const csrf = editor.dataset.csrf;
  let originalOrder = [];
  let dragging = null;

  const items = () => [...nav.querySelectorAll("[data-menu-id]")];
  const currentOrder = () => items().map((item) => item.dataset.menuId);
  const setEditing = (enabled) => {
    nav.classList.toggle("is-reordering", enabled);
    editButton.hidden = enabled;
    saveButton.hidden = !enabled;
    cancelButton.hidden = !enabled;
    items().forEach((item) => { item.draggable = enabled; });
    status.textContent = enabled ? "Arrastrá las opciones para cambiar su posición." : "";
  };

  editButton.addEventListener("click", () => {
    originalOrder = currentOrder();
    setEditing(true);
  });

  cancelButton.addEventListener("click", () => {
    const byId = new Map(items().map((item) => [item.dataset.menuId, item]));
    originalOrder.forEach((id) => { if (byId.has(id)) nav.appendChild(byId.get(id)); });
    setEditing(false);
  });

  saveButton.addEventListener("click", async () => {
    saveButton.disabled = true;
    status.textContent = "Guardando orden…";
    try {
      const body = new URLSearchParams({ _csrf: csrf, orden: JSON.stringify(currentOrder()) });
      const response = await fetch("/menu/orden", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
        body
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || "No se pudo guardar el orden.");
      setEditing(false);
      status.textContent = "Orden guardado.";
    } catch (error) {
      status.textContent = error.message || "No se pudo guardar el orden.";
    } finally {
      saveButton.disabled = false;
    }
  });

  nav.addEventListener("click", (event) => {
    if (nav.classList.contains("is-reordering")) event.preventDefault();
  });

  nav.addEventListener("dragstart", (event) => {
    const item = event.target.closest("[data-menu-id]");
    if (!nav.classList.contains("is-reordering") || !item) return;
    dragging = item;
    item.classList.add("is-dragging");
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", item.dataset.menuId);
  });

  nav.addEventListener("dragover", (event) => {
    if (!dragging) return;
    event.preventDefault();
    const target = event.target.closest("[data-menu-id]");
    if (!target || target === dragging) return;
    const rect = target.getBoundingClientRect();
    const after = event.clientY > rect.top + rect.height / 2;
    nav.insertBefore(dragging, after ? target.nextSibling : target);
  });

  nav.addEventListener("dragend", () => {
    dragging?.classList.remove("is-dragging");
    dragging = null;
  });
})();
