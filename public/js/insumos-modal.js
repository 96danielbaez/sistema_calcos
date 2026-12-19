(() => {
  const modal = document.getElementById("insumo-modal");
  if (!modal) return;
  const openButtons = [document.getElementById("open-insumo-modal"), document.getElementById("open-insumo-modal-empty")].filter(Boolean);
  const closeButtons = modal.querySelectorAll("[data-close-insumo-modal]");
  const firstField = modal.querySelector('input[name="urlProveedor"]');
  let previousFocus = null;
  function openModal() {
    previousFocus = document.activeElement;
    modal.hidden = false;
    document.body.classList.add("insumo-modal-open");
    window.requestAnimationFrame(() => firstField?.focus());
  }
  function closeModal() {
    modal.hidden = true;
    document.body.classList.remove("insumo-modal-open");
    previousFocus?.focus();
  }
  openButtons.forEach(button => button.addEventListener("click", openModal));
  closeButtons.forEach(button => button.addEventListener("click", closeModal));
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !modal.hidden) closeModal();
  });
  if (!modal.hidden) {
    document.body.classList.add("insumo-modal-open");
    window.requestAnimationFrame(() => firstField?.focus());
  }
})();
