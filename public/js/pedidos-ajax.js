document.addEventListener("DOMContentLoaded", () => {
  let busy = false;
  const csrf = document.querySelector('input[name="_csrf"]')?.value || "";

  function assignCardTransitionNames(root = document) {
    // El wrapper es el elemento que ocupa la celda del grid: al darle un
    // nombre propio, el navegador interpola también su posición y el espacio
    // que deja/libera cuando cambia de grupo, se crea o se elimina.
    root.querySelectorAll("#orders-list .orders-card-group-grid > .order-card-wrapper").forEach(wrapper => {
      const card = wrapper.querySelector(":scope > .order-card");
      const key = card?.dataset.orderId || card?.dataset.orderNumber;
      if (!key) return;
      const safeKey = String(key).replace(/[^a-zA-Z0-9_-]/g, "-");
      wrapper.style.viewTransitionName = "orders-card-" + safeKey;
    });

    // Los grupos también tienen identidad estable para animar su expansión,
    // contracción y desaparición cuando quedan vacíos.
    root.querySelectorAll("#orders-list > .orders-card-group").forEach(group => {
      const heading = group.querySelector(".orders-group-heading")?.textContent.trim();
      if (!heading) return;
      const safeKey = heading.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9_-]+/g, "-");
      group.style.viewTransitionName = "orders-group-" + safeKey;
    });
  }

  // Actualizar el DOM de forma síncrona. View Transitions ejecutaba
  // el callback en otro momento y la animación FLIP se medía antes de que
  // existieran las nuevas posiciones. La transición geométrica se controla
  // después con WAAPI, una vez que el nuevo listado ya está renderizado.
  function runOrdersViewTransition(update) {
    update();
    return null;
  }

  function captureCardPositions() {
    const positions = new Map();
    document.querySelectorAll("#orders-list .order-card-wrapper > .order-card").forEach(card => {
      const key = card.dataset.orderId || card.dataset.orderNumber;
      const wrapper = card.closest(".order-card-wrapper");
      if (key && wrapper) positions.set(key, wrapper.getBoundingClientRect());
    });
    return positions;
  }

  function captureRemovedCardGhosts(nextList) {
    const nextIds = new Set(Array.from(nextList?.querySelectorAll(".order-card-wrapper > .order-card") || [], card => card.dataset.orderId || card.dataset.orderNumber).filter(Boolean));
    return Array.from(document.querySelectorAll("#orders-list .order-card-wrapper > .order-card"))
      .filter(card => {
        const key = card.dataset.orderId || card.dataset.orderNumber;
        return key && !nextIds.has(key);
      })
      .map(card => {
        const wrapper = card.closest(".order-card-wrapper");
        if (!wrapper) return null;
        const rect = wrapper.getBoundingClientRect();
        return { clone: wrapper.cloneNode(true), rect };
      }).filter(Boolean);
  }

  function animateRemovedCards(ghosts) {
    if (!ghosts?.length) return;
    ghosts.forEach(({ clone, rect }, index) => {
      Object.assign(clone.style, {
        position: "fixed", left: rect.left + "px", top: rect.top + "px",
        width: rect.width + "px", height: rect.height + "px",
        margin: "0", zIndex: "1000", pointerEvents: "none",
        transformOrigin: "center center"
      });
      clone.classList.remove("order-card-fading-out");
      document.body.appendChild(clone);
      const animation = clone.animate([
        { opacity: 1, transform: "translate3d(0,0,0) scale(1)", filter: "blur(0)" },
        { opacity: 0, transform: "translate3d(-22px,-5px,0) scale(.94)", filter: "blur(1.5px)" }
      ], { duration: 460, delay: index * 35, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" });
      animation.onfinish = () => clone.remove();
    });
  }

  function captureGroupRects(root = document) {
    const rects = new Map();
    root.querySelectorAll("#orders-list > .orders-card-group").forEach(group => {
      const heading = group.querySelector(".orders-group-heading")?.textContent.trim() || "";
      if (heading) rects.set(heading, group.getBoundingClientRect());
    });
    return rects;
  }

  function captureRemovedGroupGhosts(nextList) {
    const nextNames = new Set(Array.from(nextList?.querySelectorAll(":scope > .orders-card-group .orders-group-heading") || [], heading => heading.textContent.trim()));
    return Array.from(document.querySelectorAll("#orders-list > .orders-card-group"))
      .filter(group => {
        const name = group.querySelector(".orders-group-heading")?.textContent.trim() || "";
        return name && !nextNames.has(name);
      })
      .map(group => {
        const rect = group.getBoundingClientRect();
        return { clone: group.cloneNode(true), rect };
      });
  }

  function animateRemovedGroups(ghosts) {
    if (!ghosts?.length) return;
    ghosts.forEach(({ clone, rect }, index) => {
      Object.assign(clone.style, {
        position: "fixed", left: rect.left + "px", top: rect.top + "px",
        width: rect.width + "px", height: rect.height + "px",
        margin: "0", zIndex: "998", pointerEvents: "none",
        transformOrigin: "top center"
      });
      document.body.appendChild(clone);
      const animation = clone.animate([
        { opacity: 1, transform: "translate3d(0,0,0) scaleY(1)", filter: "blur(0)" },
        { opacity: 0, transform: "translate3d(0,-10px,0) scaleY(.96)", filter: "blur(1px)" }
      ], { duration: 380, delay: index * 45, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" });
      animation.onfinish = () => clone.remove();
    });
  }

  function captureGroupNames() {
    return new Set(Array.from(document.querySelectorAll("#orders-list > .orders-card-group .orders-group-heading"), heading => heading.textContent.trim()));
  }

  function animateGroupReflow(previousRects) {
    document.querySelectorAll("#orders-list > .orders-card-group").forEach((group, index) => {
      const heading = group.querySelector(".orders-group-heading")?.textContent.trim() || "";
      const before = previousRects.get(heading);
      const after = group.getBoundingClientRect();
      const delay = Math.min(index * 42, 168);
      if (!before) {
        group.animate([
          { opacity: 0, transform: "translate3d(0,12px,0) scale(.99)", clipPath: "inset(0 0 5% 0)" },
          { opacity: 1, transform: "translate3d(0,0,0) scale(1)", clipPath: "inset(0 0 0 0)" }
        ], { duration: 560, delay, easing: "cubic-bezier(.22,.61,.36,1)" });
        return;
      }
      const dx = before.left - after.left;
      const dy = before.top - after.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      group.animate([
        { transform: "translate(" + dx + "px," + dy + "px)", opacity: .9 },
        { transform: "translate(0,0)", opacity: 1 }
      ], { duration: 650, delay, easing: "cubic-bezier(.22,1.45,.36,1)" });
    });
  }

  function animateCardReflow(previousPositions, previousGroupNames = new Set()) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    document.querySelectorAll("#orders-list > .orders-card-group").forEach((group, index) => {
      const heading = group.querySelector(".orders-group-heading")?.textContent.trim() || "";
      if (!previousGroupNames.has(heading)) {
        group.animate?.([
          { opacity: 0, transform: "translateY(14px)" },
          { opacity: 1, transform: "translateY(0)" }
        ], { duration: 420, delay: Math.min(index * 40, 160), easing: "ease-out" });
      }
    });

    // FLIP por transición CSS forzada: primero colocamos cada tarjeta superviviente
    // exactamente en su posición anterior y, en el siguiente frame, la llevamos
    // a su posición nueva. Los estilos inline !important evitan interferencias
    // de hover, transform y transiciones heredadas del diseño de las tarjetas.
    let chainIndex = 0;
    document.querySelectorAll("#orders-list .orders-card-group-grid > .order-card-wrapper").forEach(wrapper => {
      const card = wrapper.querySelector(":scope > .order-card");
      const key = card?.dataset.orderId || card?.dataset.orderNumber;
      if (!key) return;

      const before = previousPositions.get(key);
      const after = wrapper.getBoundingClientRect();
      if (!before) {
        wrapper.animate?.([
          { opacity: 0, transform: "translateY(18px) scale(.98)" },
          { opacity: 1, transform: "translateY(0) scale(1)" }
        ], { duration: 480, delay: Math.min(chainIndex * 50, 200), easing: "cubic-bezier(.2,.8,.25,1)" });
        chainIndex++;
        return;
      }

      const dx = before.left - after.left;
      const dy = before.top - after.top;
      if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;

      const delay = Math.min(chainIndex * 90, 360);
      chainIndex++;

      // Cancelar cualquier animación anterior y establecer el punto de partida.
      wrapper.getAnimations().forEach(animation => animation.cancel());
      wrapper.style.setProperty("transition", "none", "important");
      wrapper.style.setProperty("transform", "translate3d(" + dx + "px," + dy + "px,0)", "important");
      wrapper.style.setProperty("will-change", "transform", "important");

      // Forzar el cálculo de estilo para que el navegador registre la posición inicial.
      void wrapper.getBoundingClientRect();

      window.setTimeout(() => {
        if (!wrapper.isConnected) return;
        wrapper.style.setProperty("transition", "transform 920ms cubic-bezier(.2,.82,.25,1) " + delay + "ms, opacity 920ms ease " + delay + "ms", "important");
        wrapper.style.setProperty("transform", "translate3d(0,0,0)", "important");
        wrapper.style.setProperty("opacity", "1", "important");

        window.setTimeout(() => {
          if (!wrapper.isConnected) return;
          wrapper.style.removeProperty("transition");
          wrapper.style.removeProperty("transform");
          wrapper.style.removeProperty("will-change");
          wrapper.style.removeProperty("opacity");
        }, 1100 + delay);
      }, 40);
    });
  }

  function refreshPageParts(html) {
    const parsed = new DOMParser().parseFromString(html, "text/html");
    const currentList = document.getElementById("orders-list");
    const nextList = parsed.getElementById("orders-list");
    const preservedListScroll = currentList?.scrollTop || 0;
    const preservedWindowScroll = window.scrollY;
    const previousPositions = captureCardPositions();
    const previousGroupNames = captureGroupNames();
    const previousGroupRects = captureGroupRects();
    const removedGhosts = captureRemovedCardGhosts(nextList);
    const removedGroupGhosts = captureRemovedGroupGhosts(nextList);
    runOrdersViewTransition(() => {
      if (currentList && nextList) {
        currentList.replaceWith(nextList);
        nextList.scrollTop = preservedListScroll;
      } else if (currentList && !nextList) {
        // Al eliminar el último pedido, mostrar el mismo estado vacío del
        // render inicial del servidor en lugar de dejar el panel sin contenido.
        const emptyState = parsed.querySelector(".orders-panel .empty-state");
        if (emptyState) currentList.replaceWith(emptyState.cloneNode(true));
        else currentList.remove();
        document.getElementById("empty-filter-state")?.remove();
        document.getElementById("orders-pagination")?.remove();
        const resultCount = document.getElementById("orders-result-count");
        if (resultCount) resultCount.textContent = "0 resultados";
        const visibleCount = document.getElementById("visible-count");
        if (visibleCount) visibleCount.textContent = "0";
      } else if (!currentList && nextList) {
        const panel = document.querySelector(".orders-panel");
        const nextPanel = parsed.querySelector(".orders-panel");
        if (panel && nextPanel) panel.replaceWith(nextPanel);
      }
  
      // Sincronizar los contadores de estado sin reemplazar los botones:
      // así se conserva el filtro activo y sus listeners.
      const currentFilters = document.querySelector(".order-filters");
      const nextFilters = parsed.querySelector(".order-filters");
      if (currentFilters && nextFilters) {
        currentFilters.querySelectorAll(".order-filter[data-filter]").forEach(button => {
          const nextButton = nextFilters.querySelector(`.order-filter[data-filter="${CSS.escape(button.dataset.filter)}"]`);
          const currentValue = button.querySelector("span");
          const nextValue = nextButton?.querySelector("span");
          if (currentValue && nextValue) currentValue.textContent = nextValue.textContent;
          else if (currentValue && !nextValue) currentValue.remove();
          else if (!currentValue && nextValue) button.appendChild(nextValue.cloneNode(true));
        });
      }
  
      // Actualizar también los contadores de Pizarra y Archivados con los
      // valores recién renderizados por el servidor tras eliminar o modificar.
      // La navegación usa listeners delegados, por lo que puede reemplazarse completa.
      const currentBoardTabs = document.querySelector(".orders-board-tabs");
      const nextBoardTabs = parsed.querySelector(".orders-board-tabs");
      if (currentBoardTabs && nextBoardTabs) currentBoardTabs.replaceWith(nextBoardTabs);
  
      const currentStats = document.querySelector(".orders-finance-stats");
      const nextStats = parsed.querySelector(".orders-finance-stats");
      if (currentStats && nextStats) currentStats.replaceWith(nextStats);
      const currentConfig = document.getElementById("calendar-config");
      const nextConfig = parsed.getElementById("calendar-config");
      if (currentConfig && nextConfig) currentConfig.textContent = nextConfig.textContent;
      document.dispatchEvent(new CustomEvent("orders:refreshed", { detail: { previousPositions } }));
  
    });
    // WAAPI FLIP: anima la geometría real de las tarjetas después del cambio
    // del DOM. No depende de que el navegador soporte View Transitions.
    requestAnimationFrame(() => {
      animateRemovedCards(removedGhosts);
      animateRemovedGroups(removedGroupGhosts);
      animateGroupReflow(previousGroupRects);
      document.getElementById("orders-list")?.scrollTo({ top: preservedListScroll, behavior: "instant" });
      if (Math.abs(window.scrollY - preservedWindowScroll) > 1) window.scrollTo({ top: preservedWindowScroll, behavior: "instant" });
    });
  }

  function replaceOrdersWorkspace(html) {
    const parsed = new DOMParser().parseFromString(html, "text/html");
    const currentContent = document.getElementById("orders-board-content");
    const nextContent = parsed.getElementById("orders-board-content");
    const preservedListScroll = document.getElementById("orders-list")?.scrollTop || 0;
    const preservedWindowScroll = window.scrollY;
    const nextList = nextContent?.querySelector("#orders-list");
    const removedGhosts = captureRemovedCardGhosts(nextList);
    const removedGroupGhosts = captureRemovedGroupGhosts(nextList);
    const previousGroupRects = new Map(Array.from(document.querySelectorAll("#orders-list > .orders-card-group"), group => {
      const heading = group.querySelector(".orders-group-heading")?.textContent.trim() || "";
      return [heading, group.getBoundingClientRect()];
    }));
    const previousPositions = captureCardPositions();
    const previousGroupNames = captureGroupNames();
    const currentTabs = document.querySelector(".orders-board-tabs");
    const nextTabs = parsed.querySelector(".orders-board-tabs");
    const currentTitle = document.querySelector(".orders-panel-heading.orders-toolbar h2");
    const nextTitle = parsed.querySelector(".orders-panel-heading.orders-toolbar h2");
    const currentSummary = document.querySelector(".orders-panel-heading.orders-toolbar p");
    const nextSummary = parsed.querySelector(".orders-panel-heading.orders-toolbar p");

    runOrdersViewTransition(() => {
      // Actualizar solo la zona variable. El panel, filtros, toolbar, calendario
      // y sus nodos permanecen intactos para evitar saltos y reinicializaciones.
      if (currentContent && nextContent) {
        currentContent.replaceWith(nextContent);
        nextContent.classList.add("is-updating");
        requestAnimationFrame(() => requestAnimationFrame(() => nextContent.classList.remove("is-updating")));
      }
      if (currentTabs && nextTabs) currentTabs.replaceWith(nextTabs);
      if (currentTitle && nextTitle) currentTitle.textContent = nextTitle.textContent;
      if (currentSummary && nextSummary) currentSummary.innerHTML = nextSummary.innerHTML;
  
      document.dispatchEvent(new CustomEvent("orders:refreshed", { detail: { previousPositions } }));
  
    });
    requestAnimationFrame(() => {
      animateRemovedCards(removedGhosts);
      animateRemovedGroups(removedGroupGhosts);
      animateGroupReflow(previousGroupRects);
      document.getElementById("orders-list")?.scrollTo({ top: preservedListScroll, behavior: "instant" });
      if (Math.abs(window.scrollY - preservedWindowScroll) > 1) window.scrollTo({ top: preservedWindowScroll, behavior: "instant" });
    });
  }

  async function switchBoardTab(link, pushHistory = true) {
    // Si Archivados indica cero, no consultar esa vista: ir directamente a
    // Pizarra evita depender de una redirección HTTP para resolver el estado vacío.
    const requestedUrl = new URL(link.href, location.origin);
    if (requestedUrl.searchParams.get("vista") === "archivados") {
      const count = link.querySelector("span")?.textContent?.trim();
      if (count === "0") {
        const boardLink = document.querySelector('.orders-board-tabs a[href="/pedidos"]');
        if (boardLink) return switchBoardTab(boardLink, pushHistory);
      }
    }
    if (busy) return;
    busy = true;
    const boardContent = document.getElementById("orders-board-content");
    boardContent?.classList.add("is-updating");
    try {
      const response = await fetch(link.href, {
        credentials: "same-origin",
        headers: { "X-Requested-With": "XMLHttpRequest", "Accept": "text/html" },
        cache: "no-store"
      });
      if (!response.ok) throw new Error("No se pudo cambiar de pestaña.");
      replaceOrdersWorkspace(await response.text());
      const resolvedUrl = new URL(response.url || link.href, location.origin);
      if (resolvedUrl.pathname !== location.pathname || resolvedUrl.search !== location.search) {
        if (pushHistory) history.pushState({ ordersBoard: true }, "", resolvedUrl.href);
        else history.replaceState({ ordersBoard: true }, "", resolvedUrl.href);
      } else if (pushHistory) {
        history.pushState({ ordersBoard: true }, "", link.href);
      }
    } catch (error) {
      window.showToast?.(error.message || "No se pudo cambiar de pestaña.", "error");
    } finally {
      document.getElementById("orders-board-content")?.classList.remove("is-updating");
      busy = false;
    }
  }

  async function send(form) {
    if (busy || form.dataset.ajaxBusy === "true") return;
    busy = true;
    form.dataset.ajaxBusy = "true";
    const buttons = [...form.querySelectorAll('button[type="submit"]')];
    const isNewOrderForm = form.matches("#new-order-quick-form");
    let requestSucceeded = false;
    buttons.forEach(button => { button.disabled = true; });
    try {
      const archiveAction = form.matches(".order-archive-form");
      const response = await fetch(form.action || location.href, {
        method: (form.method || "POST").toUpperCase(),
        body: new URLSearchParams(new FormData(form)),
        credentials: "same-origin",
        headers: { "X-Requested-With": "XMLHttpRequest", "Accept": "text/html", "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8", "X-CSRF-Token": form.querySelector('input[name="_csrf"]')?.value || csrf }
      });
      if (!response.ok) {
        const body = await response.text();
        const message = body.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
        throw new Error(message || "No se pudo completar la operación.");
      }
      // Las rutas de archivar/restaurar responden con una redirección a la
      // pestaña correcta. fetch sigue esa redirección y devuelve directamente
      // el HTML actualizado; no hace falta disparar un segundo GET.
      const html = await response.text();
      if (archiveAction) {
        const resolvedUrl = new URL(response.url || location.href, location.origin);
        if (resolvedUrl.pathname !== location.pathname || resolvedUrl.search !== location.search) {
          history.replaceState({ ordersBoard: true }, "", resolvedUrl.href);
        }
      }
      requestSucceeded = true;
      const created = isNewOrderForm;
      // Cerrar el modal antes de refrescar el listado: así un error de algún
      // listener de actualización no deja el formulario abierto en "Guardando".
      if (created) {
        document.getElementById("new-order-modal")?.setAttribute("hidden", "");
      } else {
        document.getElementById("edit-order-modal")?.setAttribute("hidden", "");
      }
      document.body.classList.remove("new-order-modal-open");
      if (archiveAction) replaceOrdersWorkspace(html);
      else refreshPageParts(html);
      const deleted = form.matches(".order-delete-form");
      const priority = form.matches(".order-priority-toggle-form");
      if (created) form.reset();
      window.showToast?.(created ? "Pedido creado correctamente." : deleted ? "Pedido eliminado." : priority ? "Prioridad actualizada." : archiveAction ? (form.action.endsWith("/restaurar") ? "Pedido restaurado a la pizarra." : "Pedido archivado.") : "Pedido guardado correctamente.", "success");
    } catch (error) {
      // Si el navegador pierde la conexión durante archivar/restaurar, no
      // asumir que el POST falló ni mostrar una confirmación falsa. Recargar
      // la página permite consultar el estado persistido en MongoDB.
      // Nunca reenviar el POST de prioridad/eliminación de forma nativa:
      // podría duplicar la operación y recargar la página. Si la respuesta
      // del POST se perdió, sincronizamos el listado con un GET seguro.
      if (error instanceof TypeError) {
        try {
          // Sincronizar desde la vista actual: el servidor mantiene Archivados
          // si todavía quedan pedidos y redirige a Pizarra al restaurar el último.
          const syncUrl = location.href;
          const syncResponse = await fetch(syncUrl, {
            method: "GET",
            credentials: "same-origin",
            headers: { "X-Requested-With": "XMLHttpRequest", "Accept": "text/html" },
            cache: "no-store"
          });
          if (!syncResponse.ok) throw new Error("No se pudo sincronizar el listado.");
          const syncedHtml = await syncResponse.text();
          const created = isNewOrderForm;
          // El POST pudo haberse completado aunque el navegador no recibiera
          // su respuesta. El GET confirma que el listado ya está actualizado;
          // cerrar el formulario evita dejar al usuario frente a un reenvío.
          if (created) {
            requestSucceeded = true;
            const modal = document.getElementById("new-order-modal");
            if (modal) modal.hidden = true;
            form.reset();
          } else {
            requestSucceeded = true;
            const modal = document.getElementById("edit-order-modal");
            if (modal) modal.hidden = true;
          }
          document.body.classList.remove("new-order-modal-open");

          // Si el POST se completó pero el navegador perdió su respuesta,
          // el GET de sincronización puede ejecutarse antes de que MongoDB
          // termine de reflejar el nuevo pedido. Hacemos una recarga
          // automática breve para mostrar el listado definitivo.
          if (created) {
            window.showToast?.("Pedido creado correctamente. Actualizando listado…", "success");
            window.setTimeout(() => window.location.reload(), 500);
            return;
          }

          if (form.matches(".order-archive-form")) replaceOrdersWorkspace(syncedHtml);
          else refreshPageParts(syncedHtml);
          const deleted = form.matches(".order-delete-form");
          const priority = form.matches(".order-priority-toggle-form");
          window.showToast?.(deleted ? "Pedido eliminado." : priority ? "Prioridad actualizada." : "Cambios sincronizados.", "success");
          return;
        } catch (syncError) {
          // Al restaurar el último archivado, la vista actual ya no existe:
          // intentar directamente la Pizarra en lugar de insistir con
          // /pedidos?vista=archivados y dejar la pestaña obsoleta.
          const restoring = form.matches(".order-archive-form") && /\/restaurar(?:\?|$)/.test(form.action);
          if (restoring) {
            try {
              const boardResponse = await fetch("/pedidos", {
                method: "GET",
                credentials: "same-origin",
                headers: { "X-Requested-With": "XMLHttpRequest", "Accept": "text/html" },
                cache: "no-store"
              });
              if (!boardResponse.ok) throw new Error("No se pudo cargar Pizarra.");
              const boardHtml = await boardResponse.text();
              replaceOrdersWorkspace(boardHtml);
              const boardUrl = new URL(boardResponse.url || "/pedidos", location.origin);
              history.replaceState({ ordersBoard: true }, "", boardUrl.href);
              requestSucceeded = true;
              window.showToast?.("Pedido restaurado. Ya no quedan pedidos archivados.", "success");
              return;
            } catch (boardSyncError) {
              // Último recurso: navegar a la Pizarra para no dejar una pestaña
              // Archivados vacía o desactualizada.
              window.location.assign("/pedidos");
              return;
            }
          }
          window.showToast?.("No se pudo actualizar el listado. Revisá tu conexión e intentá actualizarlo.", "error");
          return;
        }
      }
      window.showToast?.(error.message || "Ocurrió un error.", "error");
    } finally {
      buttons.forEach(button => { button.disabled = false; });
      if (isNewOrderForm) {
        // Cierre definitivo tras confirmar el POST, incluso si falla el refresco del listado.
        if (requestSucceeded) {
          const modal = document.getElementById("new-order-modal");
          if (modal) modal.hidden = true;
          document.body.classList.remove("new-order-modal-open");
        }
        const saveButton = form.querySelector("#new-order-submit");
        if (saveButton) saveButton.textContent = "Guardar pedido";
      }
      form.dataset.ajaxBusy = "false";
      busy = false;
    }
  }

  document.addEventListener("click", event => {
    const tab = event.target.closest(".orders-board-tabs a");
    if (!tab || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    switchBoardTab(tab);
  });

  window.addEventListener("popstate", () => {
    const link = document.createElement("a");
    link.href = location.href;
    switchBoardTab(link, false);
  });

  // La prioridad se procesa desde el clic del botón para que ningún listener
  // de la tarjeta o del formulario interfiera con la acción.
  document.addEventListener("click", event => {
    const button = event.target.closest(".order-priority-toggle");
    if (!button) return;
    const form = button.form;
    if (!form) return;
    event.preventDefault();
    event.stopPropagation();
    send(form);
  }, true);

  document.addEventListener("submit", event => {
    if (event.defaultPrevented) return;
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (!form.matches("#new-order-quick-form, #edit-order-quick-form, .order-priority-toggle-form, .order-delete-form, .order-archive-form")) return;
    event.preventDefault();
    send(form);
  });

  document.addEventListener("delete-confirmed", event => {
    const form = event.detail?.form;
    if (form instanceof HTMLFormElement && form.matches(".order-delete-form")) send(form);
  });
});
