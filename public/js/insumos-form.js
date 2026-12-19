(() => {
  const category = document.getElementById("categoria");
  if (!category) return;

  const unit = document.getElementById("unidad");
  const unitField = document.getElementById("unidad-field");
  const quantity = document.getElementById("cantidad");
  const total = document.getElementById("precioTotal");
  const preview = document.getElementById("precioUnitarioPreview");
  if (!unit || !unitField || !quantity || !total || !preview) return;

  const money = new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 2
  });

  function updateCategory(clearOtherUnit = false) {
    unit.disabled = false;
    unitField.hidden = false;

    if (category.value === "VINILO") {
      unit.value = "metros";
      unit.readOnly = true;
      unit.placeholder = "";
      quantity.step = "any";
      quantity.min = "0.01";
    } else if (category.value === "ACCESORIO") {
      unit.value = "unidad";
      unit.readOnly = true;
      unit.placeholder = "";
      quantity.step = "1";
      quantity.min = "1";
    } else {
      unit.readOnly = false;
      if (clearOtherUnit) unit.value = "";
      unit.placeholder = "Ej. paquete, litro, caja";
      quantity.step = "any";
      quantity.min = "0.01";
    }
  }

  function updatePrice() {
    const q = Number(quantity.value);
    const p = Number(total.value);
    preview.value =
      quantity.value !== "" && total.value !== "" && q > 0 && p >= 0
        ? money.format(p / q)
        : "";
  }

  category.addEventListener("change", () => updateCategory(true));
  quantity.addEventListener("input", updatePrice);
  total.addEventListener("input", updatePrice);

  updateCategory();
  updatePrice();
})();
