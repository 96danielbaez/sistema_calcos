document.addEventListener("DOMContentLoaded", () => {
  const modal = document.getElementById("new-order-modal");
  const form = document.getElementById("new-order-quick-form");
  if (!modal || !form) return;

  const nameInput = form.querySelector('[name="nombre"]');
  const paymentSelect = document.getElementById("quick-order-payment");
  const depositField = document.getElementById("quick-order-deposit-field");
  const depositInput = document.getElementById("quick-order-deposit");
  const priceInput = form.querySelector('[name="precio"]');
  const packageSelect = document.getElementById("quick-order-package");
  const packageClear = document.getElementById("quick-order-package-clear");
  const descriptionInput = document.getElementById("quick-order-description");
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

  function updatePackageSelection() {
    const option = packageSelect.selectedOptions[0];
    const selected = Boolean(packageSelect.value);
    packageClear.hidden = !selected;
    if (selected) {
      priceInput.value = option.dataset.price || "";
      priceInput.dataset.packageSelected = "true";
    } else {
      priceInput.dataset.packageSelected = "false";
    }
  }

  packageSelect.addEventListener("change", updatePackageSelection);
  packageClear.addEventListener("click", () => {
    packageSelect.value = "";
    updatePackageSelection();
  });
  priceInput.addEventListener("input", () => {
    if (packageSelect.value) {
      packageSelect.value = "";
      updatePackageSelection();
    }
  });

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
    const hasPackage = Boolean(packageSelect.value);
    const hasDescription = Boolean(descriptionInput.value.trim());
    descriptionInput.setCustomValidity(hasPackage || hasDescription ? "" : "Elegí un paquete o servicio o completá el detalle del trabajo.");
    if (!hasPackage && !hasDescription) {
      event.preventDefault();
      descriptionInput.reportValidity();
      return;
    }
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
  updatePackageSelection();

  const editModal = document.getElementById("edit-order-modal");
  const editForm = document.getElementById("edit-order-quick-form");
  if (editModal && editForm) {
    const edit = (id) => document.getElementById(id);
    const fields = {
      date: edit("edit-order-date"), name: edit("edit-order-name"), whatsapp: edit("edit-order-whatsapp"),
      instagram: edit("edit-order-instagram"), email: edit("edit-order-email"), description: edit("edit-order-description"),
      notes: edit("edit-order-notes"), delivery: edit("edit-order-delivery"), realDelivery: edit("edit-order-real-delivery"),
      status: edit("edit-order-status"), priority: edit("edit-order-priority"), price: edit("edit-order-price"),
      payment: edit("edit-order-payment"), method: edit("edit-order-method"), deposit: edit("edit-order-deposit"),
      depositField: edit("edit-order-deposit-field"), subtitle: edit("edit-order-subtitle")
    };
    let editPreviousFocus = null;
    function updateEditDeposit() {
      const isDeposit = fields.payment.value === "Seña";
      fields.depositField.hidden = !isDeposit;
      fields.deposit.disabled = !isDeposit && fields.payment.value !== "Abonado";
      fields.deposit.required = isDeposit;
      if (fields.payment.value === "No abonado") fields.deposit.value = "0";
      if (fields.payment.value === "Abonado") fields.deposit.value = fields.price.value;
    }
    function openEdit(card) {
      editPreviousFocus = document.activeElement;
      editForm.action = card.dataset.orderEditUrl;
      fields.subtitle.textContent = "Pedido #" + card.dataset.orderNumber + " · " + card.dataset.orderClient;
      fields.date.value = card.dataset.orderDate || "";
      fields.name.value = card.dataset.orderClient || "";
      fields.whatsapp.value = card.dataset.orderWhatsapp || "";
      fields.instagram.value = card.dataset.orderInstagramValue || "";
      fields.email.value = card.dataset.orderEmailValue || "";
      fields.description.value = card.dataset.orderDescription || "";
      fields.notes.value = card.dataset.orderNotes || "";
      fields.delivery.value = card.dataset.orderDeliveryDate || "";
      fields.realDelivery.value = card.dataset.orderRealDeliveryDate || "";
      fields.status.value = card.dataset.orderStatusValue || "Pendiente";
      fields.priority.value = card.dataset.orderPriorityValue || "Normal";
      fields.price.value = card.dataset.orderAmountTotal || "";
      fields.payment.value = card.dataset.orderPayment || "No abonado";
      fields.method.value = card.dataset.orderMethod || "Efectivo";
      fields.deposit.value = card.dataset.orderAmount || "0";
      updateEditDeposit();
      editModal.hidden = false;
      document.body.classList.add("new-order-modal-open");
      requestAnimationFrame(() => fields.name.focus());
    }
    function closeEdit() {
      editModal.hidden = true;
      document.body.classList.remove("new-order-modal-open");
      if (editPreviousFocus && typeof editPreviousFocus.focus === "function") editPreviousFocus.focus();
    }
    document.querySelectorAll(".order-card-link").forEach(card => {
      card.addEventListener("click", event => {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        openEdit(card);
      });
    });
    editModal.querySelectorAll("[data-close-edit-order]").forEach(button => button.addEventListener("click", closeEdit));
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && !editModal.hidden) closeEdit();
    });
    fields.payment.addEventListener("change", updateEditDeposit);
    fields.price.addEventListener("input", () => {
      if (fields.payment.value === "Abonado") fields.deposit.value = fields.price.value;
    });
    editForm.addEventListener("submit", event => {
      if (!editForm.reportValidity()) { event.preventDefault(); return; }
      const total = Number(fields.price.value);
      const paid = fields.payment.value === "Abonado" ? total : fields.payment.value === "No abonado" ? 0 : Number(fields.deposit.value);
      if (fields.payment.value === "Seña" && (!(paid > 0) || paid >= total)) {
        event.preventDefault();
        fields.deposit.setCustomValidity("La seña debe ser mayor a cero y menor que el precio total.");
        fields.deposit.reportValidity();
        fields.deposit.addEventListener("input", () => fields.deposit.setCustomValidity(""), { once: true });
      }
    });
  }

});