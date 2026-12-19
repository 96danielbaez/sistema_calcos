(() => {
  const root = document.getElementById("cut-calculator");
  const optionsNode = document.getElementById("cut-material-options");
  if (!root || !optionsNode) return;

  const STORAGE_KEY = "sistema-calcos-calculadora-corte-v2";
  const materials = JSON.parse(optionsNode.textContent || "[]");
  const money = value => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number.isFinite(value) ? value : 0);
  const numeric = value => {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  };
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
  const materialOptions = () => '<option value="">Seleccionar insumo</option>' + materials.map(item =>
    '<option value="' + escapeHtml(item.id) + '">' + escapeHtml(item.nombre) + ' · ' + escapeHtml(item.unidad) + ' · ' + money(Number(item.precio)) + '</option>'
  ).join("");

  function createRow(type, data = {}) {
    const row = document.createElement("div");
    row.className = "cut-material-row";
    row.dataset.type = type;
    row.innerHTML = `
      <div class="cut-row-main">
        <select class="cut-row-material" aria-label="Seleccionar ${type === "vinyl" ? "vinilo" : "transfer"}">${materialOptions()}</select>
        <label><span>Ancho (cm)</span><input class="cut-row-width" type="number" min="0" step="any" placeholder="Ancho" value="${escapeHtml(data.width ?? "")}"></label>
        <label><span>Alto (cm)</span><input class="cut-row-height" type="number" min="0" step="any" placeholder="Alto" value="${escapeHtml(data.height ?? "")}"></label>
      </div>
      <div class="cut-row-tools">
        <strong class="cut-row-cost">$ 0,00</strong>
        <button type="button" class="cut-row-duplicate" aria-label="Duplicar insumo" title="Duplicar">▢</button>
        <button type="button" class="cut-row-remove" aria-label="Eliminar insumo" title="Eliminar">×</button>
      </div>
      <p class="cut-row-note">Seleccioná un insumo y cargá sus medidas.</p>`;
    if (data.materialId && materials.some(item => item.id === data.materialId)) row.querySelector(".cut-row-material").value = data.materialId;
    return row;
  }

  function renderRows(type, rows) {
    const container = document.getElementById(type === "vinyl" ? "vinyl-rows" : "transfer-rows");
    container.replaceChildren();
    (rows.length ? rows : [{}]).forEach(data => container.appendChild(createRow(type, data)));
  }

  function collectRows(type) {
    const container = document.getElementById(type === "vinyl" ? "vinyl-rows" : "transfer-rows");
    return [...container.querySelectorAll(".cut-material-row")].map(row => ({
      materialId: row.querySelector(".cut-row-material").value,
      width: row.querySelector(".cut-row-width").value,
      height: row.querySelector(".cut-row-height").value
    }));
  }

  function save() {
    const data = {
      vinyl: collectRows("vinyl"),
      transfer: collectRows("transfer"),
      shipping: document.getElementById("cut-shipping").value,
      labor: document.getElementById("cut-labor").value
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      const status = document.getElementById("cut-saved-status");
      status.textContent = "Guardado automáticamente";
      status.dataset.state = "saved";
    } catch {
      const status = document.getElementById("cut-saved-status");
      status.textContent = "No se pudo guardar en este navegador";
      status.dataset.state = "error";
    }
  }

  function restore() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"); } catch {}
    renderRows("vinyl", Array.isArray(saved.vinyl) ? saved.vinyl : [{}]);
    renderRows("transfer", Array.isArray(saved.transfer) ? saved.transfer : [{}]);
    document.getElementById("cut-shipping").value = saved.shipping ?? "";
    document.getElementById("cut-labor").value = saved.labor ?? "";
  }

  function calculateGroup(type) {
    const container = document.getElementById(type === "vinyl" ? "vinyl-rows" : "transfer-rows");
    let subtotal = 0;
    container.querySelectorAll(".cut-material-row").forEach(row => {
      const selectedId = row.querySelector(".cut-row-material").value;
      const item = materials.find(material => material.id === selectedId);
      const width = numeric(row.querySelector(".cut-row-width").value);
      const height = numeric(row.querySelector(".cut-row-height").value);
      const costNode = row.querySelector(".cut-row-cost");
      const note = row.querySelector(".cut-row-note");
      let cost = 0;
      if (!item) {
        note.textContent = "Seleccioná un insumo y cargá sus medidas.";
      } else if (!(Number(item.ancho) > 0) || !(Number(item.cantidad) > 0) || !Number.isFinite(Number(item.precioTotal))) {
        note.textContent = "Falta configurar el ancho o la cantidad de compra de este insumo.";
      } else {
        const rate = Number(item.precioTotal) / (Number(item.ancho) * 100 * Number(item.cantidad));
        const area = width * height;
        cost = area * rate;
        subtotal += cost;
        note.textContent = width && height
          ? item.nombre + " · " + new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(area) + " cm² · " + money(rate) + " / cm²"
          : item.nombre + " · Ingresá ancho y alto para calcular.";
      }
      costNode.textContent = money(cost);
    });
    document.getElementById(type === "vinyl" ? "vinyl-subtotal" : "transfer-subtotal").textContent = money(subtotal);
    return subtotal;
  }

  function calculate() {
    const vinyl = calculateGroup("vinyl");
    const transfer = calculateGroup("transfer");
    const materialsTotal = vinyl + transfer;
    const shipping = numeric(document.getElementById("cut-shipping").value);
    const laborPercent = numeric(document.getElementById("cut-labor").value);
    const labor = materialsTotal * laborPercent / 100;
    const total = materialsTotal + shipping + labor;

    document.getElementById("summary-vinyl").textContent = money(vinyl);
    document.getElementById("summary-transfer").textContent = money(transfer);
    document.getElementById("summary-materials").textContent = money(materialsTotal);
    document.getElementById("summary-shipping").textContent = money(shipping);
    document.getElementById("summary-labor").textContent = money(labor);
    document.getElementById("summary-total").textContent = money(total);
    save();
  }

  root.addEventListener("click", event => {
    const add = event.target.closest("[data-add-row]");
    if (add) {
      const type = add.dataset.addRow;
      document.getElementById(type === "vinyl" ? "vinyl-rows" : "transfer-rows").appendChild(createRow(type));
      calculate();
      return;
    }
    const duplicate = event.target.closest(".cut-row-duplicate");
    if (duplicate) {
      const source = duplicate.closest(".cut-material-row");
      const type = source.dataset.type;
      const copy = createRow(type, {
        materialId: source.querySelector(".cut-row-material").value,
        width: source.querySelector(".cut-row-width").value,
        height: source.querySelector(".cut-row-height").value
      });
      source.after(copy);
      calculate();
      return;
    }
    const remove = event.target.closest(".cut-row-remove");
    if (remove) {
      const row = remove.closest(".cut-material-row");
      const container = row.parentElement;
      const type = row.dataset.type;
      row.remove();
      if (!container.querySelector(".cut-material-row")) container.appendChild(createRow(type));
      calculate();
    }
  });

  root.addEventListener("input", calculate);
  root.addEventListener("change", calculate);

  document.getElementById("reset-cut-calculator").addEventListener("click", () => {
    renderRows("vinyl", [{}]);
    renderRows("transfer", [{}]);
    document.getElementById("cut-shipping").value = "";
    document.getElementById("cut-labor").value = "";
    calculate();
  });

  restore();
  calculate();
})();