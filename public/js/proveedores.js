(() => {
  const form = document.getElementById("provider-analyzer");
  if (!form) return;
  const button = document.getElementById("provider-analyze-button");
  const status = document.getElementById("provider-analyze-status");
  const modal = document.getElementById("provider-preview-modal");
  const confirmButton = document.getElementById("provider-confirm-button");
  let analysisReady = false;
  let previousFocus = null;

  const closeModal = () => {
    modal.hidden = true;
    document.body.classList.remove("provider-preview-open");
    if (previousFocus) previousFocus.focus();
  };
  modal.querySelectorAll("[data-provider-preview-close]").forEach((element) => {
    element.addEventListener("click", closeModal);
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    button.disabled = true;
    button.textContent = "Analizando...";
    status.textContent = "Leyendo el enlace y buscando datos del producto...";
    status.dataset.state = "loading";
    try {
      const response = await fetch(form.action, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(new FormData(form))
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || "No se pudo analizar el enlace.");
      document.getElementById("preview-provider-name").textContent = result.proveedor.nombre;
      document.getElementById("preview-domain").textContent = result.proveedor.dominio;
      document.getElementById("preview-product-name").textContent = result.producto.nombre;
      document.getElementById("preview-price").textContent = new Intl.NumberFormat("es-AR", {
        style: "currency", currency: result.producto.moneda || "ARS", maximumFractionDigits: 2
      }).format(result.producto.precio);
      document.getElementById("preview-method").textContent = result.proveedor.metodo;
      const sampleLink = document.getElementById("preview-url");
      sampleLink.textContent = result.producto.url;
      sampleLink.href = result.producto.url;
      analysisReady = true;
      previousFocus = document.activeElement;
      modal.hidden = false;
      document.body.classList.add("provider-preview-open");
      confirmButton.focus();
      status.textContent = "Análisis completado. Revisá los datos en la ventana de confirmación.";
      status.dataset.state = "success";
    } catch (error) {
      status.textContent = error.message || "No se pudo analizar el enlace.";
      status.dataset.state = "error";
    } finally {
      button.disabled = false;
      button.textContent = "Analizar enlace";
    }
  });

  confirmButton.addEventListener("click", async () => {
    if (!analysisReady) return;
    confirmButton.disabled = true;
    confirmButton.textContent = "Guardando...";
    try {
      const csrf = form.querySelector('[name="_csrf"]')?.value || "";
      const response = await fetch("/proveedores/confirmar", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ _csrf: csrf })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || "No se pudo registrar el proveedor.");
      analysisReady = false;
      closeModal();
      status.textContent = "Proveedor agregado correctamente. Actualizando la lista...";
      status.dataset.state = "success";
      window.location.reload();
    } catch (error) {
      document.getElementById("provider-preview-note").textContent = error.message || "No se pudo registrar el proveedor.";
      document.getElementById("provider-preview-note").dataset.state = "error";
    } finally {
      confirmButton.disabled = false;
      confirmButton.textContent = "Confirmar y agregar proveedor";
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !modal.hidden) closeModal();
  });
})();