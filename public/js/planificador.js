(() => {
  const main = document.querySelector(".planner-main");
  if (!main) return;

  let loading = false;

  const scheduleList = document.querySelector("#planner-schedule-list");
  const workForm = document.querySelector("#planner-work-form");

  function updateScheduleIndexes() {
    if (!scheduleList) return;
    [...scheduleList.querySelectorAll("[data-schedule-row]")].forEach((row, index) => {
      row.dataset.index = String(index);
      const remove = row.querySelector('[data-schedule-action="remove"]');
      if (remove) remove.disabled = scheduleList.querySelectorAll("[data-schedule-row]").length === 1;
    });
  }

  function scheduleData() {
    return [...scheduleList.querySelectorAll("[data-schedule-row]")].map(row => ({
      dias: [...row.querySelectorAll("[data-schedule-day]:checked")].map(input => Number(input.value)),
      horaInicio: row.querySelector("[data-schedule-start]").value,
      horaFin: row.querySelector("[data-schedule-end]").value
    }));
  }

  if (scheduleList && workForm) {
    updateScheduleIndexes();
    scheduleList.addEventListener("click", (event) => {
      const button = event.target.closest("[data-schedule-action]");
      if (!button) return;
      const row = button.closest("[data-schedule-row]");
      const action = button.dataset.scheduleAction;

      if (action === "add" || action === "duplicate") {
        const source = action === "duplicate" ? row : scheduleList.querySelector("[data-schedule-row]");
        const clone = source.cloneNode(true);
        if (action === "duplicate") {
          const originalDays = [...source.querySelectorAll("[data-schedule-day]")];
          clone.querySelectorAll("[data-schedule-day]").forEach((input, index) => {
            input.checked = Boolean(originalDays[index]?.checked);
          });
          clone.querySelector("[data-schedule-start]").value = source.querySelector("[data-schedule-start]").value;
          clone.querySelector("[data-schedule-end]").value = source.querySelector("[data-schedule-end]").value;
        }
        if (action === "add") {
          clone.querySelectorAll("[data-schedule-day]").forEach(input => { input.checked = false; });
          clone.querySelector("[data-schedule-start]").value = "09:00";
          clone.querySelector("[data-schedule-end]").value = "18:00";
        }
        scheduleList.insertBefore(clone, action === "duplicate" ? row.nextSibling : null);
      } else if (action === "remove" && scheduleList.querySelectorAll("[data-schedule-row]").length > 1) {
        row.remove();
      }
      updateScheduleIndexes();
    });

    workForm.addEventListener("submit", (event) => {
      const schedules = scheduleData();
      if (!schedules.length || schedules.some(item => !item.dias.length)) {
        event.preventDefault();
        if (typeof window.showToast === "function") window.showToast("Cada rango debe tener al menos un día seleccionado.", "error");
        return;
      }
      workForm.querySelector("#planner-schedules-json").value = JSON.stringify(schedules);
    });
  }


  function syncThreshold(root = document) {
    const mode = root.querySelector("#planner-threshold-mode");
    const threshold = root.querySelector("#planner-order-threshold");
    if (!mode || !threshold) return;
    const manual = mode.value === "manual";
    threshold.disabled = !manual;
    threshold.closest(".field-group")?.classList.toggle("is-disabled", !manual);
  }

  function showPageToast(documentPage) {
    const incoming = documentPage.querySelector("[data-toast-stack] .toast-notification");
    if (!incoming || typeof window.showToast !== "function") return;
    const message = incoming.querySelector(".toast-message")?.textContent?.trim();
    if (!message) return;
    window.showToast(message, incoming.classList.contains("toast-error") ? "error" : "success");
  }

  async function loadWeek(url, options = {}) {
    if (loading) return;
    loading = true;
    main.setAttribute("aria-busy", "true");

    try {
      const response = await fetch(url, {
        method: "GET",
        credentials: "same-origin",
        headers: { "Accept": "text/html", "X-Requested-With": "XMLHttpRequest" }
      });
      if (!response.ok) throw new Error("No se pudo cargar la semana.");
      const html = await response.text();
      const nextPage = new DOMParser().parseFromString(html, "text/html");
      const nextWeek = nextPage.querySelector(".planner-week-panel");
      const nextLower = nextPage.querySelector(".planner-lower-grid");
      const currentWeek = main.querySelector(".planner-week-panel");
      const currentLower = main.querySelector(".planner-lower-grid");

      if (!nextWeek || !nextLower || !currentWeek || !currentLower) {
        throw new Error("La respuesta no contiene la agenda esperada.");
      }

      currentWeek.replaceWith(nextWeek);
      currentLower.replaceWith(nextLower);
      document.title = nextPage.title || document.title;

      if (options.updateHistory !== false) {
        history.pushState({ planner: true }, "", url);
      }

      showPageToast(nextPage);
      syncThreshold(main);
    } catch (error) {
      // Si la navegación parcial falla, se conserva la navegación tradicional.
      if (options.fallback !== false) window.location.assign(url);
      else if (typeof window.showToast === "function") window.showToast(error.message, "error");
    } finally {
      loading = false;
      main.removeAttribute("aria-busy");
    }
  }

  document.addEventListener("click", (event) => {
    const link = event.target.closest(".planner-week-navigation a, .planner-today-button");
    if (!link || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
        link.target || link.hasAttribute("download")) return;

    const url = new URL(link.href, window.location.href);
    if (url.origin !== window.location.origin || url.pathname !== "/planificador") return;
    event.preventDefault();
    loadWeek(url.href);
  });

  let savingSettings = false;

  document.addEventListener("submit", async (event) => {
    const form = event.target.closest(".planner-settings-form");
    if (!form) return;
    event.preventDefault();
    if (savingSettings) return;

    savingSettings = true;
    const submitButton = form.querySelector('button[type="submit"]');
    const originalLabel = submitButton?.textContent;
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = "Guardando...";
    }
    main.setAttribute("aria-busy", "true");

    try {
      const response = await fetch(form.action, {
        method: "POST",
        body: new URLSearchParams(new FormData(form)),
        credentials: "same-origin",
        headers: { "Accept": "text/html", "X-Requested-With": "XMLHttpRequest" }
      });
      const contentType = response.headers.get("content-type") || "";
      if (!response.ok) {
        let message = "No se pudo guardar la planificación.";
        if (contentType.includes("application/json")) {
          const result = await response.json();
          if (result.message) message = result.message;
        } else {
          const errorHtml = await response.text();
          const errorPage = new DOMParser().parseFromString(errorHtml, "text/html");
          const serverMessage = errorPage.querySelector("[data-toast-stack] .toast-message")?.textContent?.trim();
          const pageTitle = errorPage.querySelector("title")?.textContent?.trim();
          message = serverMessage || (pageTitle ? pageTitle + " (HTTP " + response.status + ")" : "Error del servidor (HTTP " + response.status + ").");
        }
        if (!message || message === "No se pudo guardar la planificación.") message += " (HTTP " + response.status + ")";
        throw new Error(message);
      }
      const result = contentType.includes("application/json") ? await response.json() : null;
      if (result && result.ok === false) throw new Error(result.message || "No se pudo guardar la planificación.");

      const refreshResponse = await fetch("/planificador", {
        method: "GET",
        credentials: "same-origin",
        headers: { "Accept": "text/html", "X-Requested-With": "XMLHttpRequest" }
      });
      if (!refreshResponse.ok) throw new Error("La planificación se guardó, pero no se pudo actualizar la agenda.");
      const html = await refreshResponse.text();
      const nextPage = new DOMParser().parseFromString(html, "text/html");
      const nextWeek = nextPage.querySelector(".planner-week-panel");
      const nextLower = nextPage.querySelector(".planner-lower-grid");
      const currentWeek = main.querySelector(".planner-week-panel");
      const currentLower = main.querySelector(".planner-lower-grid");

      if (!nextWeek || !nextLower || !currentWeek || !currentLower) {
        throw new Error("No se pudo actualizar la planificación. Recargá la página e intentá nuevamente.");
      }

      currentWeek.replaceWith(nextWeek);
      currentLower.replaceWith(nextLower);
      showPageToast(nextPage);
      syncThreshold(main);
    } catch (error) {
      if (typeof window.showToast === "function") window.showToast(error.message || "Ocurrió un error al guardar.", "error");
    } finally {
      savingSettings = false;
      main.removeAttribute("aria-busy");
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = originalLabel;
      }
    }
  });

  document.addEventListener("change", (event) => {
    if (event.target.matches("#planner-threshold-mode")) syncThreshold(main);
    if (event.target.matches('.planner-purchase-days input[name="diasCompra"]')) {
      const group = event.target.closest(".planner-purchase-days");
      const anySelected = group?.querySelector('input[name="diasCompra"]:checked');
      const status = group?.querySelector(".planner-purchase-days-status");
      if (status) status.hidden = Boolean(anySelected);
    }
  });

  document.addEventListener("submit", (event) => {
    const form = event.target.closest("[data-confirm-purchase]");
    if (!form) return;
    if (!window.confirm("¿Registrar que realizaste una compra a proveedores? El contador de pedidos volverá a empezar.")) {
      event.preventDefault();
    }
  });

  window.addEventListener("popstate", () => {
    loadWeek(window.location.href, { updateHistory: false, fallback: false });
  });

  syncThreshold(main);
})();