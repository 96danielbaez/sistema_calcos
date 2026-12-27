(() => {
  "use strict";

  if (window.__sistemaCalcosSectionNavigation) return;
  window.__sistemaCalcosSectionNavigation = true;

  const cache = new Map();
  const loadedScripts = new Set(
    [...document.querySelectorAll("script[src]")].map(script => new URL(script.src, location.href).pathname)
  );
  let currentKey = location.pathname + location.search;
  let navigating = false;

  // Dos capas independientes que desenfocan el contenido justo por fuera
  // de los bordes superior e inferior del menú sticky.
  function installTopbarBlurHalo() {
    const topbar = document.querySelector("header.topbar");
    if (!topbar || document.querySelector(".topbar-blur-halo")) return;
    const topHalo = document.createElement("div");
    const bottomHalo = document.createElement("div");
    topHalo.className = "topbar-blur-halo topbar-blur-halo--top";
    bottomHalo.className = "topbar-blur-halo topbar-blur-halo--bottom";
    document.body.append(topHalo, bottomHalo);

    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = topbar.getBoundingClientRect();
        const common = {
          left: rect.left + "px",
          width: rect.width + "px"
        };
        Object.assign(topHalo.style, common, {
          top: Math.max(0, rect.top - 24) + "px",
          height: Math.min(24, Math.max(0, rect.top)) + "px"
        });
        Object.assign(bottomHalo.style, common, {
          top: rect.bottom + "px",
          height: "24px"
        });
      });
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update, { passive: true });
    if ("ResizeObserver" in window) {
      new ResizeObserver(update).observe(topbar);
    }
  }

  installTopbarBlurHalo();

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
      title: document.title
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
    // Al abandonar Compras, cerrar cualquier modal de ticket y liberar el scroll.
    if (currentKey.split("?")[0] === "/compras") {
      document.body.classList.remove("purchase-ticket-open");
      const purchaseModal = document.querySelector("[data-purchase-ticket-modal]");
      if (purchaseModal) purchaseModal.hidden = true;
    }
    const oldMain = document.querySelector("main.dashboard-main");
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
        if (loadedScripts.has(absolute.pathname)) return;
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

      const script = document.createElement("script");
      [...source.attributes].forEach(attribute => script.setAttribute(attribute.name, attribute.value));
      script.textContent = source.textContent;
      document.body.appendChild(script);
      return undefined;
    }), Promise.resolve());
  }

  async function navigate(url, options = {}) {
    if (navigating) return;
    const push = options.push !== false;
    const key = pageKey(url);
    if (key === currentKey) return;

    navigating = true;
    const currentPage = captureCurrentPage();
    if (currentPage) cache.set(currentKey, currentPage);

    try {
      let page = cache.get(key);
      let scripts = [];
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
      if (push) history.pushState({ sistemaCalcosSpa: true }, "", url.href);
      if (scripts.length) await loadPageScripts(scripts);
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