document.addEventListener("submit", (event) => {
  const form = event.target.closest("[data-confirm-purchase]");
  if (!form) return;
  if (!window.confirm("¿Registrar que realizaste una compra a proveedores? El contador de pedidos volverá a empezar.")) {
    event.preventDefault();
  }
});
