(() => {
  const resetOrdersForm = document.querySelector("#ajustes-reset-orders form");
  const resetOpenButton = document.getElementById("ajustes-reset-open");
  const resetModal = document.getElementById("ajustes-reset-modal");
  const resetConfirmButton = document.getElementById("ajustes-reset-confirm");
  if (resetOrdersForm && resetOpenButton && resetModal && resetConfirmButton) {
    const passwordInput = document.getElementById("ajustes-reset-password");
    const feedback = document.getElementById("ajustes-reset-feedback");
    const csrfToken = resetOrdersForm.querySelector('[name="_csrf"]')?.value || "";
    const closeResetModal = () => {
      if (resetConfirmButton.disabled) return;
      resetModal.hidden = true;
      document.body.classList.remove("delete-confirm-open");
      passwordInput.value = "";
      feedback.hidden = true;
      feedback.textContent = "";
      resetOpenButton.focus();
    };
    const openResetModal = () => {
      resetModal.hidden = false;
      document.body.classList.add("delete-confirm-open");
      feedback.hidden = true;
      feedback.textContent = "";
      passwordInput.value = "";
      window.setTimeout(() => passwordInput.focus(), 30);
    };
    resetOpenButton.addEventListener("click", openResetModal);
    resetModal.querySelectorAll("[data-reset-modal-close]").forEach(button => button.addEventListener("click", closeResetModal));
    const submitReset = async () => {
      const password = passwordInput.value;
      if (!password) {
        feedback.textContent = "Ingresá tu contraseña para continuar.";
        feedback.hidden = false;
        passwordInput.focus();
        return;
      }
      resetConfirmButton.disabled = true;
      resetConfirmButton.textContent = "Verificando…";
      feedback.hidden = true;
      try {
        const body = new URLSearchParams({ _csrf: csrfToken, password });
        const response = await fetch(resetOrdersForm.action, {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "X-Requested-With": "XMLHttpRequest",
            "Accept": "application/json",
            "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"
          },
          body
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || result.ok !== true) {
          throw new Error(result.message || "No se pudo confirmar el reinicio. No se modificaron los pedidos.");
        }
        resetConfirmButton.textContent = "Reinicio completado";
        window.location.reload();
      } catch (error) {
        feedback.textContent = error.message || "No se pudo completar la operación.";
        feedback.hidden = false;
        resetConfirmButton.disabled = false;
        resetConfirmButton.textContent = "Sí, reiniciar pedidos";
        passwordInput.focus();
        passwordInput.select();
      }
    };
    resetConfirmButton.addEventListener("click", submitReset);
    passwordInput.addEventListener("keydown", event => {
      if (event.key === "Enter") {
        event.preventDefault();
        submitReset();
      }
    });
    resetModal.addEventListener("keydown", event => {
      if (event.key === "Escape") closeResetModal();
    });
    resetModal.addEventListener("click", event => {
      if (event.target === resetModal) closeResetModal();
    });
  }

  const form = document.getElementById("vinyl-colors-form");
  if (!form) return;
  const nameInput = document.getElementById("vinyl-color-name");
  const hexInput = document.getElementById("vinyl-color-hex");
  const addButton = document.getElementById("vinyl-color-add");
  const list = document.getElementById("vinyl-colors-list");
  const hidden = document.getElementById("vinyl-colors-json");
  const empty = document.getElementById("vinyl-colors-empty");
  const saveStatus = document.getElementById("vinyl-colors-save-status");
  const csrfToken = form.querySelector('[name="_csrf"]').value;
  let saveTimer = null;
  let saveVersion = 0;
  let savedVersion = 0;
  let saving = false;
  const setSaveStatus = (message, state = "") => {
    if (!saveStatus) return;
    saveStatus.textContent = message;
    saveStatus.dataset.state = state;
  };
  const saveNow = async () => {
    if (saving || savedVersion === saveVersion) return;
    saving = true;
    const version = saveVersion;
    const payload = hidden.value;
    setSaveStatus("Guardando…", "saving");
    try {
      const body = new URLSearchParams({ _csrf: csrfToken, coloresJson: payload });
      const response = await fetch(form.action, {
        method: "POST",
        credentials: "same-origin",
        headers: { "X-Requested-With": "XMLHttpRequest", "Accept": "application/json", "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
        body
      });
      const responseText = await response.text();
      let result = {};
      try { result = JSON.parse(responseText); }
      catch { throw new Error(response.status === 403 ? "La sesión de seguridad venció. Recargá la página e intentá nuevamente." : "El servidor no devolvió una respuesta válida (HTTP " + response.status + ")."); }
      if (!response.ok || result.ok !== true) throw new Error(result.message || "No se pudieron guardar los cambios (HTTP " + response.status + ").");
      savedVersion = version;
      setSaveStatus("Guardado automáticamente", "saved");
    } catch (error) {
      console.error("[Catálogo de colores] Error de autoguardado:", error);
      setSaveStatus(error.message || "Error al guardar. Se reintentará al modificar.", "error");
    } finally {
      saving = false;
      if (savedVersion !== saveVersion) {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(saveNow, 250);
      }
    }
  };
  const scheduleSave = () => {
    saveVersion++;
    setSaveStatus("Cambios pendientes…", "pending");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 300);
  };
  let data = {};
  try { data = JSON.parse(hidden.dataset.initial || "{}"); } catch {}
  let colors = Array.isArray(data) ? data : (data.colores || []);
  let categories = Array.isArray(data.categorias) ? data.categorias : [];
  const vinylSupplies = Array.isArray(data.insumos) ? data.insumos : [];
  const supplyGroupKey = id => "__insumo_" + String(id);
  const clean = value => value.trim().replace(/\s+/g, " ");
  const isUnnamed = value => value.startsWith("__grupo_vacio_");
  const displayGroup = value => isUnnamed(value) ? "Sin nombre" : value;
  const createUnnamedGroup = () => "__grupo_vacio_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const groupModal = document.getElementById("ajustes-group-modal");
  const groupModalTitle = document.getElementById("ajustes-group-modal-title");
  const groupModalDescription = document.getElementById("ajustes-group-modal-description");
  const groupModalField = document.getElementById("ajustes-group-modal-field");
  const groupModalInput = document.getElementById("ajustes-group-modal-input");
  const groupModalSubmit = document.getElementById("ajustes-group-modal-submit");
  const groupModalIcon = document.getElementById("ajustes-group-modal-icon");
  let groupModalAction = null;
  const closeGroupModal = () => {
    groupModal.hidden = true;
    document.body.classList.remove("delete-confirm-open");
    groupModalAction = null;
  };
  const openGroupModal = ({ title, description, inputValue = "", showInput = false, confirmLabel = "Guardar", danger = false, icon = "✎", onConfirm }) => {
    groupModalTitle.textContent = title;
    groupModalDescription.textContent = description;
    groupModalField.hidden = !showInput;
    groupModalInput.value = inputValue;
    groupModalSubmit.textContent = confirmLabel;
    groupModalSubmit.classList.toggle("delete-confirm-submit", danger);
    groupModalSubmit.classList.toggle("ajustes-group-modal-save", !danger);
    groupModalIcon.textContent = icon;
    groupModalIcon.classList.toggle("is-danger", danger);
    groupModalAction = onConfirm;
    groupModal.hidden = false;
    document.body.classList.add("delete-confirm-open");
    if (showInput) { groupModalInput.focus(); groupModalInput.select(); }
    else groupModalSubmit.focus();
  };
  groupModal.querySelectorAll("[data-group-modal-close]").forEach(button => button.addEventListener("click", closeGroupModal));
  groupModalSubmit.addEventListener("click", () => {
    if (!groupModalAction) return;
    if (groupModalField.hidden) { const action = groupModalAction; closeGroupModal(); action(); return; }
    const value = clean(groupModalInput.value);
    if (!value) { groupModalInput.focus(); return; }
    const action = groupModalAction;
    closeGroupModal();
    action(value);
  });
  groupModalInput.addEventListener("keydown", event => {
    if (event.key === "Enter") { event.preventDefault(); groupModalSubmit.click(); }
    if (event.key === "Escape") closeGroupModal();
  });
  groupModal.addEventListener("keydown", event => { if (event.key === "Escape") closeGroupModal(); });
  let draggedColorIndex = null;
  // El render inicial solo dibuja; los cambios explícitos solicitan el autoguardado.
  const sync = () => {
    hidden.value = JSON.stringify({ colores: colors, categorias: categories });
    empty.hidden = colors.length > 0;
    scheduleSave();
  };
  const render = (save = false) => {
    list.replaceChildren();
    const usedSupplyGroups = [...new Set(colors.map(color => String(color.categoria || "")).filter(name => name.startsWith("__insumo_")))];
    const groups = [...usedSupplyGroups, ...categories, ""];
    groups.forEach(groupName => {
      const groupColors = colors.map((color, index) => ({ color, index }))
        .filter(item => (item.color.categoria || "") === groupName);
      if (!groupColors.length && groupName === "") return;
      const isSupplyGroup = groupName.startsWith("__insumo_");
      const supply = isSupplyGroup ? vinylSupplies.find(item => supplyGroupKey(item._id) === groupName) : null;
      const section = document.createElement("section");
      section.className = "ajustes-color-group";
      section.dataset.group = groupName;
      const heading = document.createElement("div");
      heading.className = "ajustes-color-group-heading";
      const title = document.createElement("strong");
      title.textContent = isSupplyGroup ? (supply ? supply.nombre : "Insumo no disponible") : groupName ? displayGroup(groupName) : "Sin grupo";
      if (groupName && isUnnamed(groupName)) title.classList.add("is-unnamed-group");
      const count = document.createElement("small");
      count.textContent = groupColors.length + (isSupplyGroup ? (groupColors.length === 1 ? " variante" : " variantes") : (groupColors.length === 1 ? " color" : " colores"));
      heading.append(title, count);
      heading.classList.add("ajustes-color-group-toggle");
      heading.tabIndex = 0;
      heading.setAttribute("role", "button");
      heading.setAttribute("aria-expanded", "false");
      heading.setAttribute("aria-label", "Mostrar variantes de " + title.textContent);
      const toggleGroup = () => {
        const expanded = section.classList.toggle("is-expanded");
        heading.setAttribute("aria-expanded", String(expanded));
      };
      heading.addEventListener("click", event => {
        if (event.target.closest("button")) return;
        toggleGroup();
      });
      heading.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggleGroup(); }
      });
      section.addEventListener("dragover", event => { event.preventDefault(); section.classList.add("is-drop-target"); });
      section.addEventListener("dragleave", event => { if (!section.contains(event.relatedTarget)) section.classList.remove("is-drop-target"); });
      section.addEventListener("drop", event => { event.preventDefault(); section.classList.remove("is-drop-target"); if (draggedColorIndex === null || !colors[draggedColorIndex]) return; colors[draggedColorIndex].categoria = groupName; draggedColorIndex = null; render(true); });
      if (groupName && !isSupplyGroup) {
        const actions = document.createElement("div");
        actions.className = "ajustes-color-group-actions";
        const makeAction = (icon, label, action, className = "") => {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "secondary-button ajustes-group-icon-button " + className;
          button.innerHTML = icon;
          button.title = label;
          button.setAttribute("aria-label", label);
          button.addEventListener("click", action);
          actions.append(button);
        };
        const renameGroup = () => openGroupModal({
          title: isUnnamed(groupName) ? "Nombrar grupo" : "Cambiar nombre",
          description: "Elegí el nombre que tendrá este grupo. Los colores asignados se conservarán.",
          inputValue: displayGroup(groupName),
          showInput: true,
          confirmLabel: "Guardar nombre",
          onConfirm: nextName => {
            if (nextName.length > 40) return window.alert("El nombre no puede superar los 40 caracteres.");
            if (categories.some(item => item !== groupName && !isUnnamed(item) && item.toLocaleLowerCase("es") === nextName.toLocaleLowerCase("es"))) return window.alert("Ya existe un grupo con ese nombre.");
            categories = categories.map(item => item === groupName ? nextName : item);
            colors.forEach(color => { if ((color.categoria || "") === groupName) color.categoria = nextName; });
            render(true);
          }
        });
        makeAction('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>', "Cambiar nombre", renameGroup);
        makeAction('<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>', "Duplicar grupo", () => {
          if (categories.length >= 30 || colors.length + groupColors.length > 100) return window.alert("No hay espacio suficiente para duplicar este grupo.");
          let copyName = (displayGroup(groupName) || "Grupo") + " (copia)", suffix = 2;
          while (categories.some(item => item.toLocaleLowerCase("es") === copyName.toLocaleLowerCase("es"))) copyName = groupName + " (copia " + suffix++ + ")";
          if (copyName.length > 40) copyName = ("Copia " + groupName).slice(0, 40);
          if (categories.some(item => item.toLocaleLowerCase("es") === copyName.toLocaleLowerCase("es"))) return;
          categories.push(copyName);
          colors.push(...groupColors.map(({ color }) => ({ ...color, categoria: copyName })));
          categories.sort((a, b) => a.localeCompare(b, "es"));
          render(true);
        });
        makeAction('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/></svg>', "Eliminar grupo", () => openGroupModal({
          title: "Eliminar grupo",
          description: '¿Querés eliminar "' + displayGroup(groupName) + '"? Sus colores pasarán a "Sin grupo".',
          showInput: false,
          confirmLabel: "Eliminar grupo",
          danger: true,
          icon: "!",
          onConfirm: () => {
            categories = categories.filter(item => item !== groupName);
            colors.forEach(color => { if ((color.categoria || "") === groupName) color.categoria = ""; });
            render(true);
          }
        }), "planner-schedule-delete");
        heading.append(actions);
      }
      const preview = document.createElement("div");
      preview.className = "ajustes-color-group-preview";
      groupColors.slice(0, 7).forEach(({ color }) => {
        const dot = document.createElement("span");
        dot.className = "ajustes-color-group-preview-swatch";
        dot.style.setProperty("--swatch-color", color.hex);
        dot.title = color.nombre;
        preview.append(dot);
      });
      if (groupColors.length > 7) {
        const more = document.createElement("span");
        more.className = "ajustes-color-group-preview-more";
        more.textContent = "+" + (groupColors.length - 7);
        preview.append(more);
      }
      const items = document.createElement("div");
      items.className = "ajustes-color-group-items";
      groupColors.forEach(({ color, index }) => {
        const item = document.createElement("div");
        item.className = "ajustes-color-item";
        item.draggable = true;
        item.addEventListener("dragstart", event => { draggedColorIndex = index; item.classList.add("is-dragging"); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", String(index)); });
        item.addEventListener("dragend", () => { draggedColorIndex = null; item.classList.remove("is-dragging"); list.querySelectorAll(".is-drop-target").forEach(target => target.classList.remove("is-drop-target")); });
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
        remove.addEventListener("click", () => { colors.splice(index, 1); render(true); });
        item.append(swatch, name, hex, remove);
        items.append(item);
      });
      section.append(heading, preview, items);
      list.append(section);
    });
    if (save) sync();
  };
  document.getElementById("vinyl-group-create").addEventListener("click", () => { if (categories.length >= 30) return window.alert("Alcanzaste el máximo de 30 grupos."); categories.push(createUnnamedGroup()); render(true); });
  addButton.addEventListener("click", () => {
    const nombre = clean(nameInput.value), categoria = "", hex = hexInput.value.toUpperCase();
    if (!nombre) return nameInput.focus();
    if (colors.length >= 100 || colors.some(color => color.nombre.toLocaleLowerCase("es") === nombre.toLocaleLowerCase("es") && (color.categoria || "") === categoria)) return nameInput.focus();
    colors.push({ nombre, categoria, hex });
    nameInput.value = "";
    render(true);
    nameInput.focus();
  });
  nameInput.addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); addButton.click(); } });
  const sourceSelect = document.getElementById("vinyl-color-source");
  const scrapeButton = document.getElementById("vinyl-color-scrape");
  const scrapeStatus = document.getElementById("vinyl-color-scrape-status");
  const scrapeResults = document.getElementById("vinyl-color-scrape-results");
  const importButton = document.getElementById("vinyl-color-import");
  let scrapedColors = [];
  let scrapedVariantType = "Color";
  const setScrapeStatus = (message, state = "") => {
    if (!scrapeStatus) return;
    scrapeStatus.textContent = message;
    scrapeStatus.dataset.state = state;
  };
  const renderScrapeResults = () => {
    scrapeResults.replaceChildren();
    const title = document.createElement("div");
    title.className = "ajustes-color-scrape-summary";
    const available = scrapedColors.filter(color => !colors.some(existing => existing.nombre.toLocaleLowerCase("es") === color.nombre.toLocaleLowerCase("es")));
    title.textContent = scrapedColors.length + " " + (scrapedVariantType === "Modelo" ? "modelos" : "colores") + " detectados · " + available.length + " nuevos";
    scrapeResults.append(title);
    scrapedColors.forEach((color, index) => {
      const row = document.createElement("label");
      row.className = "ajustes-color-scrape-item";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = !colors.some(existing => existing.nombre.toLocaleLowerCase("es") === color.nombre.toLocaleLowerCase("es"));
      checkbox.disabled = !checkbox.checked;
      checkbox.dataset.scrapedIndex = String(index);
      const swatch = document.createElement("input");
      swatch.type = "color";
      swatch.value = color.hex || "#B8B8B8";
      swatch.className = "ajustes-color-scrape-swatch";
      swatch.title = "Ajustar muestra de color";
      if (scrapedVariantType === "Modelo") swatch.hidden = true;
      swatch.addEventListener("click", event => event.stopPropagation());
      swatch.addEventListener("change", () => { color.hex = swatch.value.toUpperCase(); });
      const name = document.createElement("span");
      name.className = "ajustes-color-scrape-name";
      name.textContent = color.nombre;
      const state = document.createElement("small");
      state.textContent = checkbox.disabled ? "Ya existe" : "Nuevo";
      row.append(checkbox, swatch, name, state);
      scrapeResults.append(row);
    });
    scrapeResults.hidden = false;
    importButton.hidden = available.length === 0;
    importButton.textContent = "Importar seleccionados";
  };
  if (scrapeButton) scrapeButton.addEventListener("click", async () => {
    const insumoId = sourceSelect.value;
    if (!insumoId) { sourceSelect.focus(); setScrapeStatus("Seleccioná un insumo VINILO.", "error"); return; }
    const option = sourceSelect.selectedOptions[0];
    if (!option.dataset.url) { setScrapeStatus("Este insumo no tiene una URL de producto cargada. Editalo en Insumos y agregá el enlace del proveedor.", "error"); return; }
    scrapeButton.disabled = true;
    importButton.hidden = true;
    scrapeResults.hidden = true;
    setScrapeStatus("Consultando la página del proveedor…", "loading");
    try {
      const body = new URLSearchParams({ _csrf: csrfToken, insumoId });
      const response = await fetch("/ajustes/colores/extraer", {
        method: "POST", credentials: "same-origin",
        headers: { "X-Requested-With": "XMLHttpRequest", "Accept": "application/json", "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
        body
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.ok !== true) throw new Error(result.message || "No se pudieron detectar los colores.");
      scrapedColors = Array.isArray(result.colores) ? result.colores : [];
      scrapedVariantType = result.tipo === "Modelo" ? "Modelo" : "Color";
      if (!scrapedColors.length) throw new Error("El proveedor no devolvió variantes de color.");
      renderScrapeResults();
      const newCount = scrapedColors.filter(color => !colors.some(existing => existing.nombre.toLocaleLowerCase("es") === color.nombre.toLocaleLowerCase("es"))).length;
      setScrapeStatus("Se encontraron " + scrapedColors.length + " " + (scrapedVariantType === "Modelo" ? "modelos" : "colores") + " en " + (result.insumo || "el producto") + ". Revisá las opciones y elegí cuáles importar.", "success");
      if (!newCount) setScrapeStatus("Se detectaron variantes, pero todas ya están en tu catálogo.", "success");
    } catch (error) {
      setScrapeStatus(error.message || "No se pudo consultar el proveedor.", "error");
    } finally {
      scrapeButton.disabled = false;
    }
  });
  if (importButton) importButton.addEventListener("click", () => {
    const selected = [...scrapeResults.querySelectorAll('input[type="checkbox"]:checked')];
    let added = 0;
    selected.forEach(input => {
      const color = scrapedColors[Number(input.dataset.scrapedIndex)];
      if (!color || colors.length >= 100 || colors.some(existing => existing.nombre.toLocaleLowerCase("es") === color.nombre.toLocaleLowerCase("es"))) return;
      colors.push({ nombre: clean(color.nombre), categoria: "", hex: String(color.hex || "#B8B8B8").toUpperCase() });
      added++;
    });
    if (!added) { setScrapeStatus("No hay " + (scrapedVariantType === "Modelo" ? "modelos" : "colores") + " nuevos seleccionados para importar.", "error"); return; }
    render(true);
    renderScrapeResults();
    setScrapeStatus(added + (added === 1 ? (scrapedVariantType === "Modelo" ? " modelo agregado" : " color agregado") : (scrapedVariantType === "Modelo" ? " modelos agregados" : " colores agregados")) + ". Se guardarán automáticamente.", "success");
  });
  form.addEventListener("submit", event => event.preventDefault());
  render();
})();