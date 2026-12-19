document.addEventListener("submit", (event) => {
  const form = event.target.closest(".delete-order-form");
  if (!form) return;

  const confirmed = window.confirm("¿Seguro que querés eliminar este pedido? Esta acción no se puede deshacer.");
  if (!confirmed) event.preventDefault();
});
