document.addEventListener("DOMContentLoaded", () => {
  let busy = false;
  const csrf = document.querySelector('input[name="_csrf"]')?.value || "";

  function refreshPageParts(html) {
    const parsed = new DOMParser().parseFromString(html, "text/html");
    const currentList = document.getElementById("orders-list");
    const nextList = parsed.getElementById("orders-list");
    if (currentList && nextList) {
      currentList.replaceWith(nextList);
    } else if (currentList && !nextList) {
      // Al eliminar el último pedido, mostrar el mismo estado vacío del
      // render inicial del servidor en lugar de dejar el panel sin contenido.
      const emptyState = parsed.querySelector(".orders-panel .empty-state");
      if (emptyState) currentList.replaceWith(emptyState.cloneNode(true));
      else currentList.remove();
      document.getElementById("empty-filter-state")?.remove();
      document.getElementById("orders-pagination")?.remove();
      const resultCount = document.getElementById("orders-result-count");
      if (resultCount) resultCount.textContent = "0 resultados";
      const visibleCount = document.getElementById("visible-count");
      if (visibleCount) visibleCount.textContent = "0";
    } else if (!currentList && nextList) {
      const panel = document.querySelector(".orders-panel");
      const nextPanel = parsed.querySelector(".orders-panel");
      if (panel && nextPanel) panel.replaceWith(nextPanel);
    }

    // Sincronizar los contadores de estado sin reemplazar los botones:
    // así se conserva el filtro activo y sus listeners.
    const currentFilters = document.querySelector(".order-filters");
    const nextFilters = parsed.querySelector(".order-filters");
    if (currentFilters && nextFilters) {
      currentFilters.querySelectorAll(".order-filter[data-filter]").forEach(button => {
        const nextButton = nextFilters.querySelector(`.order-filter[data-filter="${CSS.escape(button.dataset.filter)}"]`);
        const currentValue = button.querySelector("span");
        const nextValue = nextButton?.querySelector("span");
        if (currentValue && nextValue) currentValue.textContent = nextValue.textContent;
        else if (currentValue && !nextValue) currentValue.remove();
        else if (!currentValue && nextValue) button.appendChild(nextValue.cloneNode(true));
      });
    }

    const currentStats = document.querySelector(".orders-finance-stats");
    const nextStats = parsed.querySelector(".orders-finance-stats");
    if (currentStats && nextStats) currentStats.replaceWith(nextStats);
    const currentConfig = document.getElementById("calendar-config");
    const nextConfig = parsed.getElementById("calendar-config");
    if (currentConfig && nextConfig) currentConfig.textContent = nextConfig.textContent;
    document.dispatchEvent(new CustomEvent("orders:refreshed"));
  }

  async function send(form) {
    if (busy || form.dataset.ajaxBusy === "true") return;
    busy = true;
    form.dataset.ajaxBusy = "true";
    const buttons = [...form.querySelectorAll('button[type="submit"]')];
    const isNewOrderForm = form.matches("#new-order-quick-form");
    let requestSucceeded = false;
    buttons.forEach(button => { button.disabled = true; });
    try {
      const response = await fetch(form.action || location.href, {
        method: (form.method || "POST").toUpperCase(),
        body: new URLSearchParams(new FormData(form)),
        credentials: "same-origin",
        headers: { "X-Requested-With": "XMLHttpRequest", "Accept": "text/html", "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8", "X-CSRF-Token": form.querySelector('input[name="_csrf"]')?.value || csrf }
      });
      if (!response.ok) {
        const body = await response.text();
        const message = body.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
        throw new Error(message || "No se pudo completar la operación.");
      }
      const html = await response.text();
      requestSucceeded = true;
      const created = isNewOrderForm;
      // Cerrar el modal antes de refrescar el listado: así un error de algún
      // listener de actualización no deja el formulario abierto en "Guardando".
      if (created) {
        document.getElementById("new-order-modal")?.setAttribute("hidden", "");
      } else {
        document.getElementById("edit-order-modal")?.setAttribute("hidden", "");
      }
      document.body.classList.remove("new-order-modal-open");
      refreshPageParts(html);
      const deleted = form.matches(".order-delete-form");
      const priority = form.matches(".order-priority-toggle-form");
      if (created) form.reset();
      window.showToast?.(created ? "Pedido creado correctamente." : deleted ? "Pedido eliminado." : priority ? "Prioridad actualizada." : "Pedido guardado correctamente.", "success");
    } catch (error) {
      // Nunca reenviar el POST de prioridad/eliminación de forma nativa:
      // podría duplicar la operación y recargar la página. Si la respuesta
      // del POST se perdió, sincronizamos el listado con un GET seguro.
      if (error instanceof TypeError) {
        try {
          const syncResponse = await fetch("/pedidos", {
            method: "GET",
            credentials: "same-origin",
            headers: { "X-Requested-With": "XMLHttpRequest", "Accept": "text/html" },
            cache: "no-store"
          });
          if (!syncResponse.ok) throw new Error("No se pudo sincronizar el listado.");
          const syncedHtml = await syncResponse.text();
          const created = isNewOrderForm;
          // El POST pudo haberse completado aunque el navegador no recibiera
          // su respuesta. El GET confirma que el listado ya está actualizado;
          // cerrar el formulario evita dejar al usuario frente a un reenvío.
          if (created) {
            requestSucceeded = true;
            const modal = document.getElementById("new-order-modal");
            if (modal) modal.hidden = true;
            form.reset();
          } else {
            requestSucceeded = true;
            const modal = document.getElementById("edit-order-modal");
            if (modal) modal.hidden = true;
          }
          document.body.classList.remove("new-order-modal-open");

          // Si el POST se completó pero el navegador perdió su respuesta,
          // el GET de sincronización puede ejecutarse antes de que MongoDB
          // termine de reflejar el nuevo pedido. Hacemos una recarga
          // automática breve para mostrar el listado definitivo.
          if (created) {
            window.showToast?.("Pedido creado correctamente. Actualizando listado…", "success");
            window.setTimeout(() => window.location.reload(), 500);
            return;
          }

          refreshPageParts(syncedHtml);
          const deleted = form.matches(".order-delete-form");
          const priority = form.matches(".order-priority-toggle-form");
          window.showToast?.(deleted ? "Pedido eliminado." : priority ? "Prioridad actualizada." : "Cambios sincronizados.", "success");
          return;
        } catch (syncError) {
          window.showToast?.("No se pudo actualizar el listado. Revisá tu conexión e intentá actualizarlo.", "error");
          return;
        }
      }
      window.showToast?.(error.message || "Ocurrió un error.", "error");
    } finally {
      buttons.forEach(button => { button.disabled = false; });
      if (isNewOrderForm) {
        // Cierre definitivo tras confirmar el POST, incluso si falla el refresco del listado.
        if (requestSucceeded) {
          const modal = document.getElementById("new-order-modal");
          if (modal) modal.hidden = true;
          document.body.classList.remove("new-order-modal-open");
        }
        const saveButton = form.querySelector("#new-order-submit");
        if (saveButton) saveButton.textContent = "Guardar pedido";
      }
      form.dataset.ajaxBusy = "false";
      busy = false;
    }
  }

  // La prioridad se procesa desde el clic del botón para que ningún listener
  // de la tarjeta o del formulario interfiera con la acción.
  document.addEventListener("click", event => {
    const button = event.target.closest(".order-priority-toggle");
    if (!button) return;
    const form = button.form;
    if (!form) return;
    event.preventDefault();
    event.stopPropagation();
    send(form);
  }, true);

  document.addEventListener("submit", event => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (!form.matches("#new-order-quick-form, #edit-order-quick-form, .order-priority-toggle-form, .order-delete-form")) return;
    event.preventDefault();
    if (form.matches(".order-delete-form")) return;
    send(form);
  });

  document.addEventListener("delete-confirmed", event => {
    const form = event.detail?.form;
    if (form instanceof HTMLFormElement && form.matches(".order-delete-form")) send(form);
  });
});
