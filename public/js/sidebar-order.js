(() => {
  const lists = [...document.querySelectorAll("[data-menu-list]")];
  const editors = [...document.querySelectorAll("[data-menu-editor]")];
  if (!lists.length || !editors.length) return;

  const primaryList = lists[0];
  const primaryEditor = editors[0];
  const editButtons = editors.map(editor => editor.querySelector("[data-menu-edit]")).filter(Boolean);
  const saveButtons = editors.map(editor => editor.querySelector("[data-menu-save]")).filter(Boolean);
  const cancelButtons = editors.map(editor => editor.querySelector("[data-menu-cancel]")).filter(Boolean);
  const statuses = editors.map(editor => editor.querySelector("[data-menu-status]")).filter(Boolean);
  const csrf = primaryEditor.dataset.csrf;
  let originalOrder = [];
  let dragging = null;

  const items = (list) => [...list.querySelectorAll("[data-menu-id]")];
  const currentOrder = () => items(primaryList).map(item => item.dataset.menuId);
  const syncLists = (order) => {
    lists.forEach(list => {
      const byId = new Map(items(list).map(item => [item.dataset.menuId, item]));
      order.forEach(id => { if (byId.has(id)) list.appendChild(byId.get(id)); });
    });
  };
  const setStatus = (message) => statuses.forEach(node => { node.textContent = message; });
  const setEditing = (enabled) => {
    lists.forEach(list => {
      list.classList.toggle("is-reordering", enabled);
      items(list).forEach(item => { item.draggable = enabled; });
    });
    editButtons.forEach(button => { button.hidden = enabled; });
    saveButtons.forEach(button => { button.hidden = !enabled; });
    cancelButtons.forEach(button => { button.hidden = !enabled; });
    setStatus(enabled ? "Arrastrá las opciones para cambiar su posición." : "");
  };

  editButtons.forEach(button => button.addEventListener("click", () => {
    originalOrder = currentOrder();
    setEditing(true);
  }));

  cancelButtons.forEach(button => button.addEventListener("click", () => {
    syncLists(originalOrder);
    setEditing(false);
  }));

  saveButtons.forEach(button => button.addEventListener("click", async () => {
    saveButtons.forEach(control => { control.disabled = true; });
    setStatus("Guardando orden…");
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
      setStatus("Orden guardado.");
    } catch (error) {
      setStatus(error.message || "No se pudo guardar el orden.");
    } finally {
      saveButtons.forEach(control => { control.disabled = false; });
    }
  }));

  lists.forEach(list => {
    list.addEventListener("click", event => {
      if (list.classList.contains("is-reordering")) event.preventDefault();
    });
    list.addEventListener("dragstart", event => {
      const item = event.target.closest("[data-menu-id]");
      if (!list.classList.contains("is-reordering") || !item) return;
      dragging = { item, list };
      item.classList.add("is-dragging");
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", item.dataset.menuId);
    });
    list.addEventListener("dragover", event => {
      if (!dragging || dragging.list !== list) return;
      event.preventDefault();
      const target = event.target.closest("[data-menu-id]");
      if (!target || target === dragging.item) return;
      const rect = target.getBoundingClientRect();
      const horizontal = getComputedStyle(list).flexDirection !== "column";
      const after = horizontal
        ? event.clientX > rect.left + rect.width / 2
        : event.clientY > rect.top + rect.height / 2;
      list.insertBefore(dragging.item, after ? target.nextSibling : target);
    });
    list.addEventListener("dragend", () => {
      dragging?.item.classList.remove("is-dragging");
      dragging = null;
    });
  });
})();
