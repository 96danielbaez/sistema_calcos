document.addEventListener("DOMContentLoaded", () => {
  const modal = document.getElementById("new-order-modal");
  const form = document.getElementById("new-order-quick-form");
  if (!modal || !form) return;

  const nameInput = form.querySelector('[name="nombre"]');
  const paymentSelect = document.getElementById("quick-order-payment");
  const depositField = document.getElementById("quick-order-deposit-field");
  const depositInput = document.getElementById("quick-order-deposit");
  const priceInput = form.querySelector('[name="precio"]');
  let previousFocus = null;

  function updateDepositField() {
    const isDeposit = paymentSelect.value === "Seña";
    depositField.hidden = !isDeposit;
    depositInput.disabled = !isDeposit;
    depositInput.required = isDeposit;

    if (!isDeposit) {
      depositInput.value = "";
    }
  }

  function openModal() {
    previousFocus = document.activeElement;
    modal.hidden = false;
    document.body.classList.add("new-order-modal-open");
    requestAnimationFrame(() => nameInput.focus());
  }

  function closeModal() {
    modal.hidden = true;
    document.body.classList.remove("new-order-modal-open");
    if (previousFocus && typeof previousFocus.focus === "function") previousFocus.focus();
  }

  document.querySelectorAll("[data-open-new-order]").forEach((button) => {
    button.addEventListener("click", openModal);
  });

  modal.querySelectorAll("[data-close-new-order]").forEach((button) => {
    button.addEventListener("click", closeModal);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !modal.hidden) closeModal();
  });

  paymentSelect.addEventListener("change", updateDepositField);
  priceInput.addEventListener("input", () => {
    if (paymentSelect.value === "Abonado") depositInput.value = priceInput.value;
  });

  form.addEventListener("submit", (event) => {
    if (!form.reportValidity()) {
      event.preventDefault();
      return;
    }
    if (paymentSelect.value === "Seña") {
      const total = Number(priceInput.value);
      const deposit = Number(depositInput.value);
      if (!(deposit > 0) || deposit >= total) {
        event.preventDefault();
        depositInput.setCustomValidity("La seña debe ser mayor a cero y menor que el precio total.");
        depositInput.reportValidity();
        depositInput.addEventListener("input", () => depositInput.setCustomValidity(""), { once: true });
      }
    }
  });

  updateDepositField();
});
