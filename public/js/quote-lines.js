(() => {
  const list = document.getElementById("quote-lines");
  const template = document.getElementById("quote-line-template");
  const addButton = document.getElementById("add-quote-line");
  const resetButton = document.getElementById("reset-quote-lines");
  const count = document.getElementById("quote-line-count");
  if (!list || !template || !addButton || !resetButton || !count) return;

  const maxLines = 8;

  const money = value => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value) || 0);
  const number = value => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(Number(value) || 0);
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));

  function updateInfo(line) {
    const select = line.querySelector('select[name="insumoId"]');
    const panel = line.querySelector("[data-insumo-info]");
    const option = select?.selectedOptions?.[0];
    if (!panel) return;
    if (!option || !option.value) {
      panel.innerHTML = '<div class="quote-insumo-info-empty">Seleccioná un insumo para ver sus datos.</div>';
      return;
    }
    const d = option.dataset;
    const rows = [];
    const add = (label, value) => rows.push('<div class="quote-info-row"><span>' + escapeHtml(label) + '</span><strong>' + escapeHtml(value) + '</strong></div>');
    if (d.categoria === "VINILO" && Number(d.anchoCm) > 0) {
      const area = Number(d.anchoCm) * 100;
      add("AUTOADHESIVO", "VINILO");
      add("ANCHO", number(d.anchoCm) + " cm");
      add("CANTIDAD CM2", number(area) + " cm²");
      add("COSTO VINILO", money(d.precio));
      add("COSTO * CM2", money(Number(d.precio) / area));
    } else {
      add("CATEGORÍA", d.categoria || "OTROS");
      add("UNIDAD", d.unidad || "—");
      add("PRECIO POR UNIDAD", money(d.precio));
      add("CANTIDAD DE COMPRA", number(d.cantidadCompra) + " " + (d.unidad || ""));
      add("PRECIO TOTAL", money(d.precioTotal));
    }
    if (d.proveedor) add("PROVEEDOR", d.proveedor);
    panel.innerHTML = '<div class="quote-insumo-info-title">' + escapeHtml(d.nombre) + '</div>' + rows.join("");
  }

  function updateAllInfo() {
    list.querySelectorAll("[data-quote-line]").forEach(updateInfo);
  }

  function updateControls() {
    const total = list.querySelectorAll("[data-quote-line]").length;
    addButton.disabled = total >= maxLines;
    count.textContent = total + " de " + maxLines + " insumos";
    list.querySelectorAll(".quote-line-duplicate").forEach(button => {
      button.disabled = total >= maxLines;
      button.title = total >= maxLines ? "Máximo de 8 insumos" : "Duplicar";
    });
  }

  function renumber() {
    [...list.querySelectorAll("[data-quote-line]")].forEach((line, index) => {
      const select = line.querySelector('select[name="insumoId"]');
      const quantity = line.querySelector('input[name="cantidad"]');
      const selectLabel = line.querySelector('label[for^="insumo-"]');
      const quantityLabel = line.querySelector('label[for^="cantidad-"]');
      select.id = "insumo-" + index;
      quantity.id = "cantidad-" + index;
      selectLabel.htmlFor = select.id;
      selectLabel.textContent = "Insumo " + (index + 1);
      quantityLabel.htmlFor = quantity.id;
    });
    updateControls();
    updateAllInfo();
  }

  function createLine(index) {
    const html = template.innerHTML
      .replaceAll("__INDEX__", String(index))
      .replaceAll("__NUMBER__", String(index + 1));
    const wrapper = document.createElement("div");
    wrapper.innerHTML = html.trim();
    return wrapper.firstElementChild;
  }

  list.addEventListener("change", event => {
    if (event.target.matches('select[name="insumoId"]')) updateInfo(event.target.closest("[data-quote-line]"));
  });

  addButton.addEventListener("click", () => {
    const total = list.querySelectorAll("[data-quote-line]").length;
    if (total >= maxLines) return;
    list.appendChild(createLine(total));
    renumber();
    list.lastElementChild?.querySelector("select")?.focus();
  });

  list.addEventListener("click", event => {
    const duplicateButton = event.target.closest(".quote-line-duplicate");
    if (duplicateButton) {
      const total = list.querySelectorAll("[data-quote-line]").length;
      if (total >= maxLines) return;
      const source = duplicateButton.closest("[data-quote-line]");
      const copy = source.cloneNode(true);
      source.after(copy);
      renumber();
      copy.querySelector("select")?.focus();
      return;
    }

    const removeButton = event.target.closest(".quote-line-remove");
    if (!removeButton) return;
    const line = removeButton.closest("[data-quote-line]");
    const rows = list.querySelectorAll("[data-quote-line]");
    if (rows.length === 1) {
      line.querySelector('select[name="insumoId"]').selectedIndex = 0;
      line.querySelector('input[name="cantidad"]').value = "";
      updateInfo(line);
    } else {
      line.remove();
    }
    renumber();
  });

  resetButton.addEventListener("click", () => {
    const rows = [...list.querySelectorAll("[data-quote-line]")];
    rows.slice(1).forEach(row => row.remove());
    const first = list.querySelector("[data-quote-line]");
    if (first) {
      first.querySelector("select").selectedIndex = 0;
      first.querySelector('input[name="cantidad"]').value = "";
      updateInfo(first);
    }
    renumber();
  });

  renumber();
})();