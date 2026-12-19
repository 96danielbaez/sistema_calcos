(() => {
  const root = document.getElementById("insumos-groups");
  if (!root) return;
  const token = root.dataset.csrf;
  let dragged = null;
  let saving = false;
  const notify = (message, error = false) => {
    let status = document.getElementById("insumos-save-status");
    if (!status) {
      status = document.createElement("span");
      status.id = "insumos-save-status";
      status.className = "insumos-save-status";
      root.appendChild(status);
    }
    status.textContent = message;
    status.dataset.state = error ? "error" : "success";
  };
  const save = async () => {
    if (saving) return;
    saving = true;
    notify("Guardando orden…");
    const orden = Array.from(root.querySelectorAll("tbody[data-drop-group]")).flatMap(tbody =>
      Array.from(tbody.querySelectorAll("tr[data-id]")).map((row, index) => ({
        id: row.dataset.id, grupo: tbody.dataset.dropGroup, orden: index
      }))
    );
    try {
      const body = new URLSearchParams({ _csrf: token, orden: JSON.stringify(orden) });
      const response = await fetch("/insumos/organizacion", {
        method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" }, body
      });
      if (!response.ok) throw new Error("No se pudo guardar");
      notify("Orden guardado");
    } catch {
      notify("No se pudo guardar. Recargá e intentá nuevamente.", true);
    } finally { saving = false; }
  };
  root.querySelectorAll("tr[draggable='true']").forEach(row => {
    row.addEventListener("dragstart", event => {
      if (root.classList.contains("is-sorted")) { event.preventDefault(); return; }
      dragged = row;
      row.classList.add("is-dragging");
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", row.dataset.id);
    });
    row.addEventListener("dragend", () => {
      row.classList.remove("is-dragging");
      root.querySelectorAll(".is-drag-over").forEach(el => el.classList.remove("is-drag-over"));
      dragged = null;
    });
  });
  root.querySelectorAll("tbody[data-drop-group]").forEach(tbody => {
    tbody.addEventListener("dragover", event => {
      if (!dragged || root.classList.contains("is-sorted")) return;
      event.preventDefault();
      const after = Array.from(tbody.querySelectorAll("tr[data-id]:not(.is-dragging)")).find(row => {
        const rect = row.getBoundingClientRect();
        return event.clientY < rect.top + rect.height / 2;
      });
      tbody.insertBefore(dragged, after || null);
      const placeholder = tbody.querySelector(".insumos-drop-placeholder");
      if (placeholder) tbody.appendChild(placeholder);
      tbody.classList.add("is-drag-over");
    });
    tbody.addEventListener("dragleave", event => {
      if (!tbody.contains(event.relatedTarget)) tbody.classList.remove("is-drag-over");
    });
    tbody.addEventListener("drop", event => {
      if (!dragged) return;
      event.preventDefault();
      tbody.classList.remove("is-drag-over");
      dragged.dataset.group = tbody.dataset.dropGroup;
      save();
    });
  });
  root.querySelectorAll(".insumos-rename-group").forEach(button => {
    button.addEventListener("click", async () => {
      const nombre = prompt("Nuevo nombre del grupo:", button.dataset.name);
      if (nombre === null || !nombre.trim()) return;
      const form = document.createElement("form");
      form.method = "POST";
      form.action = "/insumos/grupos/" + encodeURIComponent(button.dataset.id) + "/renombrar";
      const csrf = document.createElement("input"); csrf.type="hidden"; csrf.name="_csrf"; csrf.value=token;
      const field = document.createElement("input"); field.name="nombre"; field.value=nombre.trim();
      form.append(csrf,field); root.appendChild(form); form.submit();
    });
  });
})();