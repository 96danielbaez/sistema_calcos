(() => {
  const category = document.getElementById("categoria");
  if (!category) return;

  const unit = document.getElementById("unidad");
  const unitField = document.getElementById("unidad-field");
  const widthField = document.getElementById("ancho-cm-field");
  const widthInput = document.getElementById("anchoCm");
  const colorsField = document.getElementById("insumo-colors-field");
  const quantity = document.getElementById("cantidad");
  const total = document.getElementById("precioTotal");
  const preview = document.getElementById("precioUnitarioPreview");
  if (!unit || !unitField || !quantity || !total || !preview) return;

  const money = new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 2
  });

  function updateCategory(clearOtherUnit = false) {
    unit.disabled = false;
    unitField.hidden = false;
    if (colorsField) colorsField.hidden = category.value !== "VINILO";
    if (widthField && widthInput) {
      const isVinyl = category.value === "VINILO";
      widthField.hidden = !isVinyl;
      widthInput.disabled = !isVinyl;
      widthInput.required = isVinyl;
    }

    if (category.value === "VINILO") {
      unit.value = "metros";
      unit.readOnly = true;
      unit.placeholder = "";
      quantity.step = "any";
      quantity.min = "0.01";
    } else if (category.value === "ACCESORIO") {
      unit.value = "unidad";
      unit.readOnly = true;
      unit.placeholder = "";
      quantity.step = "1";
      quantity.min = "1";
    } else {
      unit.readOnly = false;
      if (clearOtherUnit) unit.value = "";
      unit.placeholder = "Ej. paquete, litro, caja";
      quantity.step = "any";
      quantity.min = "0.01";
    }
  }

  function updatePrice() {
    const q = Number(quantity.value);
    const p = Number(total.value);
    preview.value =
      quantity.value !== "" && total.value !== "" && q > 0 && p >= 0
        ? money.format(p / q)
        : "";
  }

  const scrapeUrl = document.getElementById("scrapeUrl");
  const scrapeButton = document.getElementById("applyScrape");
  const scrapeStatus = document.getElementById("scrapeStatus");
  const scrapeWidthField = document.getElementById("scrape-width-field");
  const scrapeWidth = document.getElementById("scrapeWidth");
  const nameInput = document.getElementById("nombre");
  const csrfInput = document.querySelector('input[name="_csrf"]');
  const providerSelect = document.getElementById("proveedor");
  const scrapeVariants = document.getElementById("scrapeVariants");
  const scrapedJson = document.getElementById("coloresDetectadosJson");
  let detectedVariants = [];
  let detectedVariantType = "Color";
  const syncDetectedVariants = () => {
    if (!scrapedJson) return;
    scrapedJson.value = JSON.stringify(detectedVariants.filter(item => item.selected).map(item => ({ nombre: item.nombre, hex: item.hex })));
    const count = detectedVariants.filter(item => item.selected).length;
    const summary = scrapeVariants?.querySelector(".insumos-scrape-variants-summary");
    if (summary) summary.textContent = count + " seleccionados de " + detectedVariants.length + " " + (detectedVariantType === "Modelo" ? "modelos" : "colores");
  };
  const clearDetectedVariants = () => {
    detectedVariants = [];
    if (scrapedJson) scrapedJson.value = "[]";
    if (scrapeVariants) { scrapeVariants.replaceChildren(); scrapeVariants.hidden = true; }
  };
  const renderDetectedVariants = (variants, type) => {
    if (!scrapeVariants) return;
    detectedVariantType = type === "Modelo" ? "Modelo" : "Color";
    detectedVariants = (Array.isArray(variants) ? variants : []).map(item => ({ nombre: String(item.nombre || ""), hex: String(item.hex || "#B8B8B8"), selected: true }));
    scrapeVariants.replaceChildren();
    if (!detectedVariants.length) {
      scrapeVariants.hidden = true;
      if (scrapedJson) scrapedJson.value = "[]";
      return;
    }
    const heading = document.createElement("div");
    heading.className = "insumos-scrape-variants-heading";
    const title = document.createElement("strong");
    title.textContent = detectedVariants.length + " " + (detectedVariantType === "Modelo" ? "modelos" : "colores") + " detectados";
    const summary = document.createElement("small");
    summary.className = "insumos-scrape-variants-summary";
    heading.append(title, summary);
    const list = document.createElement("div");
    list.className = "insumos-scrape-variants-list";
    detectedVariants.forEach((variant, index) => {
      const label = document.createElement("label");
      label.className = "insumos-scrape-variant";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = true;
      checkbox.addEventListener("change", () => {
        detectedVariants[index].selected = checkbox.checked;
        syncDetectedVariants();
      });
      const swatch = document.createElement("span");
      swatch.className = "insumo-color-swatch";
      swatch.style.setProperty("--swatch-color", variant.hex);
      if (detectedVariantType === "Modelo") swatch.hidden = true;
      const name = document.createElement("span");
      name.textContent = variant.nombre;
      label.append(checkbox, swatch, name);
      list.append(label);
    });
    scrapeVariants.append(heading, list);
    scrapeVariants.hidden = false;
    syncDetectedVariants();
  };


  if (scrapeButton && scrapeUrl && scrapeStatus && nameInput && csrfInput) {

    const detectProvider = (value) => {
      try {
        const parsed = new URL(String(value || "").trim());
        if (parsed.protocol !== "https:") return null;
        const host = parsed.hostname.toLowerCase();
        if (host === "insumospolgraf.com.ar") return "INSUMOS POLGRAF";
        if (host === "elea.com.ar" || host === "www.elea.com.ar") return "ELEA";
        if (host === "capta.com.ar" || host === "www.capta.com.ar") return "CAPTA";
      } catch {}
      return null;
    };

    const selectDetectedProvider = (value) => {
      const detected = detectProvider(value);
      if (!detected || !providerSelect) return;
      const option = Array.from(providerSelect.options).find((item) =>
        item.textContent.trim().toUpperCase().replace(/\s+/g, " ") === detected
      );
      if (option) providerSelect.value = option.value;
    };

    const isEleaProductUrl = (value) => {
      try {
        const parsed = new URL(String(value || "").trim());
        return parsed.protocol === "https:" &&
          ["elea.com.ar", "www.elea.com.ar"].includes(parsed.hostname.toLowerCase()) &&
          parsed.pathname.startsWith("/productos/");
      } catch {
        return false;
      }
    };

    const updateScrapeVariant = () => {
      const show = isEleaProductUrl(scrapeUrl.value);
      if (scrapeWidthField) {
        scrapeWidthField.hidden = !show;
        scrapeWidthField.style.display = show ? "" : "none";
      }
    };

    scrapeUrl.addEventListener("input", () => {
      clearDetectedVariants();
      updateScrapeVariant();
      selectDetectedProvider(scrapeUrl.value);
    });
    scrapeUrl.addEventListener("change", () => {
      clearDetectedVariants();
      updateScrapeVariant();
      selectDetectedProvider(scrapeUrl.value);
    });
    updateScrapeVariant();
    selectDetectedProvider(scrapeUrl.value);
    scrapeButton.addEventListener("click", async () => {
      const url = scrapeUrl.value.trim();
      updateScrapeVariant();
      selectDetectedProvider(url);
      if (!url) {
        scrapeStatus.textContent = "Pegá primero el enlace del producto.";
        scrapeStatus.dataset.state = "error";
        scrapeUrl.focus();
        return;
      }

      scrapeButton.disabled = true;
      scrapeButton.textContent = "Consultando...";
      scrapeStatus.textContent = "Consultando nombre, precio y variantes del proveedor...";
      scrapeStatus.dataset.state = "loading";

      try {
        const body = new URLSearchParams({ url, _csrf: csrfInput.value });
        if (scrapeWidth && isEleaProductUrl(url)) body.set("anchoCm", scrapeWidth.value);
        const response = await fetch("/insumos/extraer", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "No se pudo extraer el producto.");

        nameInput.value = result.nombre;
        if (result.proveedor && providerSelect) {
          const option = Array.from(providerSelect.options).find((item) =>
            item.textContent.trim().toLowerCase() === String(result.proveedor).trim().toLowerCase()
          );
          if (option) providerSelect.value = option.value;
        }
        if (result.anchoCm && widthInput) { category.value = "VINILO"; updateCategory(); widthInput.value = String(result.anchoCm); }
        total.value = result.precio.toFixed(2);
        updatePrice();
        renderDetectedVariants(result.variantes || [], result.tipoVariantes);
        const variantCount = (result.variantes || []).length;
        const variantText = variantCount ? " · " + variantCount + " " + (result.tipoVariantes === "Modelo" ? "modelos" : "colores") + " detectados para seleccionar" : " · este producto no publica variantes de color detectables";
        scrapeStatus.textContent = "Datos aplicados: " + result.nombre + (result.anchoCm ? " · " + result.anchoCm + " cm" : "") + " · " + money.format(result.precio) + variantText + ".";
        scrapeStatus.dataset.state = "success";
      } catch (error) {
        scrapeStatus.textContent = error.message || "No se pudo consultar el proveedor.";
        scrapeStatus.dataset.state = "error";
      } finally {
        scrapeButton.disabled = false;
        scrapeButton.textContent = "Aplicar scrap";
      }
    });
  }

  category.addEventListener("change", () => { updateCategory(true); if (category.value !== "VINILO") clearDetectedVariants(); });
  quantity.addEventListener("input", updatePrice);
  total.addEventListener("input", updatePrice);

  updateCategory();
  updatePrice();
})();
