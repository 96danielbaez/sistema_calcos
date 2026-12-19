(() => {
  const list = document.getElementById("quote-lines");
  const template = document.getElementById("quote-line-template");
  const addButton = document.getElementById("add-quote-line");
  const resetButton = document.getElementById("reset-quote-lines");
  const count = document.getElementById("quote-line-count");
  if (!list || !template || !addButton || !resetButton || !count) return;

  const maxLines = 8;
  const updateControls = () => {
    const total = list.querySelectorAll("[data-quote-line]").length;
    addButton.disabled = total >= maxLines;
    count.textContent = total + " de " + maxLines + " insumos";
  };

  addButton.addEventListener("click", () => {
    const total = list.querySelectorAll("[data-quote-line]").length;
    if (total >= maxLines) return;
    const index = total;
    const html = template.innerHTML
      .replaceAll("__INDEX__", String(index))
      .replaceAll("__NUMBER__", String(index + 1));
    list.insertAdjacentHTML("beforeend", html);
    updateControls();
    list.lastElementChild?.querySelector("select")?.focus();
  });

  list.addEventListener("click", (event) => {
    const removeButton = event.target.closest(".quote-line-remove");
    if (!removeButton) return;
    removeButton.closest("[data-quote-line]")?.remove();
    renumber();
  });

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
      line.classList.toggle("has-remove", index > 0);
      const remove = line.querySelector(".quote-line-remove");
      if (index === 0 && remove) remove.remove();
    });
    updateControls();
  }

  resetButton.addEventListener("click", () => {
    const rows = [...list.querySelectorAll("[data-quote-line]")];
    rows.slice(1).forEach(row => row.remove());
    const first = rows[0];
    if (first) {
      first.querySelector("select").selectedIndex = 0;
      first.querySelector('input[name="cantidad"]').value = "";
    }
    renumber();
  });

  updateControls();
})();
