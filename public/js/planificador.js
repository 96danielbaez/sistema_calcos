document.addEventListener("DOMContentLoaded", () => {
  const mode = document.getElementById("planner-threshold-mode");
  const threshold = document.getElementById("planner-order-threshold");

  function syncThreshold() {
    if (!mode || !threshold) return;
    const manual = mode.value === "manual";
    threshold.disabled = !manual;
    threshold.closest(".field-group")?.classList.toggle("is-disabled", !manual);
  }

  mode?.addEventListener("change", syncThreshold);
  syncThreshold();

  document.querySelector("[data-confirm-purchase]")?.addEventListener("submit", (event) => {
    if (!window.confirm("¿Registrar que realizaste una compra a proveedores? El contador de pedidos volverá a empezar.")) {
      event.preventDefault();
    }
  });
});
