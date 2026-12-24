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
      // Escuchar desde el contenedor, no desde tbody: un tbody vacío no tiene
  // altura y por eso no recibe dragover/drop.
  root.querySelectorAll(".insumos-group .table-scroll").forEach(wrapper => {
    const tbody = wrapper.querySelector("tbody[data-drop-group]");
    if (!tbody) return;

    wrapper.addEventListener("dragover", event => {
      if (!dragged || root.classList.contains("is-sorted")) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      targetTbody = tbody;

      const rows = Array.from(tbody.querySelectorAll("tr[data-id]:not(.is-dragging)"));
      if (!rows.length) {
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

    wrapper.addEventListener("drop", event => {
      if (!dragged || targetTbody !== tbody) return;
      event.preventDefault();
      if (dropMarker && dropMarker.parentElement === tbody) {
        tbody.insertBefore(dragged, dropMarker);
      } else {
        // En grupos vacíos se inserta directamente; el wrapper recibe el drop.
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
    // El estado vacío se representa fuera de la tabla mediante .table-scroll::after.
    // Así no agregamos filas/celdas que alteren el cálculo de anchos del thead.
    tbody.querySelectorAll(".insumos-drop-placeholder").forEach(row => row.remove());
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