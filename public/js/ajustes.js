(() => {
  const form = document.getElementById("vinyl-colors-form");
  if (!form) return;
  const nameInput = document.getElementById("vinyl-color-name");
  const hexInput = document.getElementById("vinyl-color-hex");
  const categorySelect = document.getElementById("vinyl-color-category");
  const categoryInput = document.getElementById("vinyl-category-name");
  const categoryAdd = document.getElementById("vinyl-category-add");
  const addButton = document.getElementById("vinyl-color-add");
  const list = document.getElementById("vinyl-colors-list");
  const hidden = document.getElementById("vinyl-colors-json");
  const empty = document.getElementById("vinyl-colors-empty");
  let data = {};
  try { data = JSON.parse(hidden.dataset.initial || "{}"); } catch {}
  let colors = Array.isArray(data) ? data : (data.colores || []);
  let categories = Array.isArray(data.categorias) ? data.categorias : [];
  const clean = value => value.trim().replace(/\s+/g, " ");
  const sync = () => { hidden.value = JSON.stringify({ colores: colors, categorias }); empty.hidden = colors.length > 0; };
  const renderCategories = () => {
    const selected = categorySelect.value;
    categorySelect.replaceChildren(new Option("Sin categoría", ""));
    categories.forEach(category => categorySelect.add(new Option(category, category)));
    if (categories.includes(selected)) categorySelect.value = selected;
  };
  const render = () => {
    list.replaceChildren();
    const groups = [...categories, ""];
    groups.forEach(groupName => {
      const groupColors = colors.map((color, index) => ({ color, index }))
        .filter(item => (item.color.categoria || "") === groupName);
      if (!groupColors.length && groupName === "") return;
      const section = document.createElement("section");
      section.className = "ajustes-color-group";
      section.dataset.group = groupName;
      const heading = document.createElement("div");
      heading.className = "ajustes-color-group-heading";
      const title = document.createElement("strong");
      title.textContent = groupName || "Sin grupo";
      const count = document.createElement("small");
      count.textContent = groupColors.length + (groupColors.length === 1 ? " color" : " colores");
      heading.append(title, count);
      if (groupName) {
        const actions = document.createElement("div");
        actions.className = "ajustes-color-group-actions";
        const makeAction = (label, action, className = "") => {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "secondary-button " + className;
          button.textContent = label;
          button.addEventListener("click", action);
          actions.append(button);
        };
        makeAction("Duplicar", () => {
          if (categories.length >= 30 || colors.length + groupColors.length > 100) return window.alert("No hay espacio suficiente para duplicar este grupo.");
          let copyName = groupName + " (copia)", suffix = 2;
          while (categories.some(item => item.toLocaleLowerCase("es") === copyName.toLocaleLowerCase("es"))) copyName = groupName + " (copia " + suffix++ + ")";
          if (copyName.length > 40) copyName = ("Copia " + groupName).slice(0, 40);
          if (categories.some(item => item.toLocaleLowerCase("es") === copyName.toLocaleLowerCase("es"))) return;
          categories.push(copyName);
          colors.push(...groupColors.map(({ color }) => ({ ...color, categoria: copyName })));
          categories.sort((a, b) => a.localeCompare(b, "es"));
          renderCategories(); render();
        });
        makeAction("Editar nombre", () => {
          const nextName = clean(window.prompt("Nuevo nombre para el grupo:", groupName) || "");
          if (!nextName || nextName === groupName) return;
          if (categories.some(item => item.toLocaleLowerCase("es") === nextName.toLocaleLowerCase("es"))) return window.alert("Ya existe un grupo con ese nombre.");
          if (nextName.length > 40) return window.alert("El nombre no puede superar los 40 caracteres.");
          categories = categories.map(item => item === groupName ? nextName : item);
          colors.forEach(color => { if ((color.categoria || "") === groupName) color.categoria = nextName; });
          categories.sort((a, b) => a.localeCompare(b, "es"));
          renderCategories(); render();
        });
        makeAction("Eliminar", () => {
          if (!window.confirm('¿Eliminar el grupo "' + groupName + '"? Sus colores pasarán a "Sin grupo".')) return;
          categories = categories.filter(item => item !== groupName);
          colors.forEach(color => { if ((color.categoria || "") === groupName) color.categoria = ""; });
          renderCategories(); render();
        }, "planner-schedule-delete");
        heading.append(actions);
      }
      const items = document.createElement("div");
      items.className = "ajustes-color-group-items";
      groupColors.forEach(({ color, index }) => {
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
        items.append(item);
      });
      section.append(heading, items);
      list.append(section);
    });
    sync();
  };
  categoryAdd.addEventListener("click", () => {
    const name = clean(categoryInput.value);
    if (!name || categories.length >= 30 || categories.some(item => item.toLocaleLowerCase("es") === name.toLocaleLowerCase("es"))) return categoryInput.focus();
    categories.push(name);
    categories.sort((a, b) => a.localeCompare(b, "es"));
    categoryInput.value = "";
    renderCategories();
    categorySelect.value = name;
    sync();
    categoryInput.focus();
  });
  categoryInput.addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); categoryAdd.click(); } });
  addButton.addEventListener("click", () => {
    const nombre = clean(nameInput.value), categoria = categorySelect.value, hex = hexInput.value.toUpperCase();
    if (!nombre) return nameInput.focus();
    if (colors.length >= 100 || colors.some(color => color.nombre.toLocaleLowerCase("es") === nombre.toLocaleLowerCase("es") && (color.categoria || "") === categoria)) return nameInput.focus();
    colors.push({ nombre, categoria, hex });
    nameInput.value = "";
    render();
    nameInput.focus();
  });
  nameInput.addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); addButton.click(); } });
  form.addEventListener("submit", sync);
  renderCategories();
  render();
})();