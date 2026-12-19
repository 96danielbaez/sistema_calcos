(() => {
  const list = document.getElementById("quote-lines");
  const template = document.getElementById("quote-line-template");
  const addButton = document.getElementById("add-quote-line");
  const resetButton = document.getElementById("reset-quote-lines");
  const count = document.getElementById("quote-line-count");
  if (!list || !template || !addButton || !resetButton || !count) return;

  const maxLines = 8;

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
  }

  function createLine(index) {
    const html = template.innerHTML
      .replaceAll("__INDEX__", String(index))
      .replaceAll("__NUMBER__", String(index + 1));
    const wrapper = document.createElement("div");
    wrapper.innerHTML = html.trim();
    return wrapper.firstElementChild;
  }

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
    }
    renumber();
  });

  renumber();
})();