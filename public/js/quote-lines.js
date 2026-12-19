(() => {
  const root = document.getElementById("cut-calculator");
  if (!root) return;

  const STORAGE_KEY = "sistema-calcos-calculadora-corte-v1";
  const ids = ["cut-vinyl", "cut-transfer", "vinyl-width", "vinyl-height", "transfer-width", "transfer-height"];
  const money = value => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number.isFinite(value) ? value : 0);
  const number = value => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(value);
  const value = id => {
    const n = Number(document.getElementById(id).value);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };

  function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      ids.forEach(id => {
        const el = document.getElementById(id);
        if (saved[id] == null) return;
        if (el.tagName === "SELECT" && [...el.options].some(option => option.value === saved[id])) el.value = saved[id];
        else if (el.tagName === "INPUT") el.value = saved[id];
      });
    } catch {}
  }

  function save() {
    const data = {};
    ids.forEach(id => { data[id] = document.getElementById(id).value; });
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch {}
  }

  function material(selectId) {
    const option = document.getElementById(selectId).selectedOptions[0];
    if (!option || !option.value) return null;
    const width = Number(option.dataset.ancho);
    const quantity = Number(option.dataset.cantidad);
    const totalPrice = Number(option.dataset.precioTotal);
    if (!(width > 0) || !(quantity > 0) || !Number.isFinite(totalPrice)) {
      return { valid: false, name: option.dataset.nombre || "Insumo", reason: "Falta cargar el ancho del rollo en Insumos y materiales." };
    }
    const area = width * 100 * quantity;
    return { valid: true, name: option.dataset.nombre, rate: area > 0 ? totalPrice / area : 0 };
  }

  function calculate() {
    const vinyl = material("cut-vinyl");
    const transfer = material("cut-transfer");
    const vinylArea = value("vinyl-width") * value("vinyl-height");
    const transferArea = value("transfer-width") * value("transfer-height");
    const vinylCost = vinyl?.valid ? vinylArea * vinyl.rate : 0;
    const transferCost = transfer?.valid ? transferArea * transfer.rate : 0;

    document.getElementById("vinyl-info").textContent = !vinyl ? "Elegí un vinilo." : !vinyl.valid ? vinyl.reason : vinyl.name + " · " + money(vinyl.rate) + " por cm² · " + number(vinylArea) + " cm² · " + money(vinylCost);
    document.getElementById("transfer-info").textContent = !transfer ? "Elegí un transfer." : !transfer.valid ? transfer.reason : transfer.name + " · " + money(transfer.rate) + " por cm² · " + number(transferArea) + " cm² · " + money(transferCost);
    document.getElementById("summary-total").textContent = money(vinylCost + transferCost);
    save();
  }

  restore();
  root.addEventListener("input", calculate);
  root.addEventListener("change", calculate);
  document.getElementById("reset-cut-calculator").addEventListener("click", () => {
    ["vinyl-width", "vinyl-height", "transfer-width", "transfer-height"].forEach(id => { document.getElementById(id).value = ""; });
    calculate();
  });
  calculate();
})();