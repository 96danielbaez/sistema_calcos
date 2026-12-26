document.addEventListener("submit", (event) => {
  const form = event.target.closest("[data-confirm-purchase]");
  if (!form) return;
  if (!window.confirm("¿Registrar que realizaste una compra a proveedores? El contador de pedidos volverá a empezar.")) {
    event.preventDefault();
  }
});

/*
 * Conserva la posición de la página cuando las acciones de pedidos terminan
 * en una redirección del servidor (alta, edición o cambio de prioridad).
 */
const ORDER_SCROLL_KEY = "pedidos:scroll-after-submit";
document.addEventListener("submit", (event) => {
  const form = event.target.closest("#new-order-quick-form, #edit-order-quick-form, .orders-table-priority-form");
  if (!form) return;
  try {
    sessionStorage.setItem(ORDER_SCROLL_KEY, JSON.stringify({
      x: window.scrollX,
      y: window.scrollY
    }));
  } catch {}
}, true);

window.addEventListener("pageshow", () => {
  let saved;
  try {
    saved = sessionStorage.getItem(ORDER_SCROLL_KEY);
    if (!saved) return;
    sessionStorage.removeItem(ORDER_SCROLL_KEY);
  } catch {
    return;
  }
  try {
    const position = JSON.parse(saved);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      window.scrollTo({ left: Number(position.x) || 0, top: Number(position.y) || 0, behavior: "instant" });
    }));
  } catch {}
});
