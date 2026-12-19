(() => {
  const root = document.getElementById("cut-calculator");
  if (!root) return;

  const money = value => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number.isFinite(value) ? value : 0);
  const number = value => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(value);
  const readNumber = id => {
    const value = Number(document.getElementById(id).value);
    return Number.isFinite(value) && value > 0 ? value : 0;
  };

  function materialData(selectId) {
    const option = document.getElementById(selectId).selectedOptions[0];
    if (!option || !option.value) return null;
    const d = option.dataset;
    const width = Number(d.ancho);
    const quantity = Number(d.cantidad);
    const unitPrice = Number(d.precio);
    const totalPrice = Number(d.precioTotal);
    if (!(width > 0) || !(quantity > 0) || !(unitPrice >= 0)) {
      return { name: d.nombre, valid: false, reason: "Este insumo no tiene un ancho registrado. Editalo en Insumos y materiales para poder calcular el costo por cm²." };
    }
    const availableArea = width * 100 * quantity;
    const costPerCm2 = availableArea > 0 ? totalPrice / availableArea : 0;
    return { name: d.nombre, valid: true, width, quantity, unitPrice, totalPrice, availableArea, costPerCm2 };
  }

  function renderMaterial(type) {
    const isVinyl = type === "vinyl";
    const selectId = isVinyl ? "cut-vinyl" : "cut-transfer";
    const detailsId = isVinyl ? "vinyl-details" : "transfer-details";
    const data = materialData(selectId);
    const panel = document.getElementById(detailsId);
    if (!data) {
      panel.innerHTML = '<p class="cut-empty">Seleccioná un ' + (isVinyl ? "vinilo" : "transfer") + ' para ver su superficie y costo por cm².</p>';
      return null;
    }
    if (!data.valid) {
      panel.innerHTML = '<p class="cut-warning">' + data.reason + '</p>';
      return data;
    }
    panel.innerHTML = '<div class="cut-material-stat"><span>Ancho del rollo</span><strong>' + number(data.width) + ' cm</strong></div>' +
      '<div class="cut-material-stat"><span>Superficie comprada</span><strong>' + number(data.availableArea) + ' cm²</strong></div>' +
      '<div class="cut-material-stat"><span>Precio de compra</span><strong>' + money(data.totalPrice) + '</strong></div>' +
      '<div class="cut-material-rate"><span>Costo por cm²</span><strong>' + money(data.costPerCm2) + '</strong></div>';
    return data;
  }

  function calculate() {
    const vinyl = renderMaterial("vinyl");
    const transfer = renderMaterial("transfer");
    const vinylArea = readNumber("vinyl-width") * readNumber("vinyl-height");
    const transferArea = readNumber("transfer-width") * readNumber("transfer-height");
    const vinylCost = vinyl?.valid ? vinylArea * vinyl.costPerCm2 : 0;
    const transferCost = transfer?.valid ? transferArea * transfer.costPerCm2 : 0;
    const fmtArea = area => area > 0 ? number(area) + " cm²" : "— cm²";

    document.getElementById("vinyl-area").textContent = fmtArea(vinylArea);
    document.getElementById("transfer-area").textContent = fmtArea(transferArea);
    document.getElementById("vinyl-cost").textContent = money(vinylCost);
    document.getElementById("transfer-cost").textContent = money(transferCost);
    document.getElementById("summary-vinyl-area").textContent = fmtArea(vinylArea);
    document.getElementById("summary-transfer-area").textContent = fmtArea(transferArea);
    document.getElementById("summary-vinyl-cost").textContent = money(vinylCost);
    document.getElementById("summary-transfer-cost").textContent = money(transferCost);
    document.getElementById("summary-total").textContent = money(vinylCost + transferCost);
  }

  root.addEventListener("input", calculate);
  root.addEventListener("change", calculate);
  document.getElementById("reset-cut-calculator").addEventListener("click", () => {
    root.querySelectorAll("select").forEach(select => { select.selectedIndex = 0; });
    root.querySelectorAll('input[type="number"]').forEach(input => { input.value = ""; });
    calculate();
  });
  calculate();
})();