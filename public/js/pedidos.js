if (window.__pedidosAjaxHandlersInitialized) {
  // Este archivo puede ser solicitado desde Calculadora y desde Pedidos.
} else {
  window.__pedidosAjaxHandlersInitialized = true;
document.addEventListener("submit", (event) => {
  const form = event.target.closest("[data-confirm-purchase]");
  if (!form) return;
  if (!window.confirm("¿Registrar que realizaste una compra a proveedores? El contador de pedidos volverá a empezar.")) {
    event.preventDefault();
  }
});

async function actualizarModuloPedidos(form) {
  if (!form || form.dataset.ajaxSubmitting === "true") return;
  form.dataset.ajaxSubmitting = "true";
  const submitButton = form.querySelector('button[type="submit"]:not([form])');
  const originalText = submitButton?.textContent;
  if (submitButton) submitButton.disabled = true;

  try {
    // El servidor procesa application/x-www-form-urlencoded; FormData enviaba
    // multipart/form-data y el middleware CSRF no podía leer req.body._csrf.
    const payload = new URLSearchParams();
    for (const [key, value] of new FormData(form).entries()) {
      if (typeof value === "string") payload.append(key, value);
    }
    const response = await fetch(form.action || window.location.href, {
      method: "POST",
      body: payload,
      credentials: "same-origin",
      headers: {
        "X-Requested-With": "XMLHttpRequest",
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"
      }
    });
    const html = await response.text();
    const parsed = new DOMParser().parseFromString(html, "text/html");
    const currentBody = document.querySelector("#orders-table-body");
    const newBody = parsed.querySelector("#orders-table-body");

    const isNewOrderForm = form.matches("#new-order-quick-form");
    if (!response.ok || !newBody || (!currentBody && !isNewOrderForm)) {
      const detail = parsed.querySelector(".form-error, .alert, .error-message, [role='alert']")?.textContent?.trim();
      const text = (parsed.body?.innerText || "").trim();
      const message = detail || (text.length > 0 && text.length < 240 ? text : "No se pudieron guardar los cambios. Revisá los datos e intentá nuevamente.");
      window.showToast?.(message, "error");
      return;
    }

    // En Pedidos actualiza las filas; desde Calculadora confirma el guardado
    // sin navegar ni reemplazar contenido de la pantalla actual.
    if (currentBody) {
      currentBody.replaceChildren(...Array.from(newBody.children));
      document.dispatchEvent(new CustomEvent("orders:list-updated"));
    }

    const toast = parsed.querySelector("[data-toast-initial]");
    const toastMessage = toast?.querySelector(".toast-message")?.textContent?.trim();
    if (toastMessage) {
      const type = toast.classList.contains("toast-error") ? "error" : toast.classList.contains("toast-info") ? "info" : "success";
      window.showToast?.(toastMessage, type);
    }

    if (form.matches("#new-order-quick-form, #edit-order-quick-form")) {
      // Notificar primero para que el módulo del modal pueda limpiar y resetear
      // su estado; el cierre directo actúa como respaldo si ese listener no está.
      window.dispatchEvent(new CustomEvent("orders:updated", { detail: { form } }));
      const modalId = form.id === "new-order-quick-form" ? "new-order-modal" : "edit-order-modal";
      const modal = document.getElementById(modalId);
      if (modal) modal.hidden = true;
      document.body.classList.remove("new-order-modal-open");
      if (form.id === "new-order-quick-form") form.reset();
    }
    if (form.matches(".orders-table-delete-form, #edit-order-delete-form")) {
      window.showToast?.("Pedido eliminado correctamente.", "success");
      if (form.id === "edit-order-delete-form") {
        window.dispatchEvent(new CustomEvent("orders:deleted"));
      }
    }
  } catch (error) {
    // El POST puede haberse procesado aunque la respuesta se haya interrumpido.
    // Recuperar el listado evita dejar la interfaz desactualizada y evita
    // reenviar el formulario (lo que podría duplicar un pedido nuevo).
    try {
      const recoveryUrl = form.matches("#new-order-quick-form")
        ? "/pedidos"
        : window.location.pathname + window.location.search;
      const recovery = await fetch(recoveryUrl, {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "X-Requested-With": "XMLHttpRequest", "Cache-Control": "no-cache" }
      });
      if (!recovery.ok) throw new Error("No se pudo recuperar el listado");
      const recoveryHtml = await recovery.text();
      const recoveryDocument = new DOMParser().parseFromString(recoveryHtml, "text/html");
      const currentBody = document.querySelector("#orders-table-body");
      const recoveredBody = recoveryDocument.querySelector("#orders-table-body");
      if (!recoveredBody || (!currentBody && !form.matches("#new-order-quick-form"))) {
        throw new Error("La respuesta no contiene el listado de pedidos");
      }

      if (currentBody) {
        currentBody.replaceChildren(...Array.from(recoveredBody.children));
        document.dispatchEvent(new CustomEvent("orders:list-updated"));
      }

      // Si el servidor alcanzó a guardar el pedido pero se perdió la respuesta,
      // la recuperación del listado también debe completar el cierre del modal.
      if (form.matches("#new-order-quick-form, #edit-order-quick-form")) {
        window.dispatchEvent(new CustomEvent("orders:updated", { detail: { form } }));
        const modalId = form.id === "new-order-quick-form" ? "new-order-modal" : "edit-order-modal";
        const modal = document.getElementById(modalId);
        if (modal) modal.hidden = true;
        document.body.classList.remove("new-order-modal-open");
        if (form.id === "new-order-quick-form") form.reset();
      }

      window.showToast?.("Listado actualizado. Verificá que el cambio se haya aplicado.", "info");
    } catch (recoveryError) {
      window.showToast?.("No se pudo actualizar el listado. Comprobá tu conexión y volvé a intentar.", "error");
    }
  } finally {
    delete form.dataset.ajaxSubmitting;
    if (submitButton?.isConnected) {
      submitButton.disabled = false;
      if (originalText !== undefined) submitButton.textContent = originalText;
    }
    if (form.matches("#new-order-quick-form")) {
      const save = form.querySelector("#new-order-submit");
      if (save) { save.disabled = false; save.textContent = "Guardar pedido"; }
      delete form.dataset.nativeSubmitting;
    }
    if (form.matches("#edit-order-quick-form")) {
      const save = form.querySelector("[data-edit-save], button[type='submit']:not(.delete-order-button)");
      if (save) { save.disabled = false; save.textContent = "Guardar cambios"; }
      delete form.dataset.submitting;
    }
    if (form.hasAttribute("data-ajax-delete")) delete form.dataset.confirmed;
  }
}

document.addEventListener("submit", (event) => {
  const form = event.target.closest("#new-order-quick-form, #edit-order-quick-form, .orders-table-priority-form");
  if (!form) return;
  event.preventDefault();
  actualizarModuloPedidos(form);
});

document.addEventListener("delete-confirmed", (event) => {
  const form = event.detail?.form;
  if (!form?.matches(".orders-table-delete-form, #edit-order-delete-form")) return;
  actualizarModuloPedidos(form);
});

}
