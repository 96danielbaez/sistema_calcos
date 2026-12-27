(() => {
  "use strict";

  const money = value => new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 2
  }).format(value);

  function getSection(element) {
    return element && element.closest(".purchase-provider");
  }

  function refresh(section) {
    if (!section) return;

    const rows = Array.from(section.querySelectorAll("tr[data-purchase-row]"));
    const boxes = rows.map(row => row.querySelector('input[name="materialesSeleccionados"]')).filter(Boolean);
    const selected = boxes.filter(box => box.checked);
    const shippingOutput = section.querySelector("[data-selected-total]");
    const shipping = Number(shippingOutput?.getAttribute("data-shipping") || 0);

    const materialsTotal = selected.reduce((total, box) => {
      const row = box.closest("tr");
      const subtotal = Number(row?.getAttribute("data-subtotal") || 0);
      return total + (Number.isFinite(subtotal) ? subtotal : 0);
    }, 0);

    if (shippingOutput) shippingOutput.textContent = money(materialsTotal + shipping);

    const count = section.querySelector("[data-selected-count]");
    if (count) count.textContent = selected.length + " de " + boxes.length + " insumos seleccionados";

    const master = section.querySelector("[data-select-all-purchase]");
    if (master) {
      master.checked = boxes.length > 0 && selected.length === boxes.length;
      master.indeterminate = selected.length > 0 && selected.length < boxes.length;
    }
  }

  document.addEventListener("click", async event => {
    const button = event.target.closest("[data-reload-purchases]");
    if (!button || button.disabled) return;

    const originalText = button.innerHTML;
    button.disabled = true;
    button.innerHTML = '<span aria-hidden="true">↻</span> Recalculando...';
    try {
      const response = await fetch(button.dataset.url || "/compras/recargar", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
          "Accept": "application/json",
          "X-Requested-With": "XMLHttpRequest"
        },
        body: new URLSearchParams({ _csrf: button.dataset.csrf || "" })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message || "No se pudo recalcular el abastecimiento.");

      const pageResponse = await fetch("/compras", {
        credentials: "same-origin",
        headers: { "X-Requested-With": "XMLHttpRequest" }
      });
      if (!pageResponse.ok) throw new Error("El abastecimiento se recalculó, pero no se pudo actualizar la vista.");
      const html = await pageResponse.text();
      const parsed = new DOMParser().parseFromString(html, "text/html");
      const currentContent = document.querySelector(".app-content");
      const updatedContent = parsed.querySelector(".app-content");
      if (!currentContent || !updatedContent) throw new Error("No se pudo actualizar la vista de compras.");

      currentContent.innerHTML = updatedContent.innerHTML;
      document.querySelectorAll(".purchase-provider").forEach(refresh);
      document.dispatchEvent(new CustomEvent("orders:list-updated", {
        detail: { source: "purchase-reloaded", count: result.pedidosPendientes || 0 }
      }));
      window.showToast?.(result.message || "Abastecimiento actualizado.", "success");
    } catch (error) {
      window.showToast?.(error.message || "No se pudo recargar el abastecimiento.", "error");
      button.innerHTML = originalText;
      button.disabled = false;
    }
  });

  // Delegación global: también funciona si la tabla o sus filas se vuelven a renderizar.
  document.addEventListener("change", event => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;

    if (target.matches('input[name="materialesSeleccionados"]')) {
      refresh(getSection(target));
      return;
    }

    if (target.matches("[data-select-all-purchase]")) {
      const section = getSection(target);
      if (!section) return;
      section.querySelectorAll('tr[data-purchase-row] input[name="materialesSeleccionados"]').forEach(box => {
        box.checked = target.checked;
      });
      refresh(section);
    }
  }, true);

  document.querySelectorAll(".purchase-provider").forEach(refresh);

  let ticketTrigger = null;
  document.addEventListener("click", event => {
    const openButton = event.target.closest("[data-open-ticket]");
    if (openButton) {
      const template = document.getElementById(openButton.dataset.openTicket);
      const modal = document.querySelector("[data-purchase-ticket-modal]");
      const content = modal?.querySelector("[data-purchase-ticket-content]");
      if (!template || !modal || !content) return;
      ticketTrigger = openButton;
      content.replaceChildren(template.content.cloneNode(true));
      modal.hidden = false;
      document.body.classList.add("purchase-ticket-open");
      modal.querySelector("[data-close-ticket]")?.focus();
      return;
    }

    if (event.target.closest("[data-close-ticket]")) {
      const modal = document.querySelector("[data-purchase-ticket-modal]");
      if (!modal || modal.hidden) return;
      modal.hidden = true;
      document.body.classList.remove("purchase-ticket-open");
      const content = modal.querySelector("[data-purchase-ticket-content]");
      content?.replaceChildren();
      if (ticketTrigger?.isConnected) ticketTrigger.focus();
      ticketTrigger = null;
    }
  });

  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    const modal = document.querySelector("[data-purchase-ticket-modal]");
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove("purchase-ticket-open");
    modal.querySelector("[data-purchase-ticket-content]")?.replaceChildren();
    if (ticketTrigger?.isConnected) ticketTrigger.focus();
    ticketTrigger = null;
  });

  document.addEventListener("change", event => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (target.matches("[data-select-all-history]")) {
      document.querySelectorAll('input[name="registrosSeleccionados"]').forEach(box => {
        box.checked = target.checked;
      });
      return;
    }
    if (target.matches('input[name="registrosSeleccionados"]')) {
      const boxes = Array.from(document.querySelectorAll('input[name="registrosSeleccionados"]'));
      const master = document.querySelector("[data-select-all-history]");
      const selected = boxes.filter(box => box.checked).length;
      if (master) {
        master.checked = boxes.length > 0 && selected === boxes.length;
        master.indeterminate = selected > 0 && selected < boxes.length;
      }
    }
  }, true);

  document.addEventListener("change", async event => {
    const checkbox = event.target;
    if (!(checkbox instanceof HTMLInputElement) || !checkbox.matches("[data-received-toggle]")) return;
    const control = checkbox.closest(".purchase-received-control");
    const label = control?.querySelector("span");
    const date = checkbox.closest(".purchase-history-item")?.querySelector("[data-received-date]");
    const previous = !checkbox.checked;
    checkbox.disabled = true;
    try {
      const response = await fetch(checkbox.dataset.url, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8", "Accept": "application/json", "X-Requested-With": "XMLHttpRequest" },
        body: new URLSearchParams({ _csrf: checkbox.dataset.csrf || "", recibido: checkbox.checked ? "true" : "false" })
      });
      const responseText = await response.text();
      let result;
      try { result = JSON.parse(responseText); }
      catch { throw new Error(responseText.trim() || "El servidor devolvió una respuesta inesperada."); }
      if (!response.ok || !result.ok) throw new Error(result.message || "No se pudo actualizar la recepción.");
      // Evitar que un modal de ticket deje el scroll bloqueado tras confirmar la recepción.
      document.body.classList.remove("purchase-ticket-open");
      const ticketModal = document.querySelector("[data-purchase-ticket-modal]");
      if (ticketModal) ticketModal.hidden = true;
      control?.classList.toggle("is-received", result.recibido);
      if (label) label.textContent = result.recibido ? "Recibido" : "Marcar como recibido";
      if (date) date.textContent = result.recibido ? "Llegó: " + result.fecha : "Pendiente de recepción";
      if (result.pedidosActualizados > 0) {
        document.dispatchEvent(new CustomEvent("orders:list-updated", {
          detail: { source: "purchase-received", count: result.pedidosActualizados }
        }));
      }
      window.showToast?.(result.message, "success");
    } catch (error) {
      checkbox.checked = previous;
      window.showToast?.(error.message || "No se pudo actualizar la recepción.", "error");
    } finally {
      checkbox.disabled = false;
    }
  });

  // El modal visual global confirma primero y luego emite este evento.
  // La petición AJAX sólo se ejecuta después de aceptar en ese modal.
  document.addEventListener("delete-confirmed", async event => {
    const form = event.detail?.form;
    if (!(form instanceof HTMLFormElement) || form.action.indexOf("/compras/eliminar-registros") === -1) return;

    // Evita dos peticiones si el evento se procesa más de una vez.
    if (form.dataset.deleting === "true") return;

    if (!form.querySelector('input[name="registrosSeleccionados"]:checked')) {
      window.showToast?.("Seleccioná al menos un registro para eliminar.", "warning");
      return;
    }

    form.dataset.deleting = "true";
    const button = form.querySelector('button[type="submit"]');
    const originalText = button?.textContent || "Eliminar seleccionados";
    if (button) {
      button.disabled = true;
      button.textContent = "Eliminando...";
    }

    try {
      const response = await fetch(form.action, {
        method: "POST",
        credentials: "same-origin",
        body: new URLSearchParams(new FormData(form)),
        headers: { "Accept": "application/json", "X-Requested-With": "XMLHttpRequest" }
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message || "No se pudieron eliminar los registros.");

      const pageResponse = await fetch("/compras", {
        credentials: "same-origin",
        headers: { "X-Requested-With": "XMLHttpRequest" }
      });
      if (!pageResponse.ok) throw new Error("Los registros se eliminaron, pero no se pudo actualizar la vista.");
      const html = await pageResponse.text();
      const parsed = new DOMParser().parseFromString(html, "text/html");
      const currentContent = document.querySelector(".app-content");
      const updatedContent = parsed.querySelector(".app-content");
      if (!currentContent || !updatedContent) throw new Error("Los registros se eliminaron, pero no se pudo actualizar la vista.");

      currentContent.innerHTML = updatedContent.innerHTML;
      document.querySelectorAll(".purchase-provider").forEach(refresh);
      document.dispatchEvent(new CustomEvent("orders:list-updated", {
        detail: { source: "purchase-deleted", count: result.pedidosRevertidos || 0 }
      }));
      window.showToast?.(result.message || "Registros eliminados.", "success");
    } catch (error) {
      window.showToast?.(error.message || "No se pudieron eliminar los registros.", "error");
    } finally {
      delete form.dataset.deleting;
      if (button && button.isConnected) {
        button.disabled = false;
        button.textContent = originalText;
      }
    }
  });


  document.addEventListener("submit", async event => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !form.matches(".purchase-shipping-form")) return;

    event.preventDefault();
    const section = getSection(form);
    const button = form.querySelector('button[type="submit"]');
    const input = form.querySelector('[name="costoEnvio"]');
    const amount = Number(input?.value);

    if (!Number.isFinite(amount) || amount < 0) {
      window.showToast?.("Ingresá un costo de envío válido.", "error");
      return;
    }

    const originalText = button?.textContent || "Guardar envío";
    if (button) {
      button.disabled = true;
      button.textContent = "Guardando...";
    }

    try {
      const response = await fetch(form.action, {
        method: "POST",
        credentials: "same-origin",
        body: new URLSearchParams(new FormData(form)),
        headers: {
          "Accept": "application/json",
          "X-Requested-With": "XMLHttpRequest"
        }
      });

      const type = response.headers.get("content-type") || "";
      if (!type.includes("application/json")) {
        throw new Error("El servidor no confirmó el guardado. Actualizá la página e intentá nuevamente.");
      }

      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message || "No se pudo guardar el costo de envío.");

      const output = section?.querySelector("[data-selected-total]");
      if (output) output.setAttribute("data-shipping", String(result.costo));
      refresh(section);
      window.showToast?.(result.message || "Costo de envío guardado.", "success");
    } catch (error) {
      window.showToast?.(error.message || "No se pudo guardar el costo de envío.", "error");
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = originalText;
      }
    }
  }, true);

  document.addEventListener("submit", async event => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !form.matches('form[id^="purchase-form-"]')) return;

    // Los checkboxes están fuera del formulario y se asocian mediante el atributo HTML form.
    const seleccionados = Array.from(document.querySelectorAll('input[name="materialesSeleccionados"]:checked'))
      .some(input => input.form === form);
    if (!seleccionados) {
      event.preventDefault();
      window.showToast?.("Seleccioná al menos un insumo para registrar la compra.", "warning");
      return;
    }

    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    const originalText = button?.textContent || "Registrar seleccionados";
    if (button) {
      button.disabled = true;
      button.textContent = "Registrando...";
    }

    try {
      const response = await fetch(form.action, {
        method: "POST",
        credentials: "same-origin",
        body: new URLSearchParams(new FormData(form)),
        headers: { "Accept": "application/json", "X-Requested-With": "XMLHttpRequest" }
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message || "No se pudo registrar la compra.");

      const pageResponse = await fetch("/compras", {
        credentials: "same-origin",
        headers: { "X-Requested-With": "XMLHttpRequest" }
      });
      if (!pageResponse.ok) throw new Error("La compra se registró, pero no se pudo actualizar el abastecimiento.");
      const html = await pageResponse.text();
      const parsed = new DOMParser().parseFromString(html, "text/html");
      const currentContent = document.querySelector(".app-content");
      const updatedContent = parsed.querySelector(".app-content");
      if (!currentContent || !updatedContent) throw new Error("La compra se registró, pero no se pudo actualizar la vista.");

      currentContent.innerHTML = updatedContent.innerHTML;
      document.querySelectorAll(".purchase-provider").forEach(refresh);
      window.showToast?.(result.message || "Compra registrada.", "success");
    } catch (error) {
      window.showToast?.(error.message || "No se pudo registrar la compra.", "error");
    } finally {
      if (button && button.isConnected) {
        button.disabled = false;
        button.textContent = originalText;
      }
    }
  }, true);
  // Navegación semanal sin recargar toda la página.
  async function cargarSemana(url) {
    const calendarioActual = document.querySelector(".purchase-week");
    if (!calendarioActual) return;
    calendarioActual.setAttribute("aria-busy", "true");
    try {
      const response = await fetch(url, {
        credentials: "same-origin",
        headers: { "X-Requested-With": "XMLHttpRequest" }
      });
      if (!response.ok) throw new Error("No se pudo cargar la semana.");
      const html = await response.text();
      const parsed = new DOMParser().parseFromString(html, "text/html");
      const nuevoCalendario = parsed.querySelector(".purchase-week");
      if (!nuevoCalendario) throw new Error("No se encontró el calendario actualizado.");
      calendarioActual.replaceWith(nuevoCalendario);
    } catch (error) {
      calendarioActual.removeAttribute("aria-busy");
      console.error("No se pudo actualizar el calendario semanal:", error);
    }
  }

  document.addEventListener("click", event => {
    const link = event.target.closest(".purchase-week-nav a");
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    cargarSemana(link.href);
  });

})();
