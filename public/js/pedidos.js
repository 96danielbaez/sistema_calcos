document.addEventListener("submit", (event) => {
  const form = event.target.closest("[data-confirm-purchase]");
  if (!form) return;
  if (!window.confirm("¿Registrar que realizaste una compra a proveedores? El contador de pedidos volverá a empezar.")) {
    event.preventDefault();
  }
});

// Alta, edición y prioridad se guardan por AJAX: la página y el scroll no se recargan.
document.addEventListener("submit", async (event) => {
  const form = event.target.closest("#new-order-quick-form, #edit-order-quick-form, .orders-table-priority-form");
  if (!form) return;
  event.preventDefault();
  if (form.dataset.ajaxSubmitting === "true") return;
  form.dataset.ajaxSubmitting = "true";

  const submitButton = event.submitter || form.querySelector('button[type="submit"]');
  const originalText = submitButton?.textContent;
  if (submitButton) submitButton.disabled = true;

  try {
    const response = await fetch(form.action || window.location.href, {
      method: "POST",
      body: new FormData(form),
      credentials: "same-origin",
      headers: { "X-Requested-With": "XMLHttpRequest" }
    });
    const html = await response.text();
    const parsed = new DOMParser().parseFromString(html, "text/html");
    const newBody = parsed.querySelector("#orders-table-body");
    const currentBody = document.querySelector("#orders-table-body");

    if (!response.ok || !newBody || !currentBody) {
      const visibleError = parsed.querySelector(".form-error, .alert, .error-message, [role='alert']")?.textContent?.trim();
      const plainResponse = (parsed.body?.innerText || html.replace(/<[^>]*>/g, " ").replace(/\\s+/g, " ")).trim();
      const redirectedToLogin = /\\/(login|ingresar)(?:[?#]|$)/i.test(response.url || "");
      const message = visibleError
        || (redirectedToLogin ? "La sesión expiró. Iniciá sesión nuevamente." : "")
        || (plainResponse && plainResponse.length < 240 ? plainResponse : "")
        || `El servidor respondió con un error (HTTP ${response.status}). Revisá los datos e intentá nuevamente.`;
      window.showToast?.(message, "error");
      return;
    }

    currentBody.replaceChildren(...Array.from(newBody.children));
    document.dispatchEvent(new CustomEvent("orders:list-updated"));
    const toastMessage = parsed.querySelector("[data-toast-initial] .toast-message")?.textContent?.trim();
    const toastType = parsed.querySelector("[data-toast-initial]")?.classList.contains("toast-error") ? "error" : "success";
    if (toastMessage) window.showToast?.(toastMessage, toastType);

    if (form.matches("#new-order-quick-form, #edit-order-quick-form")) {
      window.dispatchEvent(new CustomEvent("orders:updated", { detail: { form } }));
    }
  } catch (error) {
    window.showToast?.("No se pudo conectar con el servidor. Los cambios no se confirmaron.", "error");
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
      const save = form.querySelector("[data-edit-save]");
      if (save) { save.disabled = false; save.textContent = "Guardar cambios"; }
      delete form.dataset.submitting;
    }
  }
}, false);
