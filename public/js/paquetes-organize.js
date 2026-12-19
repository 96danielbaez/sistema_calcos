(() => {
  const tbody = document.getElementById("paquetes-sortable");
  const sort = document.getElementById("sort-paquetes");
  if (!tbody || !sort) return;

  const token = tbody.dataset.csrf;
  let dragged = null;
  let changed = false;
  let saving = false;

  const rows = () => Array.from(tbody.querySelectorAll("tr[data-id]"));
  const notify = (message, error = false) => {
    let status = document.getElementById("paquetes-save-status");
    if (!status) {
      status = document.createElement("span");
      status.id = "paquetes-save-status";
      status.className = "paquetes-save-status";
      tbody.closest(".table-scroll").insertAdjacentElement("afterend", status);
    }
    status.textContent = message;
    status.dataset.state = error ? "error" : "success";
  };

  function applySort() {
    const mode = sort.value;
    const list = rows();
    if (mode === "precio-asc") list.sort((a, b) => Number(a.dataset.price) - Number(b.dataset.price));
    else if (mode === "precio-desc") list.sort((a, b) => Number(b.dataset.price) - Number(a.dataset.price));
    else if (mode === "unidades-asc" || mode === "unidades-desc") {
      list.sort((a, b) => {
        const aMissing = a.dataset.units === "";
        const bMissing = b.dataset.units === "";
        if (aMissing !== bMissing) return aMissing ? 1 : -1;
        const diff = Number(a.dataset.units) - Number(b.dataset.units);
        return mode === "unidades-asc" ? diff : -diff;
      });
    } else list.sort((a, b) => Number(a.dataset.order) - Number(b.dataset.order));
    list.forEach(row => tbody.appendChild(row));
    tbody.classList.toggle("is-sorted", mode !== "manual");
  }

  async function saveOrder() {
    if (saving) return;
    saving = true;
    notify("Guardando orden…");
    const orden = rows().map((row, index) => ({ id: row.dataset.id, orden: index }));
    try {
      const body = new URLSearchParams({ _csrf: token, orden: JSON.stringify(orden) });
      const response = await fetch("/paquetes/orden", {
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
      if (!response.ok || !result.ok) throw new Error(result.error || `El servidor respondió con estado ${response.status}.`);
      rows().forEach((row, index) => { row.dataset.order = String(index); });
      notify("Orden manual guardado");
    } catch (error) {
      notify(error.message || "No se pudo guardar el orden. Recargá e intentá nuevamente.", true);
    } finally {
      saving = false;
    }
  }

  sort.addEventListener("change", applySort);

  rows().forEach(row => {
    row.addEventListener("dragstart", event => {
      if (sort.value !== "manual" || saving) {
        event.preventDefault();
        return;
      }
      dragged = row;
      changed = false;
      row.classList.add("is-dragging");
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", row.dataset.id);
    });
    row.addEventListener("dragend", () => {
      row.classList.remove("is-dragging");
      dragged = null;
      if (changed) {
        changed = false;
        saveOrder();
      }
    });
  });

  tbody.addEventListener("dragover", event => {
    if (!dragged || sort.value !== "manual") return;
    event.preventDefault();
    const after = rows().filter(row => row !== dragged).find(row => {
      const rect = row.getBoundingClientRect();
      return event.clientY < rect.top + rect.height / 2;
    });
    if (dragged.nextElementSibling !== after) changed = true;
    tbody.insertBefore(dragged, after || null);
  });

  tbody.addEventListener("drop", event => {
    if (!dragged) return;
    event.preventDefault();
    changed = true;
  });

  applySort();
})();