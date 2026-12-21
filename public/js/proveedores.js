(() => {
  const form = document.getElementById("provider-analyzer");
  if (!form) return;
  const button = document.getElementById("provider-analyze-button");
  const status = document.getElementById("provider-analyze-status");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    button.disabled = true;
    button.textContent = "Analizando...";
    status.textContent = "Leyendo el enlace de ejemplo y buscando datos estructurados...";
    status.dataset.state = "loading";
    try {
      const response = await fetch(form.action, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(new FormData(form))
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || "No se pudo analizar el proveedor.");
      status.textContent = "Proveedor registrado: " + result.proveedor.nombre +
        " · Método: " + result.proveedor.metodo +
        " · Producto detectado: " + result.producto.nombre +
        " · Precio: " + new Intl.NumberFormat("es-AR", { style: "currency", currency: result.producto.moneda || "ARS", maximumFractionDigits: 2 }).format(result.producto.precio) +
        ". Actualizando la lista...";
      status.dataset.state = "success";
      window.location.reload();
    } catch (error) {
      status.textContent = error.message || "No se pudo analizar el proveedor.";
      status.dataset.state = "error";
    } finally {
      button.disabled = false;
      button.textContent = "Analizar y registrar";
    }
  });
})();