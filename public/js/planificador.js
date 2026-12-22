(() => {
  const main = document.querySelector(".planner-main");
  if (!main) return;

  let loading = false;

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

  document.addEventListener("change", (event) => {
    if (event.target.matches("#planner-threshold-mode")) syncThreshold(main);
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