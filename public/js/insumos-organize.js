(() => {
  const root = document.getElementById("insumos-groups");
  if (!root) return;
  const token = root.dataset.csrf;
  let dragged = null;
  let changed = false;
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
      const body = new URLSearchParams({ _csrf: token, orden: JSON.stringify(orden) });
      const response = await fetch("/insumos/organizacion", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
          "Accept": "application/json"
        },
        body
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) {
        throw new Error(result.error || `El servidor respondió con estado ${response.status}.`);
      }
      root.querySelectorAll("tbody[data-drop-group]").forEach(tbody => {
        tbody.querySelectorAll("tr[data-id]").forEach((row, index) => {
          row.dataset.order = String(index);
        });
      });
      notify("Orden y grupos guardados");
    } catch (error) {
      notify(error.message || "No se pudo guardar. Recargá e intentá nuevamente.", true);
    } finally {
      saving = false;
      if (pendingSave) save();
    }
  };

  // Durante el arrastre no se modifica la altura de los grupos vacíos.
  // En grupos vacíos se reutiliza el marcador existente; en los demás se muestra una guía.
  let dropMarker = null;
  let sourceTbody = null;
  let targetTbody = null;

  const makeDropMarker = () => {
    const row = document.createElement("tr");
    row.className = "insumos-drag-placeholder";
    for (let i = 0; i < 10; i++) row.appendChild(document.createElement("td"));
    return row;
  };

  const cleanupDrag = () => {
    if (dropMarker) dropMarker.remove();
    dropMarker = null;
    root.querySelectorAll(".is-drag-over").forEach(el => el.classList.remove("is-drag-over"));
    if (dragged) dragged.classList.remove("is-dragging");
    dragged = null;
    sourceTbody = null;
    targetTbody = null;
  };

  root.addEventListener("dragstart", event => {
    const row = event.target.closest("tr[draggable='true'][data-id]");
    if (!row || !root.contains(row) || root.classList.contains("is-sorted")) {
      event.preventDefault();
      return;
    }
    dragged = row;
    sourceTbody = row.parentElement;
    changed = false;
    row.classList.add("is-dragging");
    dropMarker = makeDropMarker();
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", row.dataset.id);
  });

  root.addEventListener("dragend", () => {
    cleanupDrag();
    if (changed) {
      changed = false;
      save();
    }
  });

  root.querySelectorAll("tbody[data-drop-group]").forEach(tbody => {
    tbody.addEventListener("dragover", event => {
      if (!dragged || root.classList.contains("is-sorted")) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      targetTbody = tbody;

      // No insertar filas adicionales en grupos vacíos: su placeholder conserva
      // exactamente la altura y sirve como zona de destino.
      const rows = Array.from(tbody.querySelectorAll("tr[data-id]:not(.is-dragging)"));
      const emptyPlaceholder = tbody.querySelector(".insumos-drop-placeholder");
      if (!rows.length && emptyPlaceholder) {
        if (dropMarker.parentElement) dropMarker.remove();
      } else {
        const after = rows.find(row => {
          const rect = row.getBoundingClientRect();
          return event.clientY < rect.top + rect.height / 2;
        });
        const insertionPoint = after || null;
        if (dropMarker.parentElement !== tbody || dropMarker.nextElementSibling !== insertionPoint) {
          tbody.insertBefore(dropMarker, insertionPoint);
        }
      }

      root.querySelectorAll("tbody.is-drag-over").forEach(el => {
        if (el !== tbody) el.classList.remove("is-drag-over");
      });
      tbody.classList.add("is-drag-over");
    });

    // No retirar el estado visual en dragleave: los navegadores lo disparan
    // al pasar entre celdas y eso hacía parpadear/colapsar los grupos vacíos.

    tbody.addEventListener("drop", event => {
      if (!dragged || targetTbody !== tbody) return;
      event.preventDefault();
      const emptyPlaceholder = tbody.querySelector(".insumos-drop-placeholder");
      if (dropMarker && dropMarker.parentElement === tbody) {
        tbody.insertBefore(dragged, dropMarker);
      } else if (emptyPlaceholder) {
        tbody.insertBefore(dragged, emptyPlaceholder);
      } else {
        tbody.appendChild(dragged);
      }
      dragged.dataset.group = tbody.dataset.dropGroup;
      if (dropMarker) dropMarker.remove();
      dropMarker = null;
      syncPlaceholder(sourceTbody);
      syncPlaceholder(tbody);
      changed = true;
      cleanupDrag();
      if (changed) {
        changed = false;
        save();
      }
    });
  });

  const syncPlaceholder = tbody => {
    if (!tbody) return;
    const placeholders = tbody.querySelectorAll(".insumos-drop-placeholder");
    if (tbody.querySelector("tr[data-id]")) {
      placeholders.forEach(row => row.remove());
      return;
    }
    if (!placeholders.length) {
      const row = document.createElement("tr");
      row.className = "insumos-drop-placeholder";
      for (let i = 0; i < 10; i++) {
        const cell = document.createElement("td");
        if (i === 1) cell.textContent = "Arrastrá materiales hasta acá";
        row.appendChild(cell);
      }
      tbody.appendChild(row);
    }
  };

  root.querySelectorAll(".insumos-rename-group").forEach(button => {
    button.addEventListener("click", () => {
      const nombre = prompt("Nuevo nombre del grupo:", button.dataset.name);
      if (nombre === null || !nombre.trim()) return;
      const form = document.createElement("form");
      form.method = "POST";
      form.action = "/insumos/grupos/" + encodeURIComponent(button.dataset.id) + "/renombrar";
      const csrf = document.createElement("input");
      csrf.type = "hidden"; csrf.name = "_csrf"; csrf.value = token;
      const field = document.createElement("input");
      field.name = "nombre"; field.value = nombre.trim();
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
    if (!nombre) { input.focus(); return; }
    const original = button.textContent;
    button.disabled = true;
    button.textContent = "Creando…";
    try {
      const response = await fetch(form.action, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8", "Accept": "application/json" },
        body: new URLSearchParams({ _csrf: form.querySelector('[name="_csrf"]').value, nombre })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.error || "No se pudo crear el grupo.");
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