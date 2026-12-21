(() => {
  const panel = document.getElementById("insumos-link-panel");
  const button = document.getElementById("check-insumos-links");
  const stats = document.getElementById("insumos-link-stats");
  const issues = document.getElementById("insumos-link-issues");
  const lastCheck = document.getElementById("insumos-link-last-check");
  if (!panel || !button || !stats || !issues) return;

  const labels = {
    ok: "Funcionando",
    no_encontrado: "No encontrado",
    no_verificable: "No se pudo comprobar"
  };

  function setCount(name, value) {
    const target = stats.querySelector('[data-count="' + name + '"]');
    if (target) target.textContent = String(value);
  }

  function renderIssues(items) {
    issues.replaceChildren();
    const heading = document.createElement("h3");
    heading.textContent = "Revisar estos enlaces";
    issues.appendChild(heading);

    const problemItems = items.filter(item => item.estado !== "ok").slice(0, 8);
    if (!problemItems.length) {
      const empty = document.createElement("p");
      empty.className = "insumos-link-empty";
      empty.textContent = "Todos los enlaces comprobados están funcionando.";
      issues.appendChild(empty);
      return;
    }

    problemItems.forEach(item => {
      const article = document.createElement("article");
      article.className = "insumos-link-issue";
      article.dataset.issueId = item.id;

      const identity = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = item.nombre;
      const provider = document.createElement("span");
      provider.textContent = item.proveedor || "Sin proveedor";
      identity.append(name, provider);

      const status = document.createElement("span");
      status.className = "insumos-link-status " + (item.estado === "no_encontrado" ? "is-broken" : "is-pending");
      status.textContent = labels[item.estado] || "No comprobado";

      const detail = document.createElement("small");
      detail.textContent = item.detalle || "";

      const link = document.createElement("a");
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Abrir enlace ↗";

      article.append(identity, status, detail, link);
      issues.appendChild(article);
    });
  }

  async function checkLinks(manual) {
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = "Comprobando enlaces…";
    panel.classList.add("is-checking");

    try {
      const body = new URLSearchParams({ _csrf: panel.dataset.csrf || "" });
      const response = await fetch(panel.dataset.endpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
          "Accept": "application/json"
        },
        body
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || "No se pudieron comprobar los enlaces.");

      setCount("ok", result.counts.ok);
      setCount("no_encontrado", result.counts.no_encontrado);
      setCount("pending", result.counts.no_verificable);
      renderIssues(result.resultados || []);
      if (lastCheck) {
        lastCheck.textContent = "Comprobado: " + new Intl.DateTimeFormat("es-AR", {
          dateStyle: "short",
          timeStyle: "short",
          timeZone: "America/Argentina/Buenos_Aires"
        }).format(new Date(result.fecha));
      }

      const rows = document.querySelectorAll("#insumos-groups tr[data-id]");
      rows.forEach(row => {
        const match = (result.resultados || []).find(item => item.id === row.dataset.id);
        if (match) row.dataset.linkStatus = match.estado;
      });

      panel.dataset.needsCheck = "false";
      if (manual && window.showToast) {
        window.showToast("Enlaces comprobados: " + result.counts.ok + " funcionando, " + result.counts.no_encontrado + " caídos y " + result.counts.no_verificable + " sin poder verificar.", result.counts.no_encontrado ? "warning" : "success");
      }
    } catch (error) {
      if (window.showToast) window.showToast(error.message || "No se pudieron comprobar los enlaces.", "error");
      else console.error(error);
    } finally {
      panel.classList.remove("is-checking");
      button.disabled = false;
      button.textContent = "↻ Comprobar enlaces ahora";
    }
  }

  button.addEventListener("click", () => checkLinks(true));
  if (panel.dataset.needsCheck === "true") checkLinks(false);
})();