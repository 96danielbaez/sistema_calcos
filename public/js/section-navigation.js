(() => {
  "use strict";

  if (window.__sistemaCalcosSectionNavigation) return;
  window.__sistemaCalcosSectionNavigation = true;

  const cache = new Map();
  const loadedScripts = new Set(
    [...document.querySelectorAll("script[src]")].map(script => new URL(script.src, location.href).pathname)
  );
  let currentKey = location.pathname + location.search;
  // Conservar también los scripts asociados a la página activa: la caché SPA
  // guarda el DOM, pero necesita esta lista para reactivar módulos ligados a
  // nodos que se reemplazaron (en especial los modales de Pedidos).
  let currentPageScripts = [...document.body.querySelectorAll("script")];
  let navigating = false;

  const pageKey = url => url.pathname + url.search;

  // Los cambios en pedidos afectan tanto el abastecimiento como la vista
  // de Pedidos. Invalidar ambas páginas evita mostrar datos antiguos al volver
  // a una sección mediante la navegación interna, sin recargar toda la web.
  function invalidateOrderRelatedPages() {
    for (const key of cache.keys()) {
      const url = new URL(key, location.origin);
      if (url.pathname === "/compras" || url.pathname === "/pedidos") cache.delete(key);
    }
  }

  document.addEventListener("orders:list-updated", invalidateOrderRelatedPages);
  window.addEventListener("orders:updated", invalidateOrderRelatedPages);
  window.addEventListener("orders:deleted", invalidateOrderRelatedPages);

  function captureCurrentPage() {
    const main = document.querySelector("main.dashboard-main");
    if (!main) return null;
    const styles = [...document.head.querySelectorAll("style:not([data-spa-navigation-style])")];
    styles.forEach(style => style.dataset.spaPageStyle = currentKey);
    return {
      main,
      footer: document.querySelector("footer.dashboard-footer"),
      toast: document.querySelector("[data-toast-stack]"),
      styles,
      title: document.title,
      scripts: currentPageScripts
    };
  }

  cache.set(currentKey, captureCurrentPage());

  function updateNavigation(url) {
    document.querySelectorAll("[data-sidebar-nav] a[href]").forEach(link => {
      const target = new URL(link.href, location.href);
      const active = target.pathname === url.pathname;
      link.classList.toggle("is-active", active);
      if (active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
  }

  function preparePage(doc, key) {
    const main = doc.querySelector("main.dashboard-main");
    if (!main) return null;
    const styles = [...doc.head.querySelectorAll("style")].map(style => {
      const copy = document.createElement("style");
      copy.textContent = style.textContent;
      copy.dataset.spaPageStyle = key;
      return copy;
    });
    return {
      main,
      footer: doc.querySelector("footer.dashboard-footer"),
      toast: doc.querySelector("[data-toast-stack]"),
      styles,
      title: doc.title,
      scripts: [...doc.body.querySelectorAll("script")]
    };
  }

  function showPage(page, url) {
    // Al cambiar de sección, liberar cualquier bloqueo de scroll de modales.
    document.body.classList.remove("new-order-modal-open");
    if (currentKey.split("?")[0] === "/compras") {
      document.body.classList.remove("purchase-ticket-open");
      const purchaseModal = document.querySelector("[data-purchase-ticket-modal]");
      if (purchaseModal) purchaseModal.hidden = true;
    }
    const oldMain = document.querySelector("main.dashboard-main");
    // La calculadora monta el modal de alta directamente en body. Al salir,
    // retirarlo evita que quede un modal huérfano y duplique IDs al entrar a Pedidos.
    if (oldMain && currentKey.split("?")[0] === "/calculadora" && pageKey(url).split("?")[0] !== "/calculadora") {
      // Los tres modales de Pedidos se importan al body desde la calculadora.
      // Si quedan fuera de main, al entrar en /pedidos pueden ocultar las instancias
      // nuevas y hacer que pedidos-modal.js inicialice los nodos equivocados.
      ["#new-order-modal", "#edit-order-modal", "#order-ticket-modal"].forEach(selector => {
        document.querySelectorAll(selector).forEach(modal => {
          if (!oldMain.contains(modal)) modal.remove();
        });
      });
    }
    if (!oldMain || !page || !page.main) return false;
    const oldFooter = document.querySelector("footer.dashboard-footer");
    const oldToast = document.querySelector("[data-toast-stack]");

    oldMain.replaceWith(page.main);
    if (oldFooter && page.footer) oldFooter.replaceWith(page.footer);
    else if (oldFooter) oldFooter.remove();
    else if (page.footer) document.body.appendChild(page.footer);

    if (oldToast && page.toast) oldToast.replaceWith(page.toast);
    else if (oldToast) oldToast.remove();
    else if (page.toast) document.body.insertBefore(page.toast, document.querySelector("header.topbar")?.nextSibling || document.body.firstChild);

    document.head.querySelectorAll("style[data-spa-page-style]").forEach(style => style.remove());
    page.styles.forEach(style => document.head.appendChild(style));

    document.title = page.title || document.title;
    currentKey = pageKey(url);
    updateNavigation(url);
    document.dispatchEvent(new CustomEvent("section:shown", { detail: { url: url.href } }));
    page.main.classList.add("spa-section-enter");
    requestAnimationFrame(() => page.main.classList.remove("spa-section-enter"));
    window.scrollTo({ top: 0, behavior: "auto" });
    return true;
  }

  function loadPageScripts(scripts) {
    return scripts.reduce((queue, source) => queue.then(() => {
      const src = source.getAttribute("src");
      if (src) {
        const absolute = new URL(src, location.href);
        // pedidos-modal.js captura referencias a los modales de la página actual.
        // Si se vuelve a insertar otra instancia de Pedidos, hay que inicializarla
        // aunque el mismo archivo ya se haya ejecutado en una sección anterior.
        const refreshOrderModal = absolute.pathname === "/js/pedidos-modal.js"
          && (
            window.__pedidosModalInitializedFor !== document.getElementById("edit-order-modal") ||
            window.__pedidosModalNewInitializedFor !== document.getElementById("new-order-modal") ||
            !window.__pedidosModalGlobalController ||
            window.__pedidosModalGlobalController.signal.aborted
          );
        if (loadedScripts.has(absolute.pathname) && !refreshOrderModal) return;
        loadedScripts.add(absolute.pathname);
        return new Promise((resolve, reject) => {
          const script = document.createElement("script");
          [...source.attributes].forEach(attribute => {
            if (attribute.name !== "src" && attribute.name !== "defer" && attribute.name !== "async") {
              script.setAttribute(attribute.name, attribute.value);
            }
          });
          script.src = absolute.href;
          script.async = false;
          script.onload = resolve;
          script.onerror = () => reject(new Error("No se pudo cargar " + absolute.pathname));
          document.body.appendChild(script);
        });
      }

      // Los scripts ejecutables inline están bloqueados por la CSP (script-src 'self').
      // Solo se trasladan bloques de datos no ejecutables, como application/json.
      const type = (source.getAttribute("type") || "").trim().toLowerCase();
      if (type !== "application/json" && !type.endsWith("+json")) return undefined;
      const dataScript = document.createElement("script");
      [...source.attributes].forEach(attribute => dataScript.setAttribute(attribute.name, attribute.value));
      dataScript.textContent = source.textContent;
      document.body.appendChild(dataScript);
      return undefined;
    }), Promise.resolve());
  }

  async function navigate(url, options = {}) {
    if (navigating) return;
    const push = options.push !== false;
    const key = pageKey(url);
    if (key === currentKey) return;

    // El formulario de alta de la Calculadora se importa desde /pedidos y sus
    // módulos capturan referencias a nodos externos al main. Al pasar luego a
    // Pedidos, una restauración SPA puede conservar listeners de esa instancia
    // y dejar inactivos edición/ticket. En ese único recorrido reiniciamos el
    // documento completo para que Pedidos monte sus tres modales y módulos
    // desde el HTML original, con un ciclo de vida limpio.
    if (
      currentKey.split("?")[0] === "/calculadora" &&
      url.pathname === "/pedidos" &&
      window.__calculatorOrderModalInitializedFor
    ) {
      location.assign(url.href);
      return;
    }

    navigating = true;

    // Las notificaciones son temporales: no deben quedar guardadas en la
    // caché SPA ni reaparecer al regresar a una sección.
    const activeToastStack = document.querySelector("[data-toast-stack]");
    if (activeToastStack) activeToastStack.replaceChildren();

    const currentPage = captureCurrentPage();
    if (currentPage) cache.set(currentKey, currentPage);

    try {
      let page = cache.get(key);
      let scripts = page?.scripts || [];
      if (!page) {
        const response = await fetch(url.href, {
          method: "GET",
          credentials: "same-origin",
          headers: { "X-Requested-With": "XMLHttpRequest" }
        });
        if (!response.ok) throw new Error("La sección no respondió correctamente.");
        const html = await response.text();
        const doc = new DOMParser().parseFromString(html, "text/html");
        page = preparePage(doc, key);
        if (!page) throw new Error("La respuesta no contiene una sección compatible.");
        scripts = page.scripts;
        cache.set(key, page);
      }

      if (!showPage(page, url)) throw new Error("No se pudo mostrar la sección.");
      currentPageScripts = scripts;
      if (push) history.pushState({ sistemaCalcosSpa: true }, "", url.href);
      if (scripts.length) await loadPageScripts(scripts);

      // Finanzas conserva su HTML en la caché SPA; al volver a mostrarla,
      // hay que volver a enlazar los controles de filtros a los nodos restaurados.
      if (key === "/finanzas" || key.startsWith("/finanzas?")) {
        document.dispatchEvent(new Event("finance:refresh"));
      }
    } catch (error) {
      console.warn("[Navegación] Se usará la carga tradicional:", error);
      location.assign(url.href);
      return;
    } finally {
      navigating = false;
    }
  }

  document.addEventListener("click", event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest("a[href]");
    if (!link || !link.closest("[data-sidebar-nav]")) return;
    if ((link.target && link.target !== "_self") || link.hasAttribute("download")) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin || !url.pathname.startsWith("/")) return;
    if (url.pathname === location.pathname && url.search === location.search) return;
    event.preventDefault();
    navigate(url);
  });

  window.addEventListener("popstate", () => navigate(new URL(location.href), { push: false }));

  const transitionStyle = document.createElement("style");
  transitionStyle.dataset.spaNavigationStyle = "true";
  transitionStyle.textContent = ".spa-section-enter{animation:spaSectionEnter .16s ease-out}@keyframes spaSectionEnter{from{opacity:.72;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}@media(prefers-reduced-motion:reduce){.spa-section-enter{animation:none}}";
  document.head.appendChild(transitionStyle);
})();