(() => {
  const root = document.getElementById("cut-calculator");
  const optionsNode = document.getElementById("cut-material-options");
  if (!root || !optionsNode) return;
  const STORAGE_KEY = "sistema-calcos-calculadora-corte-v2";
  const TEMPLATES_KEY = "sistema-calcos-plantillas-corte-v1";
  const materials = JSON.parse(optionsNode.textContent || "[]");
  function notify(message, type = "success") {
    if (typeof window.showToast === "function") {
      window.showToast(message, type);
    } else {
      window.dispatchEvent(new CustomEvent("toast:show", { detail: { message, type } }));
    }
  }
  const status = { set textContent(message) { notify(message); } };
  const money = value => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number.isFinite(value) ? value : 0);
  const numeric = value => { const parsed = Number(value); return Number.isFinite(parsed) && parsed > 0 ? parsed : 0; };
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
  const materialOptions = () => '<option value="">Seleccionar insumo</option>' + materials.map(item => '<option value="' + escapeHtml(item.id) + '">' + escapeHtml(item.nombre) + ' · ' + escapeHtml(item.unidad) + ' · ' + money(Number(item.precio)) + '</option>').join("");

  function animateInsertedRow(row) {
    if (!row || typeof row.animate !== "function") return;
    row.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 360,
      easing: "ease-out"
    });
  }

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
      '<div class="cut-price-generate"><button type="button" class="cut-price-generate-order">Generar pedido</button></div>',
      '<div class="cut-price-actions"><button type="button" class="cut-price-duplicate" title="Duplicar" aria-label="Duplicar fila">⧉</button><button type="button" class="cut-price-remove" title="Eliminar" aria-label="Eliminar fila">×</button></div>'
    ].join("");
    row.querySelector(".cut-price-generate-order").addEventListener("click", () => {
      try {
        generateOrderFromPriceRow(row);
      } catch (error) {
        console.error("Error al generar pedido desde la calculadora:", error);
        notify("No se pudo preparar el pedido. Revisá la consola para más detalles.", "error");
      }
    });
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
    return { vinyl: collectRows("vinyl"), transfer: collectRows("transfer"), labor: document.getElementById("cut-labor").value, pricingRows: collectPriceRows() };
  }
  function save() {
    try {
      const data = currentData();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      if (selectedTemplateIndex !== "") {
        const templates = readTemplates();
        const index = Number(selectedTemplateIndex);
        if (templates[index]) {
          templates[index].data = data;
          saveTemplates(templates);
        }
      }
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
  let selectedTemplateIndex = "";
  function refreshTemplateSelect(selectedId = selectedTemplateIndex) {
    const list = document.getElementById("cut-template-list");
    const templates = readTemplates();
    selectedTemplateIndex = templates.length && selectedId !== "" && templates[Number(selectedId)] ? String(selectedId) : "";
    list.innerHTML = templates.length ? templates.map((item, index) =>
      '<div class="cut-template-chip' + (String(index) === selectedTemplateIndex ? ' is-active' : '') + '">' +
        '<button type="button" class="cut-template-chip-load" data-template-index="' + index + '" aria-pressed="' + (String(index) === selectedTemplateIndex) + '" title="' + escapeHtml(item.name) + '">' +
          '<span class="cut-template-chip-mark" aria-hidden="true">' + (String(index) === selectedTemplateIndex ? '✓' : '▦') + '</span>' +
          '<span class="cut-template-chip-name">' + escapeHtml(item.name) + '</span>' +
        '</button></div>'
    ).join("") : '<span class="cut-template-empty">Todavía no hay plantillas guardadas.</span>';
    ["duplicate-cut-template", "rename-cut-template", "delete-cut-template"].forEach(id => {
      document.getElementById(id).disabled = selectedTemplateIndex === "";
    });
  }
  function saveTemplates(templates) {
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(templates));
  }
  function uniqueTemplateName(templates, baseName) {
    let name = baseName;
    let suffix = 2;
    while (templateNameExists(templates, name)) {
      name = baseName + " " + suffix++;
    }
    return name;
  }
  function openRenameModal(name) {
    const modal = document.getElementById("cut-template-rename-modal");
    const input = document.getElementById("cut-template-rename-input");
    input.value = name;
    modal.hidden = false;
    requestAnimationFrame(() => { input.focus(); input.select(); });
  }
  function closeRenameModal() {
    document.getElementById("cut-template-rename-modal").hidden = true;
  }
  function templateNameExists(templates, name, exceptIndex = -1) {
    return templates.some((item, index) => index !== exceptIndex && item.name.toLocaleLowerCase() === name.toLocaleLowerCase());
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
  let calculatedTotalCost = 0;
  function calculate() {
    const vinyl = calculateGroup("vinyl");
    const transfer = calculateGroup("transfer");
    const materialsTotal = vinyl + transfer;
    const labor = materialsTotal * numeric(document.getElementById("cut-labor").value) / 100;
    const total = materialsTotal + labor;
    calculatedTotalCost = total;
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
  function loadCalculatorOrderScript(src, id) {
    if (document.getElementById(id)) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.id = id;
      script.src = src;
      script.onload = resolve;
      script.onerror = () => reject(new Error("No se pudo cargar " + src));
      document.body.appendChild(script);
    });
  }

  async function openCalculatorOrderModal(payload) {
    let modal = document.getElementById("new-order-modal");
    if (!modal) {
      const response = await fetch("/pedidos", { credentials: "same-origin", headers: { "X-Requested-With": "XMLHttpRequest" } });
      if (!response.ok) throw new Error("No se pudo obtener el formulario de pedidos.");
      const html = await response.text();
      const parsed = new DOMParser().parseFromString(html, "text/html");
      modal = parsed.getElementById("new-order-modal");
      if (!modal) throw new Error("No se encontró el formulario de nuevo pedido.");
      document.body.appendChild(document.importNode(modal, true));
    }
    await loadCalculatorOrderScript("/js/fecha-entrega.js", "calculator-fecha-entrega-script");
    await loadCalculatorOrderScript("/js/pedido-vinilos.js?v=20261226-4", "calculator-pedido-vinilos-script");
    await loadCalculatorOrderScript("/js/pedidos-modal.js?v=20261227-5", "calculator-pedidos-modal-script");

    const liveModal = document.getElementById("new-order-modal");
    const form = document.getElementById("new-order-quick-form");
    if (!liveModal || !form) throw new Error("El formulario de nuevo pedido no quedó inicializado.");

    form.reset();
    const packageSelect = form.querySelector("#quick-order-package");
    const packageName = form.querySelector("#quick-order-package-name");
    const customMaterials = form.querySelector("#quick-order-custom-materials");
    const description = form.querySelector("#quick-order-description");
    const price = form.querySelector("#quick-order-price");
    if (packageSelect) packageSelect.value = "";
    if (packageName) packageName.value = "";
    if (customMaterials) customMaterials.value = "[]";
    if (description) description.value = payload.descripcion || "Trabajo personalizado generado desde la calculadora de corte.";
    if (price) {
      price.value = Number(payload.precio || 0).toFixed(2);
      price.dataset.package = "false";
    }
    form.querySelectorAll("[data-contact-value]").forEach(input => { input.value = ""; });
    window.PedidoVinilos?.set(form, payload.vinilos, { locked: true });

    const payment = form.querySelector("#quick-order-payment");
    const deposit = form.querySelector("#quick-order-deposit");
    const depositField = form.querySelector("#quick-order-deposit-field");
    if (payment && deposit && depositField) {
      const isDeposit = payment.value === "Seña";
      depositField.hidden = !isDeposit;
      deposit.disabled = !isDeposit;
      deposit.required = isDeposit;
      deposit.value = payment.value === "No abonado" ? "0" : payment.value === "Abonado" ? price.value : "";
    }

    form.querySelectorAll("[data-step]").forEach(step => { step.hidden = step.dataset.step !== "1"; });
    form.querySelectorAll("[data-step-indicator]").forEach(indicator => {
      const active = indicator.dataset.stepIndicator === "1";
      indicator.classList.toggle("is-active", active);
      indicator.classList.toggle("is-complete", false);
    });
    const caption = form.querySelector("#new-order-step-caption");
    if (caption) caption.textContent = "Paso 1 de 3 · Datos del cliente";
    const back = form.querySelector("#new-order-step-back");
    const next = form.querySelector("#new-order-step-next");
    const save = form.querySelector("#new-order-submit");
    if (back) back.hidden = true;
    if (next) next.hidden = false;
    if (save) save.hidden = true;

    liveModal.hidden = false;
    document.body.classList.add("new-order-modal-open");
    requestAnimationFrame(() => form.querySelector('[name="nombre"]')?.focus({ preventScroll: true }));
  }

  async function generateOrderFromPriceRow(row) {
    const quantity = Number(row.querySelector(".cut-price-quantity").value);
    const profit = numeric(row.querySelector(".cut-price-profit").value);
    if (!Number.isInteger(quantity) || quantity < 1) {
      notify("Ingresá una cantidad entera mayor a cero en esta fila.", "error");
      row.querySelector(".cut-price-quantity").focus();
      return;
    }
    const vinyls = [];
    const container = document.getElementById("vinyl-rows");
    for (const materialRow of container.querySelectorAll(".cut-material-row")) {
      const materialId = materialRow.querySelector(".cut-row-material").value;
      if (!materialId) continue;
      const item = materials.find(material => material.id === materialId);
      const width = numeric(materialRow.querySelector(".cut-row-width").value);
      const height = numeric(materialRow.querySelector(".cut-row-height").value);
      if (!item || !(Number(item.ancho) > 0) || !width || !height) {
        notify("Completá el insumo, el ancho y el alto de cada fila de vinilo que quieras incluir.", "error");
        materialRow.querySelector(!materialId ? ".cut-row-material" : (!width ? ".cut-row-width" : ".cut-row-height")).focus();
        return;
      }
      const meters = (width * height / (Number(item.ancho) * 100)) * quantity;
      vinyls.push({ insumoId: materialId, cantidad: Math.round(meters * 10000) / 10000 });
    }
    if (!vinyls.length) {
      notify("Seleccioná al menos un vinilo en la calculadora.", "error");
      return;
    }
    const unitPrice = calculatedTotalCost * (1 + profit / 100);
    const finalPrice = Math.round(unitPrice * quantity * 100) / 100;
    const payload = {
      precio: finalPrice,
      descripcion: "Trabajo personalizado · " + quantity + " unidades · Generado desde la calculadora de corte.",
      vinilos
    };
    try {
      await openCalculatorOrderModal(payload);
    } catch (error) {
      console.error("Error al abrir el pedido desde la calculadora:", error);
      notify("No se pudo abrir el formulario de pedido. Revisá la consola para más detalles.", "error");
    }
  }

  function applyData(data) {
    renderRows("vinyl", Array.isArray(data.vinyl) ? data.vinyl : [{}]);
    renderRows("transfer", Array.isArray(data.transfer) ? data.transfer : [{}]);
    document.getElementById("cut-labor").value = data.labor ?? "";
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

  document.getElementById("cut-template-list").addEventListener("click", event => {
    const button = event.target.closest("[data-template-index]");
    if (!button) return;
    const index = button.dataset.templateIndex;
    const templates = readTemplates();
    if (!templates[Number(index)]) return;
    // Actualizar la plantilla activa antes de aplicar los datos: calculate() guarda automáticamente.
    // Así evitamos que la configuración recién cargada sobrescriba la plantilla anterior.
    refreshTemplateSelect(index);
    applyData(templates[Number(index)].data);
    status.textContent = 'Plantilla "' + templates[Number(index)].name + '" cargada.';
  });

  document.getElementById("cut-template-rename-input").addEventListener("keydown", event => {
    if (event.key === "Enter") document.getElementById("confirm-template-rename").click();
    if (event.key === "Escape") closeRenameModal();
  });
  document.getElementById("cut-template-rename-modal").addEventListener("click", event => {
    if (event.target.closest("[data-template-rename-cancel]")) closeRenameModal();
  });

  root.addEventListener("click", event => {
    if (event.target.closest("#new-cut-template")) {
      const templates = readTemplates();
      const name = uniqueTemplateName(templates, "Nueva plantilla");
      const emptyData = {
        vinyl: [{}],
        transfer: [{}],
        labor: "",
        pricingRows: [{ profit: "", quantity: "" }, { profit: "", quantity: "" }]
      };
      templates.push({ name, data: emptyData });
      try {
        saveTemplates(templates);
        refreshTemplateSelect(templates.length - 1);
        applyData(emptyData);
        status.textContent = 'Plantilla "' + name + '" creada vacía.';
      } catch { status.textContent = "No se pudo guardar la plantilla en este navegador."; }
      return;
    }
    if (event.target.closest("#duplicate-cut-template")) {
      const templates = readTemplates();
      const index = Number(selectedTemplateIndex);
      if (!templates[index]) { status.textContent = "Seleccioná una plantilla para duplicar."; return; }
      const source = templates[index];
      const name = uniqueTemplateName(templates, source.name + " - copia");
      const activeData = JSON.parse(JSON.stringify(currentData()));
      templates.push({ name, data: activeData });
      try {
        saveTemplates(templates);
        refreshTemplateSelect(templates.length - 1);
        status.textContent = 'Plantilla "' + name + '" duplicada con la configuración actual.';
      } catch { status.textContent = "No se pudo duplicar la plantilla."; }
      return;
    }
    if (event.target.closest("#rename-cut-template")) {
      const templates = readTemplates();
      const index = Number(selectedTemplateIndex);
      if (!templates[index]) { status.textContent = "Seleccioná una plantilla para renombrar."; return; }
      openRenameModal(templates[index].name);
      return;
    }
    if (event.target.closest("#confirm-template-rename")) {
      const templates = readTemplates();
      const index = Number(selectedTemplateIndex);
      const input = document.getElementById("cut-template-rename-input");
      const name = input.value.trim().slice(0, 50);
      if (!templates[index]) { closeRenameModal(); status.textContent = "Seleccioná una plantilla para renombrar."; return; }
      if (!name) { status.textContent = "El nombre no puede estar vacío."; input.focus(); return; }
      if (templateNameExists(templates, name, index)) { status.textContent = "Ya existe una plantilla con ese nombre."; input.focus(); input.select(); return; }
      templates[index].name = name;
      try {
        saveTemplates(templates);
        refreshTemplateSelect(index);
        closeRenameModal();
        status.textContent = "Plantilla renombrada.";
      } catch { status.textContent = "No se pudo renombrar la plantilla."; }
      return;
    }
    if (event.target.closest("#delete-cut-template")) {
      const index = Number(selectedTemplateIndex);
      const templates = readTemplates();
      if (!templates[index]) { status.textContent = "Seleccioná una plantilla para eliminar."; return; }
      const removed = templates[index].name;
      window.showDeleteConfirm('¿Querés eliminar la plantilla "' + removed + '"? Esta acción no se puede deshacer.', () => {
        const latestTemplates = readTemplates();
        if (!latestTemplates[index]) return;
        latestTemplates.splice(index, 1);
        try {
          saveTemplates(latestTemplates);
          refreshTemplateSelect();
          notify('Plantilla "' + removed + '" eliminada.', "error");
        } catch { status.textContent = "No se pudo actualizar la lista de plantillas."; }
      });
      return;
    }
    if (event.target.closest("#add-cut-price-row")) {
      const newPriceRow = createPriceRow();
      document.getElementById("cut-price-rows").appendChild(newPriceRow);
      animateInsertedRow(newPriceRow);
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
      animateInsertedRow(copy);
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
      const newRow = createRow(type);
      document.getElementById(type === "vinyl" ? "vinyl-rows" : "transfer-rows").appendChild(newRow);
      animateInsertedRow(newRow);
      calculate();
      return;
    }
    const duplicate = event.target.closest(".cut-row-duplicate");
    if (duplicate) {
      const source = duplicate.closest(".cut-material-row");
      const copy = createRow(source.dataset.type, { materialId: source.querySelector(".cut-row-material").value, width: source.querySelector(".cut-row-width").value, height: source.querySelector(".cut-row-height").value });
      source.after(copy);
      animateInsertedRow(copy);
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
    renderPriceRows(defaultPricingRows());
    calculate();
  });
  restore();
  calculate();
})();