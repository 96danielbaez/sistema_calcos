(() => {
  "use strict";

  const form = document.getElementById("activity-filters");
  const list = document.getElementById("activity-list");
  const total = document.getElementById("activity-total");
  const updated = document.getElementById("activity-updated");
  const note = document.getElementById("activity-note");
  const clear = document.getElementById("activity-clear");
  const pageLabel = document.getElementById("activity-page-label");
  const range = document.getElementById("activity-range");
  const inlineTotal = document.getElementById("activity-total-inline");
  const pagination = document.getElementById("activity-pagination");
  const deleteForm = document.querySelector(".activity-delete-form");
  const pageInput = form?.querySelector('[name="pagina"]');
  if (!form || !list || !total || !updated || !note || !clear || !pageLabel || !range || !inlineTotal || !pagination || !deleteForm || !pageInput) return;

  let timer = null;
  let requestId = 0;
  let active = window.location.pathname === "/actividad";
  const search = form.querySelector('[name="buscar"]');
  const labels = {
    pedidos: "Pedidos", insumos: "Insumos", compras: "Compras",
    paquetes: "Paquetes", proveedores: "Proveedores", ajustes: "Ajustes",
    planificador: "Jornada laboral", finanzas: "Finanzas"
  };
  const icons = { creacion: "＋", edicion: "✎", eliminacion: "×", actualizacion: "↻" };

  function fecha(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Fecha no disponible";
    return new Intl.DateTimeFormat("es-AR", {
      dateStyle: "medium", timeStyle: "short",
      timeZone: "America/Argentina/Buenos_Aires"
    }).format(date);
  }

  function actualizarLista(items) {
    list.replaceChildren();
    if (!items.length) {
      const empty = document.createElement("div");
      empty.className = "activity-empty";
      const title = document.createElement("strong");
      title.textContent = "No hay movimientos para mostrar.";
      empty.append(title, document.createTextNode("Probá modificando los filtros o esperá nuevas operaciones."));
      list.append(empty);
      return;
    }

    const fragment = document.createDocumentFragment();
    items.forEach(item => {
      const article = document.createElement("article");
      article.className = "activity-item";
      article.dataset.action = item.action || "actualizacion";

      const icon = document.createElement("div");
      icon.className = "activity-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = icons[item.action] || "↻";

      const main = document.createElement("div");
      main.className = "activity-main";
      const summary = document.createElement("div");
      summary.className = "activity-summary";
      summary.textContent = item.summary || "Actividad registrada";

      const meta = document.createElement("div");
      meta.className = "activity-meta";
      [item.actorName || "Usuario", fecha(item.createdAt),
        item.fields && item.fields.length ? "Campos: " + item.fields.join(", ") : ""
      ].filter(Boolean).forEach(value => {
        const span = document.createElement("span");
        span.textContent = value;
        meta.append(span);
      });
      main.append(summary, meta);

      const section = document.createElement("span");
      section.className = "activity-entity";
      section.textContent = labels[item.section] || item.section || "Sistema";
      article.append(icon, main, section);
      fragment.append(article);
    });
    list.append(fragment);
  }

  async function refrescar() {
    const current = ++requestId;
    const params = new URLSearchParams(new FormData(form));

    // No incluir filtros vacíos ni valores predeterminados en la URL.
    for (const [key, value] of [...params.entries()]) {
      if (!String(value).trim()) params.delete(key);
    }
    if (params.get("limite") === "20") params.delete("limite");
    if (params.get("pagina") === "1") params.delete("pagina");

    const query = params.toString();
    try {
      const response = await fetch("/actividad/datos" + (query ? "?" + query : ""), {
        headers: { "Accept": "application/json", "X-Requested-With": "XMLHttpRequest" },
        cache: "no-store"
      });
      if (!response.ok) throw new Error("No se pudo actualizar la actividad.");
      const data = await response.json();
      if (current !== requestId || !active) return;

      const scrollActual = window.scrollY;
      actualizarLista(Array.isArray(data.actividades) ? data.actividades : []);
      window.scrollTo(0, scrollActual);
      total.textContent = (data.total || 0) + (data.total === 1 ? " registro" : " registros");
      inlineTotal.textContent = data.total || 0;
      const primero = data.total ? ((data.pagina - 1) * data.limite + 1) : 0;
      const ultimo = Math.min(data.pagina * data.limite, data.total);
      range.textContent = primero ? primero + "–" + ultimo : "0";
      pageLabel.textContent = "Página " + data.pagina + " de " + data.paginas;
      pageInput.value = data.pagina;
      pagination.querySelector('[data-activity-page="-1"]').disabled = data.pagina <= 1;
      pagination.querySelector('[data-activity-page="1"]').disabled = data.pagina >= data.paginas;
      deleteForm.querySelector('button[type="submit"]').disabled = data.total === 0;
      note.textContent = data.total ? "Los registros se muestran del más reciente al más antiguo." : "";
      updated.textContent = "Actualizado " + new Intl.DateTimeFormat("es-AR", {
        hour: "2-digit", minute: "2-digit", second: "2-digit",
        timeZone: "America/Argentina/Buenos_Aires"
      }).format(new Date());
      // La actualización automática solo puede modificar la URL mientras
      // Actividad sea la sección visible. Conservar el estado SPA existente.
      if (active && window.location.pathname === "/actividad") {
        window.history.replaceState(window.history.state, "", "/actividad" + (query ? "?" + query : ""));
      }
    } catch (error) {
      if (current === requestId) updated.textContent = "No se pudo actualizar";
      console.error("[Actividad]", error);
    }
  }

  function programar(delay = 250) {
    window.clearTimeout(timer);
    timer = window.setTimeout(refrescar, delay);
  }

  form.addEventListener("change", event => {
    if (event.target.name !== "pagina") pageInput.value = "1";
    programar(100);
  });
  if (search) search.addEventListener("input", () => {
    pageInput.value = "1";
    programar(350);
  });
  pagination.addEventListener("click", event => {
    const button = event.target.closest("[data-activity-page]");
    if (!button || button.disabled) return;
    pageInput.value = String(Math.max(1, Number(pageInput.value || 1) + Number(button.dataset.activityPage)));
    programar(0);
  });
  deleteForm.addEventListener("submit", () => {
    const params = new FormData(form);
    ["desde", "hasta", "seccion", "accion", "buscar"].forEach(name => {
      deleteForm.elements[name].value = params.get(name) || "";
    });
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    programar(0);
  });
  clear.addEventListener("click", event => {
    event.preventDefault();
    form.reset();
    programar(0);
  });

  // La navegación SPA conserva los scripts cargados. Activar/desactivar
  // este módulo según la sección visible evita que su intervalo siga
  // actualizando la URL o el contenido después de salir de Actividad.
  document.addEventListener("section:shown", event => {
    let pathname = "";
    try {
      pathname = new URL(event.detail?.url || window.location.href, window.location.origin).pathname;
    } catch (_) {}

    const shouldBeActive = pathname === "/actividad";
    if (active && !shouldBeActive) {
      active = false;
      requestId++;
      window.clearTimeout(timer);
      return;
    }

    if (!active && shouldBeActive) {
      active = true;
      programar(0);
    }
  });

  window.setInterval(() => {
    if (active && !document.hidden) refrescar();
  }, 10000);
})();