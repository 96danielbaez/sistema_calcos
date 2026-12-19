(() => {
  const modal = document.getElementById("paquete-modal");
  if (!modal) return;

  const openButtons = [
    document.getElementById("open-paquete-modal"),
    document.getElementById("open-paquete-modal-empty")
  ].filter(Boolean);
  const closeButtons = modal.querySelectorAll("[data-close-paquete-modal]");
  const firstField = modal.querySelector('input[name="nombre"]');
  let previousFocus = null;

  function openModal() {
    previousFocus = document.activeElement;
    modal.hidden = false;
    document.body.classList.add("paquete-modal-open");
    window.requestAnimationFrame(() => firstField?.focus());
  }

  function closeModal() {
    modal.hidden = true;
    document.body.classList.remove("paquete-modal-open");
    previousFocus?.focus();
  }

  openButtons.forEach(button => button.addEventListener("click", openModal));
  closeButtons.forEach(button => button.addEventListener("click", closeModal));
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !modal.hidden) closeModal();
  });

  if (!modal.hidden) {
    document.body.classList.add("paquete-modal-open");
    window.requestAnimationFrame(() => firstField?.focus());
  }
})();