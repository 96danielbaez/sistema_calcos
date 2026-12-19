document.addEventListener("DOMContentLoaded", () => {
  const paymentStatus = document.getElementById("estadoPago");
  const amountGroup = document.getElementById("deposit-amount-group");
  const amountInput = document.getElementById("montoAbonado");
  const priceInput = document.getElementById("precio");

  if (!paymentStatus || !amountGroup || !amountInput) return;

  function updatePaymentFields() {
    const isDeposit = paymentStatus.value === "Seña";
    amountGroup.hidden = !isDeposit;
    amountInput.required = isDeposit;
    amountInput.disabled = !isDeposit;
    if (paymentStatus.value === "No abonado") amountInput.value = "0";
    if (paymentStatus.value === "Abonado" && priceInput) amountInput.value = priceInput.value;
  }

  paymentStatus.addEventListener("change", updatePaymentFields);
  priceInput?.addEventListener("input", () => {
    if (paymentStatus.value === "Abonado") amountInput.value = priceInput.value;
  });
  updatePaymentFields();
});
