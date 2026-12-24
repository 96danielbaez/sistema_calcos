(() => {
  const root = document.getElementById("insumos-groups");
  if (!root) return;

  const token = root.dataset.csrf;
  let dragged = null;
  let sourceTbody = null;
  let sourceIndex = -1;
  let targetTbody = null;
  let saving = false;
  let pendingSave = false;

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
    if (saving) {
      pendingSave = true;
      return;
    }
    saving = true;
    pendingSave = false;
    notify("Guardando orden…");

    const orden = Array.from(root.querySelectorAll("tbody[data-drop-group]")).flatMap(tbody =>
      Array.from(tbody.querySelectorAll("tr[data-id]")).map((row, index) => ({
        id: row.dataset.id,
        grupo: tbody.dataset.dropGroup,
        orden: index
      }))
    );

    try {
      const response = await fetch("/insumos/organizacion", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
          "Accept": "application/json"
        },
        body: new URLSearchParams({ _csrf: token, orden: JSON.stringify(orden) })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) {
        throw new Error(result.error || `El servidor respondió con estado ${response.status}.`);
      }
      notify("Orden y grupos guardados");
    } catch (error) {
      notify(error.message || "No se pudo guardar. Recargá e intentá nuevamente.", true);
    } finally {
      saving = false;
      if (pendingSave) save();
    }
  };

  const clearDragState = () => {
    root.querySelectorAll(".is-drag-over").forEach(element => element.classList.remove("is-drag-over"));
    if (dragged) dragged.classList.remove("is-dragging");
    dragged = null;
    sourceTbody = null;
    sourceIndex = -1;
    targetTbody = null;
  };

  root.addEventListener("dragstart", event => {
    const row = event.target.closest("tr[draggable='true'][data-id]");
    if (!row || !root.contains(row) || root.classList.contains("is-sorted")) {
      event.preventDefault();
      return;
    }

    dragged = row;
    sourceTbody = row.closest("tbody[data-drop-group]");
    sourceIndex = Array.from(sourceTbody.querySelectorAll("tr[data-id]")).indexOf(row);
    targetTbody = sourceTbody;
    row.classList.add("is-dragging");
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", row.dataset.id);
  });

  // El listener está en el contenedor: también recibe eventos sobre grupos vacíos.
  root.addEventListener("dragover", event => {
    if (!dragged || root.classList.contains("is-sorted")) return;
    const wrapper = event.target.closest(".insumos-group .table-scroll");
    const tbody = wrapper && wrapper.querySelector("tbody[data-drop-group]");
    if (!tbody) return;

    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    targetTbody = tbody;

    root.querySelectorAll("tbody.is-drag-over").forEach(element => {
      if (element !== tbody) element.classList.remove("is-drag-over");
    });
    tbody.classList.add("is-drag-over");
  });

  root.addEventListener("drop", event => {
    if (!dragged) return;
    const wrapper = event.target.closest(".insumos-group .table-scroll");
    const tbody = wrapper && wrapper.querySelector("tbody[data-drop-group]");
    if (!tbody || tbody !== targetTbody) return;

    event.preventDefault();
    event.stopPropagation();

    // Se calcula el destino con las filas reales, sin insertar filas auxiliares
    // que alteren el ancho o el alto de las columnas durante el arrastre.
    const rows = Array.from(tbody.querySelectorAll("tr[data-id]")).filter(row => row !== dragged);
    const after = rows.find(row => {
      const rect = row.getBoundingClientRect();
      return event.clientY < rect.top + rect.height / 2;
    });

    if (after) tbody.insertBefore(dragged, after);
    else tbody.appendChild(dragged);

    const finalIndex = Array.from(tbody.querySelectorAll("tr[data-id]")).indexOf(dragged);
    const didChange = sourceTbody !== tbody || sourceIndex !== finalIndex;
    dragged.dataset.group = tbody.dataset.dropGroup;

    clearDragState();
    if (didChange) save();
  });

  root.addEventListener("dragend", () => {
    clearDragState();
  });

  root.querySelectorAll(".insumos-rename-group").forEach(button => {
    button.addEventListener("click", () => {
      const nombre = prompt("Nuevo nombre del grupo:", button.dataset.name);
      if (nombre === null || !nombre.trim()) return;
      const form = document.createElement("form");
      form.method = "POST";
      form.action = "/insumos/grupos/" + encodeURIComponent(button.dataset.id) + "/renombrar";
      const csrf = document.createElement("input");
      csrf.type = "hidden";
      csrf.name = "_csrf";
      csrf.value = token;
      const field = document.createElement("input");
      field.name = "nombre";
      field.value = nombre.trim();
      form.append(csrf, field);
      root.appendChild(form);
      form.submit();
    });
  });
})();

(() => {
  const form = document.getElementById("insumos-new-group");
  if (!form) return;
  const input = form.querySelector('input[name="nombre"]');
  const button = form.querySelector('button[type="submit"]');

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const nombre = input.value.trim().replace(/\\s+/g, " ");
    if (!nombre) {
      input.focus();
      return;
    }

    const original = button.textContent;
    button.disabled = true;
    button.textContent = "Creando…";
    try {
      const response = await fetch(form.action, {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
          "Accept": "application/json"
        },
        body: new URLSearchParams({
          _csrf: form.querySelector('[name="_csrf"]').value,
          nombre
        })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) {
        throw new Error(result.error || "No se pudo crear el grupo.");
      }
      window.location.reload();
    } catch (error) {
      let status = document.getElementById("insumos-group-create-status");
      if (!status) {
        status = document.createElement("p");
        status.id = "insumos-group-create-status";
        status.className = "field-help";
        status.setAttribute("role", "alert");
        form.insertAdjacentElement("afterend", status);
      }
      status.textContent = error.message || "No se pudo crear el grupo.";
      button.disabled = false;
      button.textContent = original;
    }
  });
})();
