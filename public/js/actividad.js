(() => {
  "use strict";

  const form = document.getElementById("activity-filters");
  const list = document.getElementById("activity-list");
  const total = document.getElementById("activity-total");
  const updated = document.getElementById("activity-updated");
  const note = document.getElementById("activity-note");
  const clear = document.getElementById("activity-clear");
  if (!form || !list || !total || !updated || !note || !clear) return;

  let timer = null;
  let requestId = 0;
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
    const query = params.toString();
    try {
      const response = await fetch("/actividad/datos" + (query ? "?" + query : ""), {
        headers: { "Accept": "application/json", "X-Requested-With": "XMLHttpRequest" },
        cache: "no-store"
      });
      if (!response.ok) throw new Error("No se pudo actualizar la actividad.");
      const data = await response.json();
      if (current !== requestId) return;

      const scrollActual = window.scrollY;
      actualizarLista(Array.isArray(data.actividades) ? data.actividades : []);
      window.scrollTo(0, scrollActual);
      total.textContent = (data.total || 0) + (data.total === 1 ? " registro" : " registros");
      note.textContent = data.total > data.limite
        ? "Se muestran los 100 movimientos más recientes. Usá los filtros para acotar la búsqueda."
        : "";
      updated.textContent = "Actualizado " + new Intl.DateTimeFormat("es-AR", {
        hour: "2-digit", minute: "2-digit", second: "2-digit",
        timeZone: "America/Argentina/Buenos_Aires"
      }).format(new Date());
      window.history.replaceState({}, "", "/actividad" + (query ? "?" + query : ""));
    } catch (error) {
      if (current === requestId) updated.textContent = "No se pudo actualizar";
      console.error("[Actividad]", error);
    }
  }

  function programar(delay = 250) {
    window.clearTimeout(timer);
    timer = window.setTimeout(refrescar, delay);
  }

  form.addEventListener("change", () => programar(100));
  if (search) search.addEventListener("input", () => programar(350));
  form.addEventListener("submit", event => {
    event.preventDefault();
    programar(0);
  });
  clear.addEventListener("click", event => {
    event.preventDefault();
    form.reset();
    programar(0);
  });

  window.setInterval(() => {
    if (!document.hidden) refrescar();
  }, 10000);
})();