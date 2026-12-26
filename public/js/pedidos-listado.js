document.addEventListener("DOMContentLoaded", () => {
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
    const direction = dateSort?.value === "asc" ? 1 : -1;
    matches.sort((a, b) => {
      const dateA = a.dataset.orderDate ? Date.parse(a.dataset.orderDate) : NaN;
      const dateB = b.dataset.orderDate ? Date.parse(b.dataset.orderDate) : NaN;
      if (Number.isNaN(dateA) && Number.isNaN(dateB)) return 0;
      if (Number.isNaN(dateA)) return 1;
      if (Number.isNaN(dateB)) return -1;
      return (dateA - dateB) * direction;
    });
    const size = Math.max(1, Number(pageSize?.value || 30));
    const pages = Math.max(1, Math.ceil(matches.length / size));
    page = Math.min(page, pages);
    const start = (page - 1) * size;
    const visibleRows = new Set(matches.slice(start, start + size));
    allRows.forEach(row => { row.hidden = !visibleRows.has(row); });
    tableEmpty.hidden = matches.length > 0;
    if (!matches.length && allRows.length) tableEmpty.textContent = "No hay pedidos que coincidan con esos filtros.";
    pageControls.hidden = false;
    pageLabel.textContent = "Página " + page + "-" + pages + " · " + matches.length + " pedidos";
    if (resultCount) resultCount.textContent = matches.length + " resultados";
    if (visibleCount) visibleCount.textContent = String(matches.length);
    pageControls.querySelector('[data-table-page="-1"]').disabled = page <= 1;
    pageControls.querySelector('[data-table-page="1"]').disabled = page >= pages;
  };

  [search, status, dateSort, pageSize].filter(Boolean).forEach(control => {
    control.addEventListener(control === search ? "input" : "change", () => { page = 1; render(); });
  });
  dateReset?.addEventListener("click", () => {
    if (search) search.value = "";
    if (status) status.value = "";
    if (dateSort) dateSort.value = "desc";
    if (pageSize) pageSize.value = "30";
    page = 1;
    render();
  });
  pageControls.addEventListener("click", event => {
    const button = event.target.closest("[data-table-page]");
    if (!button) return;
    page = Math.max(1, page + Number(button.dataset.tablePage));
    render();
  });

  async function submitOrderWithoutReload(form) {
    if (!form || form.dataset.ajaxBusy === "true") return;
    form.dataset.ajaxBusy = "true";
    const submit = form.querySelector('button[type="submit"]');
    if (submit) { submit.disabled = true; submit.classList.add("is-loading"); }
    try {
      const response = await fetch(form.action || window.location.href, {
        method: (form.method || "POST").toUpperCase(),
        body: new URLSearchParams(new FormData(form)),
        credentials: "same-origin",
        headers: {
          "X-Requested-With": "XMLHttpRequest",
          "Accept": "text/html",
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"
        }
      });
      const html = await response.text();
      const parsed = new DOMParser().parseFromString(html, "text/html");
      if (!response.ok) {
        const detail = parsed.querySelector(".form-alert, [role='alert'], .alert")?.textContent?.trim()
          || parsed.querySelector("main")?.textContent?.trim()
          || parsed.body?.textContent?.trim();
        const cleanDetail = (detail || "").replace(/\\s+/g, " ").slice(0, 260);
        throw new Error(cleanDetail || ("La operación fue rechazada (HTTP " + response.status + "). Revisá los datos e intentá nuevamente."));
      }
      const updatedBody = parsed.querySelector("#orders-table-body");
      if (!updatedBody) throw new Error("No se pudo actualizar la lista. Recargá la página para comprobar el cambio.");
      tableBody.replaceChildren(...Array.from(updatedBody.children));
      allRows = Array.from(tableBody.querySelectorAll(".orders-table-row"));
      page = Math.min(page, Math.max(1, Math.ceil(allRows.length / Math.max(1, Number(pageSize?.value || 30)))));
      render();
      const isDelete = /\/eliminar(?:[/?#]|$)/i.test(form.action);
      const isPriority = form.classList.contains("orders-table-priority-form");
      const isCreate = form.id === "new-order-quick-form";
      window.showToast?.(isDelete ? "Pedido eliminado correctamente." : isPriority ? "Prioridad actualizada." : isCreate ? "Pedido agregado correctamente." : "Pedido actualizado correctamente.", "success");
      window.dispatchEvent(new CustomEvent("orders:updated", { detail: { form } }));
    } catch (error) {
      // No reenviar automáticamente si fetch falla: el servidor podría haber
      // guardado el pedido aunque la respuesta se haya perdido. Reintentar aquí
      // podría crear un segundo pedido.
      if (error instanceof TypeError && /fetch/i.test(error.message || "")) {
        window.showToast?.("No se pudo confirmar la respuesta del servidor. Revisá la lista antes de volver a guardar para evitar duplicar el pedido.", "error");
        return;
      }
      window.showToast?.(error.message || "Ocurrió un error al guardar el pedido.", "error");
    } finally {
      delete form.dataset.ajaxBusy;
      if (submit) { submit.disabled = false; submit.classList.remove("is-loading"); }
    }
  }

  document.addEventListener("submit", event => {
    if (event.defaultPrevented) return;
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (form.id !== "new-order-quick-form" && form.id !== "edit-order-quick-form") return;
    event.preventDefault();
    submitOrderWithoutReload(form);
  });
  document.addEventListener("delete-confirmed", event => {
    const form = event.detail?.form;
    if (form?.matches(".orders-table-delete-form, #edit-order-delete-form")) submitOrderWithoutReload(form);
  });
  render();
});
