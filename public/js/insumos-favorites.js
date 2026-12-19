(() => {
  const root = document.getElementById("insumos-groups");
  if (!root) return;
  const token = root.dataset.csrf;

  root.addEventListener("click", async (event) => {
    const button = event.target.closest(".insumo-favorite-toggle");
    if (!button || button.disabled) return;
    const row = button.closest("tr[data-id]");
    if (!row) return;
    button.disabled = true;

    try {
      const body = new URLSearchParams({ _csrf: token });
      const response = await fetch("/insumos/" + encodeURIComponent(button.dataset.id) + "/favorito", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
          "Accept": "application/json"
        },
        body
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.error || "No se pudo actualizar el favorito.");
      row.classList.toggle("is-favorite", result.favorito);
      button.setAttribute("aria-pressed", String(result.favorito));
      button.setAttribute("aria-label", result.favorito ? "Quitar de favoritos" : "Marcar como favorito");
      button.title = result.favorito ? "Quitar de favoritos" : "Marcar como favorito";
      button.textContent = result.favorito ? "★" : "☆";
    } catch (error) {
      window.alert(error.message || "No se pudo actualizar el favorito.");
    } finally {
      button.disabled = false;
    }
  });
})();
