(() => {
  const root = document.getElementById("cut-calculator");
  const optionsNode = document.getElementById("cut-material-options");
  if (!root || !optionsNode) return;
  const STORAGE_KEY = "sistema-calcos-calculadora-corte-v2";
  const TEMPLATES_KEY = "sistema-calcos-plantillas-corte-v1";
  const materials = JSON.parse(optionsNode.textContent || "[]");
  const money = value => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number.isFinite(value) ? value : 0);
  const numeric = value => { const parsed = Number(value); return Number.isFinite(parsed) && parsed > 0 ? parsed : 0; };
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
  const materialOptions = () => '<option value="">Seleccionar insumo</option>' + materials.map(item => '<option value="' + escapeHtml(item.id) + '">' + escapeHtml(item.nombre) + ' · ' + escapeHtml(item.unidad) + ' · ' + money(Number(item.precio)) + '</option>').join("");

  function createRow(type, data = {}) {
    const row = document.createElement("div");
    row.className = "cut-material-row";
    row.dataset.type = type;
    row.innerHTML = [
      '<div class="cut-row-main">',
      '<select class="cut-row-material" aria-label="Seleccionar ' + (type === "vinyl" ? "vinilo" : "transfer") + '">' + materialOptions() + '</select>',
      '<label><span>Ancho (cm)</span><input class="cut-row-width" type="number" min="0" step="any" placeholder="Ancho" value="' + escapeHtml(data.width ?? "") + '"></label>',
      '<label><span>Alto (cm)</span><input class="cut-row-height" type="number" min="0" step="any" placeholder="Alto" value="' + escapeHtml(data.height ?? "") + '"></label>',
      '</div><div class="cut-row-tools"><strong class="cut-row-cost">$ 0,00</strong>',
      '<button type="button" class="cut-row-duplicate" aria-label="Duplicar insumo" title="Duplicar"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5.5" y="2.5" width="8" height="9" rx="1.5"></rect><path d="M10.5 13.5H3.8A1.3 1.3 0 0 1 2.5 12.2V5.5"></path></svg></button>',
      '<button type="button" class="cut-row-remove" aria-label="Eliminar insumo" title="Eliminar">×</button></div>',
      '<p class="cut-row-note">Seleccioná un insumo y cargá sus medidas.</p>'
    ].join("");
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
  function defaultPricingRows() {
    return [{ profit: "", quantity: "50" }, { profit: "", quantity: "100" }];
  }
  function createPriceRow(data = {}) {
    const row = document.createElement("div");
    row.className = "cut-price-row";
    row.innerHTML = [
      '<label class="cut-price-cell"><span>Ganancia (%)</span><input class="cut-price-profit" type="number" min="0" step="any" placeholder="Ej. 100" value="' + escapeHtml(data.profit ?? "") + '"></label>',
      '<div class="cut-price-cell cut-price-value"><span>Precio unitario</span><strong class="cut-price-unit">$ 0,00</strong></div>',
      '<label class="cut-price-cell"><span>Cantidad</span><input class="cut-price-quantity" type="number" min="1" step="1" placeholder="Unidades" value="' + escapeHtml(data.quantity ?? "") + '"></label>',
      '<div class="cut-price-cell cut-price-value"><span>Precio final</span><strong class="cut-price-calculated">$ 0,00</strong></div>',
      '<div class="cut-price-actions"><button type="button" class="cut-price-duplicate" title="Duplicar" aria-label="Duplicar fila">⧉</button><button type="button" class="cut-price-remove" title="Eliminar" aria-label="Eliminar fila">×</button></div>'
    ].join("");
    return row;
  }
  function renderPriceRows(rows) {
    const container = document.getElementById("cut-price-rows");
    container.replaceChildren();
    (rows.length ? rows : defaultPricingRows()).forEach(data => container.appendChild(createPriceRow(data)));
  }
  function collectPriceRows() {
    return [...document.querySelectorAll("#cut-price-rows .cut-price-row")].map(row => ({
      profit: row.querySelector(".cut-price-profit").value,
      quantity: row.querySelector(".cut-price-quantity").value
    }));
  }
  function currentData() {
    return { vinyl: collectRows("vinyl"), transfer: collectRows("transfer"), labor: document.getElementById("cut-labor").value, shipping: document.getElementById("cut-shipping").value, pricingRows: collectPriceRows() };
  }
  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(currentData()));
      const status = document.getElementById("cut-saved-status");
      status.textContent = "Guardado automáticamente";
      status.dataset.state = "saved";
    } catch {
      const status = document.getElementById("cut-saved-status");
      status.textContent = "No se pudo guardar en este navegador";
      status.dataset.state = "error";
    }
  }
  function readTemplates() {
    try {
      const value = JSON.parse(localStorage.getItem(TEMPLATES_KEY) || "[]");
      return Array.isArray(value) ? value.filter(item => item && typeof item.name === "string" && item.data) : [];
    } catch { return []; }
  }
  function refreshTemplateSelect(selectedId = "") {
    const container = document.getElementById("cut-template-list");
    const templates = readTemplates();
    container.innerHTML = templates.length ? templates.map((item, index) =>
      '<div class="cut-template-chip' + (String(selectedId) === String(index) ? ' is-active' : '') + '">' +
        '<button type="button" class="cut-template-chip-load" data-load-template="' + index + '" title="Cargar ' + escapeHtml(item.name) + '">' +
          '<span class="cut-template-chip-mark">▦</span><span class="cut-template-chip-name">' + escapeHtml(item.name) + '</span>' +
        '</button><button type="button" class="cut-template-chip-delete" data-delete-template="' + index + '" aria-label="Eliminar plantilla ' + escapeHtml(item.name) + '" title="Eliminar">×</button></div>'
    ).join("") : '<span class="cut-template-empty">Todavía no guardaste plantillas.</span>';
  }
  function calculateGroup(type) {
    const container = document.getElementById(type === "vinyl" ? "vinyl-rows" : "transfer-rows");
    let subtotal = 0;
    container.querySelectorAll(".cut-material-row").forEach(row => {
      const item = materials.find(material => material.id === row.querySelector(".cut-row-material").value);
      const width = numeric(row.querySelector(".cut-row-width").value);
      const height = numeric(row.querySelector(".cut-row-height").value);
      const costNode = row.querySelector(".cut-row-cost");
      const note = row.querySelector(".cut-row-note");
      let cost = 0;
      if (!item) note.textContent = "Seleccioná un insumo y cargá sus medidas.";
      else if (!(Number(item.ancho) > 0) || !(Number(item.cantidad) > 0) || !Number.isFinite(Number(item.precioTotal))) note.textContent = "Falta configurar el ancho o la cantidad de compra de este insumo.";
      else {
        const rate = Number(item.precioTotal) / (Number(item.ancho) * 100 * Number(item.cantidad));
        const area = width * height;
        cost = area * rate;
        subtotal += cost;
        note.textContent = width && height ? item.nombre + " · " + new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(area) + " cm² · " + money(rate) + " / cm²" : item.nombre + " · Ingresá ancho y alto para calcular.";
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
    const vinylPurchase = [...document.querySelectorAll("#vinyl-rows .cut-material-row")].reduce((sum, row) => {
      const selectedId = row.querySelector(".cut-row-material").value;
      const item = materials.find(material => material.id === selectedId);
      return sum + (item ? numeric(item.precio) : 0);
    }, 0);
    document.getElementById("cut-vinyl-purchase-total").textContent = money(vinylPurchase + shipping);
    const labor = materialsTotal * numeric(document.getElementById("cut-labor").value) / 100;
    const total = materialsTotal + labor;
    const firstVinylRow = [...document.querySelectorAll("#vinyl-rows .cut-material-row")].find(row =>
      row.querySelector(".cut-row-material").value &&
      numeric(row.querySelector(".cut-row-width").value) &&
      numeric(row.querySelector(".cut-row-height").value)
    );
    let quantityPerMeter = null;
    if (firstVinylRow) {
      const item = materials.find(material => material.id === firstVinylRow.querySelector(".cut-row-material").value);
      const width = numeric(firstVinylRow.querySelector(".cut-row-width").value);
      const height = numeric(firstVinylRow.querySelector(".cut-row-height").value);
      if (item && Number(item.ancho) > 0) quantityPerMeter = Math.floor((Number(item.ancho) * 100) / (width * height));
    }
    document.getElementById("calculated-quantity-per-meter").textContent = quantityPerMeter > 0 ? quantityPerMeter + " u" : "—";
    document.getElementById("calculated-vinyl-cost").textContent = money(vinyl);
    document.getElementById("calculated-combined-cost").textContent = money(materialsTotal);
    document.getElementById("calculated-total-with-labor").textContent = money(total);
    document.querySelectorAll("#cut-price-rows .cut-price-row").forEach(row => {
      const profitPercent = numeric(row.querySelector(".cut-price-profit").value);
      const quantity = numeric(row.querySelector(".cut-price-quantity").value);
      const unitPrice = total * (1 + profitPercent / 100);
      const finalPrice = unitPrice * quantity;
      row.querySelector(".cut-price-unit").textContent = money(unitPrice);
      row.querySelector(".cut-price-calculated").textContent = money(finalPrice);
    });
    document.getElementById("summary-vinyl").textContent = money(vinyl);
    document.getElementById("summary-transfer").textContent = money(transfer);
    document.getElementById("summary-materials").textContent = money(materialsTotal);
    document.getElementById("summary-labor").textContent = money(labor);
    document.getElementById("summary-total").textContent = money(total);
    save();
  }
  function applyData(data) {
    renderRows("vinyl", Array.isArray(data.vinyl) ? data.vinyl : [{}]);
    renderRows("transfer", Array.isArray(data.transfer) ? data.transfer : [{}]);
    document.getElementById("cut-labor").value = data.labor ?? "";
    document.getElementById("cut-shipping").value = data.shipping ?? "";
    const legacyProfit = data.profit ?? "";
    const pricingRows = Array.isArray(data.pricingRows)
      ? data.pricingRows
      : [{ profit: legacyProfit, quantity: "50" }, { profit: legacyProfit, quantity: "100" }];
    renderPriceRows(pricingRows);
    calculate();
  }
  function restore() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"); } catch {}
    applyData(saved);
    refreshTemplateSelect();
  }

  root.addEventListener("click", event => {
    const status = document.getElementById("cut-template-status");
    if (event.target.closest("#save-cut-template")) {
      const input = document.getElementById("cut-template-name");
      const name = input.value.trim();
      if (!name) { status.textContent = "Escribí un nombre para la plantilla."; input.focus(); return; }
      const templates = readTemplates();
      const existing = templates.findIndex(item => item.name.toLocaleLowerCase() === name.toLocaleLowerCase());
      if (existing >= 0) templates[existing] = { name, data: currentData() };
      else templates.push({ name, data: currentData() });
      try {
        localStorage.setItem(TEMPLATES_KEY, JSON.stringify(templates));
        refreshTemplateSelect(existing >= 0 ? existing : templates.length - 1);
        status.textContent = existing >= 0 ? "Plantilla actualizada." : "Plantilla guardada.";
        input.value = "";
      } catch { status.textContent = "No se pudo guardar la plantilla en este navegador."; }
      return;
    }
    const loadTemplate = event.target.closest("[data-load-template]");
    if (loadTemplate) {
      const index = Number(loadTemplate.dataset.loadTemplate);
      const templates = readTemplates();
      if (!templates[index]) return;
      applyData(templates[index].data);
      refreshTemplateSelect(index);
      status.textContent = 'Plantilla "' + templates[index].name + '" cargada.';
      return;
    }
    const deleteTemplate = event.target.closest("[data-delete-template]");
    if (deleteTemplate) {
      const index = Number(deleteTemplate.dataset.deleteTemplate);
      const templates = readTemplates();
      if (!templates[index]) return;
      const removed = templates[index].name;
      window.showDeleteConfirm('¿Querés eliminar la plantilla "' + removed + '"? Esta acción no se puede deshacer.', () => {
        const latestTemplates = readTemplates();
        if (!latestTemplates[index]) return;
        latestTemplates.splice(index, 1);
        try {
          localStorage.setItem(TEMPLATES_KEY, JSON.stringify(latestTemplates));
          refreshTemplateSelect();
          status.textContent = 'Plantilla "' + removed + '" eliminada.';
        } catch { status.textContent = "No se pudo actualizar la lista de plantillas."; }
      });
      return;
    }
    if (event.target.closest("#add-cut-price-row")) {
      document.getElementById("cut-price-rows").appendChild(createPriceRow());
      calculate();
      return;
    }
    const priceDuplicate = event.target.closest(".cut-price-duplicate");
    if (priceDuplicate) {
      const source = priceDuplicate.closest(".cut-price-row");
      const copy = createPriceRow({
        profit: source.querySelector(".cut-price-profit").value,
        quantity: source.querySelector(".cut-price-quantity").value
      });
      source.after(copy);
      calculate();
      return;
    }
    const priceRemove = event.target.closest(".cut-price-remove");
    if (priceRemove) {
      const container = document.getElementById("cut-price-rows");
      priceRemove.closest(".cut-price-row").remove();
      if (!container.querySelector(".cut-price-row")) renderPriceRows(defaultPricingRows());
      calculate();
      return;
    }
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
      const copy = createRow(source.dataset.type, { materialId: source.querySelector(".cut-row-material").value, width: source.querySelector(".cut-row-width").value, height: source.querySelector(".cut-row-height").value });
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
    document.getElementById("cut-labor").value = "";
    document.getElementById("cut-shipping").value = "";
    renderPriceRows(defaultPricingRows());
    calculate();
  });
  restore();
  calculate();
})();