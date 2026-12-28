(() => {
  function initOrderFilters() {
    const tableBody = document.getElementById("orders-table-body");
    const tableEmpty = document.getElementById("orders-table-empty");
    const pageLabel = document.getElementById("orders-table-page-label");
    const pageControls = document.getElementById("orders-table-pagination");
    const search = document.getElementById("order-search");
    const status = document.getElementById("order-status-filter");
    const dateSort = document.getElementById("order-date-sort");
    const dateReset = document.getElementById("order-date-reset");
    const pageSize = document.getElementById("order-page-size");
    if (!tableBody || !tableEmpty || !pageControls || !pageLabel) return;

    window.__pedidosFilterCleanup?.();
    let allRows = Array.from(tableBody.querySelectorAll(".orders-table-row"));
    const resultCount = document.getElementById("orders-result-count");
    const visibleCount = document.getElementById("visible-count");
    let page = 1;
    const render = () => {
      const query = (search?.value || "").trim().replace(/^#/, "").toLocaleLowerCase("es");
      const selected = status?.value || "";
      const matches = allRows.filter(row => {
        const searchable = [row.dataset.orderNumber, row.dataset.orderId, row.dataset.orderClient,
          row.dataset.orderDescription, row.dataset.orderWhatsapp, row.dataset.orderInstagram,
          row.dataset.orderEmail].join(" ").toLocaleLowerCase("es");
        const matchSearch = !query || searchable.includes(query);
        const matchStatus = !selected || (selected === "Prioridad"
          ? row.dataset.priority === "Alta" : row.dataset.status === selected);
        return matchSearch && matchStatus;
      });
      const direction = dateSort?.value === "desc" ? -1 : 1;
      matches.sort((a, b) => {
        const finalA = ["Terminado", "Entregado", "Cancelado"].includes(a.dataset.status);
        const finalB = ["Terminado", "Entregado", "Cancelado"].includes(b.dataset.status);
        if (finalA !== finalB) return finalA ? 1 : -1;

        if (finalA && finalB) {
          const finalizedA = a.dataset.finalizedAt ? Date.parse(a.dataset.finalizedAt) : NaN;
          const finalizedB = b.dataset.finalizedAt ? Date.parse(b.dataset.finalizedAt) : NaN;
          if (Number.isFinite(finalizedA) && Number.isFinite(finalizedB) && finalizedA !== finalizedB) {
            return finalizedA - finalizedB;
          }
          if (Number.isFinite(finalizedA) !== Number.isFinite(finalizedB)) {
            return Number.isFinite(finalizedA) ? -1 : 1;
          }
          return Number(a.dataset.orderNumber) - Number(b.dataset.orderNumber);
        }

        const dateA = a.dataset.orderDate ? Date.parse(a.dataset.orderDate + "T12:00:00") : NaN;
        const dateB = b.dataset.orderDate ? Date.parse(b.dataset.orderDate + "T12:00:00") : NaN;
        if (Number.isNaN(dateA) && Number.isNaN(dateB)) return Number(a.dataset.orderNumber) - Number(b.dataset.orderNumber);
        if (Number.isNaN(dateA)) return 1;
        if (Number.isNaN(dateB)) return -1;
        return (dateA - dateB) * direction || (Number(a.dataset.orderNumber) - Number(b.dataset.orderNumber));
      });
      const size = Math.max(1, Number(pageSize?.value || 30));
      const pages = Math.max(1, Math.ceil(matches.length / size));
      page = Math.min(page, pages);
      const visibleRows = new Set(matches.slice((page - 1) * size, page * size));
      allRows.forEach(row => { row.hidden = !visibleRows.has(row); });
      tableEmpty.hidden = matches.length > 0;
      if (!matches.length && allRows.length) tableEmpty.textContent = "No hay pedidos que coincidan con esos filtros.";
      pageControls.hidden = false;
      pageLabel.textContent = "Página " + page + "-" + pages + " · " + matches.length + " pedidos";
      if (resultCount) resultCount.textContent = matches.length + " resultados";
      if (visibleCount) visibleCount.textContent = String(matches.length);
      const previous = pageControls.querySelector('[data-table-page="-1"]');
      const next = pageControls.querySelector('[data-table-page="1"]');
      if (previous) previous.disabled = page <= 1;
      if (next) next.disabled = page >= pages;
    };
    const onSearch = () => { page = 1; render(); };
    const onChange = () => { page = 1; render(); };
    const onReset = () => {
      if (search) search.value = "";
      if (status) status.value = "";
      if (dateSort) dateSort.value = "asc";
      if (pageSize) pageSize.value = "30";
      page = 1;
      render();
    };
    const onPageClick = event => {
      const button = event.target.closest("[data-table-page]");
      if (!button || !pageControls.contains(button)) return;
      page = Math.max(1, page + Number(button.dataset.tablePage));
      render();
    };
    const onListUpdated = () => {
      allRows = Array.from(tableBody.querySelectorAll(".orders-table-row"));
      page = 1;
      render();
    };
    search?.addEventListener("input", onSearch);
    status?.addEventListener("change", onChange);
    dateSort?.addEventListener("change", onChange);
    pageSize?.addEventListener("change", onChange);
    dateReset?.addEventListener("click", onReset);
    pageControls.addEventListener("click", onPageClick);
    document.addEventListener("orders:list-updated", onListUpdated);
    window.__pedidosFilterCleanup = () => {
      search?.removeEventListener("input", onSearch);
      status?.removeEventListener("change", onChange);
      dateSort?.removeEventListener("change", onChange);
      pageSize?.removeEventListener("change", onChange);
      dateReset?.removeEventListener("click", onReset);
      pageControls.removeEventListener("click", onPageClick);
      document.removeEventListener("orders:list-updated", onListUpdated);
    };
    render();
  }
  document.addEventListener("section:shown", initOrderFilters);
  initOrderFilters();

  const workflowCounts = document.querySelectorAll("[data-workflow-count]");
  let workflowRequestActive = false;
  const refreshWorkflow = async () => {
    if (workflowRequestActive || document.visibilityState === "hidden" || !workflowCounts.length) return;
    workflowRequestActive = true;
    try {
      const response = await fetch("/pedidos/workflow", {
        credentials: "same-origin",
        cache: "no-store",
        headers: { "X-Requested-With": "XMLHttpRequest", "Cache-Control": "no-cache" }
      });
      if (!response.ok) return;
      const counts = await response.json();
      for (const element of workflowCounts) {
        const key = element.dataset.workflowCount;
        if (Object.prototype.hasOwnProperty.call(counts, key)) element.textContent = String(counts[key]);
      }
    } catch (_) {
      // Si falla la consulta, se conservan los últimos valores visibles.
    } finally {
      workflowRequestActive = false;
    }
  };
  const workflowTimer = window.setInterval(refreshWorkflow, 15000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refreshWorkflow();
  });
  document.addEventListener("orders:list-updated", refreshWorkflow);

  const deliveriesPanel = document.querySelector(".pg-deliveries-section");
  if (deliveriesPanel) {
    const deliveriesList = deliveriesPanel.querySelector("[data-deliveries-list]");
    const deliveriesEmpty = deliveriesPanel.querySelector("[data-deliveries-empty]");
    let deliveriesRequestActive = false;
    const refreshDeliveries = async () => {
      if (deliveriesRequestActive || document.visibilityState === "hidden" || !deliveriesList) return;
      deliveriesRequestActive = true;
      try {
        const response = await fetch("/pedidos/deliveries", {
          credentials: "same-origin",
          cache: "no-store",
          headers: { "X-Requested-With": "XMLHttpRequest", "Cache-Control": "no-cache" }
        });
        if (!response.ok) return;
        const payload = await response.json();
        const fragment = document.createDocumentFragment();
        for (const item of payload.deliveries || []) {
          const date = new Date(item.fecha + "T12:00:00Z");
          const day = date.toLocaleDateString("es-AR", { day: "2-digit", timeZone: "UTC" });
          const month = date.toLocaleDateString("es-AR", { month: "short", timeZone: "UTC" });
          const row = document.createElement("a");
          row.className = "pg-delivery-row";
          row.href = "/pedidos";
          row.dataset.openDeliveryTicket = "";
          row.dataset.orderId = item.id;

          const dateNode = document.createElement("span");
          dateNode.className = "pg-delivery-date";
          const dayNode = document.createElement("strong");
          dayNode.textContent = day;
          const monthNode = document.createElement("small");
          monthNode.textContent = month;
          dateNode.append(dayNode, monthNode);

          const info = document.createElement("span");
          info.className = "pg-delivery-info";
          const client = document.createElement("strong");
          client.textContent = item.nombre || "Sin cliente";
          const detail = document.createElement("small");
          detail.textContent = "#" + item.numero + " · " + (item.descripcion || "Pedido");
          info.append(client, detail);

          const state = document.createElement("span");
          state.className = "pg-delivery-state";
          row.append(dateNode, info, state);
          fragment.appendChild(row);
        }
        deliveriesList.replaceChildren(fragment);
        if (deliveriesEmpty) deliveriesEmpty.hidden = (payload.deliveries || []).length > 0;
      } catch (_) {
        // Si falla la consulta, se conserva la última lista visible.
      } finally {
        deliveriesRequestActive = false;
      }
    };
    refreshDeliveries();
    window.setInterval(refreshDeliveries, 15000);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") refreshDeliveries();
    });
    document.addEventListener("orders:list-updated", refreshDeliveries);
  }

  const attentionPanel = document.querySelector("[data-attention-panel]");
  if (attentionPanel) {
    let attentionRequestActive = false;
    const refreshAttention = async () => {
      if (attentionRequestActive || document.visibilityState === "hidden") return;
      attentionRequestActive = true;
      try {
        const response = await fetch("/pedidos/attention", {
          credentials: "same-origin",
          cache: "no-store",
          headers: { "X-Requested-With": "XMLHttpRequest", "Cache-Control": "no-cache" }
        });
        if (!response.ok) return;
        const counts = await response.json();
        const total = attentionPanel.querySelector("[data-attention-total]");
        if (total) total.textContent = String(counts.total || 0);
        const balance = attentionPanel.querySelector("[data-attention-balance]");
        if (balance && Number.isFinite(Number(counts.saldoPendiente))) {
          balance.textContent = new Intl.NumberFormat("es-AR", {
            style: "currency", currency: "ARS", maximumFractionDigits: 0
          }).format(Number(counts.saldoPendiente));
        }
        let visibleRows = 0;
        attentionPanel.querySelectorAll("[data-attention-row]").forEach(row => {
          const key = row.dataset.attentionRow;
          const value = Math.max(0, Number(counts[key]) || 0);
          row.hidden = value === 0;
          const number = row.querySelector("[data-attention-value]");
          if (number) number.textContent = String(value);
          if (value > 0) visibleRows++;
        });
        const clear = attentionPanel.querySelector("[data-attention-clear]");
        if (clear) clear.hidden = visibleRows > 0;
      } catch (_) {
        // Mantener los últimos valores si la consulta temporalmente falla.
      } finally {
        attentionRequestActive = false;
      }
    };
    refreshAttention();
    window.setInterval(refreshAttention, 15000);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") refreshAttention();
    });
    document.addEventListener("orders:list-updated", refreshAttention);
  }
})();
