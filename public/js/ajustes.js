(() => {
  const form = document.getElementById("vinyl-colors-form");
  if (!form) return;
  const nameInput = document.getElementById("vinyl-color-name");
  const hexInput = document.getElementById("vinyl-color-hex");
  const addButton = document.getElementById("vinyl-color-add");
  const list = document.getElementById("vinyl-colors-list");
  const hidden = document.getElementById("vinyl-colors-json");
  const empty = document.getElementById("vinyl-colors-empty");
  let colors = [];
  try { colors = JSON.parse(hidden.dataset.initial || "[]"); } catch { colors = []; }
  const sync = () => { hidden.value = JSON.stringify(colors); empty.hidden = colors.length > 0; };
  const render = () => {
    list.replaceChildren();
    colors.forEach((color, index) => {
      const item = document.createElement("div");
      item.className = "ajustes-color-item";
      const swatch = document.createElement("span");
      swatch.className = "ajustes-color-swatch";
      swatch.style.setProperty("--swatch-color", color.hex);
      const name = document.createElement("span");
      name.className = "ajustes-color-name";
      name.textContent = color.nombre;
      const hex = document.createElement("code");
      hex.textContent = color.hex;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "ajustes-color-remove";
      remove.textContent = "×";
      remove.setAttribute("aria-label", "Eliminar " + color.nombre);
      remove.addEventListener("click", () => { colors.splice(index, 1); render(); });
      item.append(swatch, name, hex, remove);
      list.append(item);
    });
    sync();
  };
  addButton.addEventListener("click", () => {
    const nombre = nameInput.value.trim().replace(/\s+/g, " ");
    const hex = hexInput.value.toUpperCase();
    if (!nombre) return nameInput.focus();
    if (colors.length >= 50 || colors.some(color => color.nombre.toLocaleLowerCase("es") === nombre.toLocaleLowerCase("es"))) return nameInput.focus();
    colors.push({ nombre, hex });
    nameInput.value = "";
    render();
    nameInput.focus();
  });
  nameInput.addEventListener("keydown", event => {
    if (event.key === "Enter") { event.preventDefault(); addButton.click(); }
  });
  form.addEventListener("submit", sync);
  render();
})();
