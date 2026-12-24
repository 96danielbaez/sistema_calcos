(() => {
  const animatedSelector = [
    "[data-ui-animate]", ".order-card-wrapper", ".order-card",
    ".insumo-card", ".insumo-row", ".material-row", ".cut-material-row",
    ".cut-price-row", ".dynamic-row", ".field-row", ".paquete-card",
    ".provider-card", ".color-group-card", ".orders-table tbody tr"
  ].join(",");

  function animateInserted(root) {
    if (!(root instanceof Element) || root.matches("[data-ui-no-animate]")) return;
    const candidates = [];
    if (root.matches(animatedSelector)) candidates.push(root);
    root.querySelectorAll(animatedSelector).forEach(element => {
      if (candidates.length < 20) candidates.push(element);
    });
    candidates.forEach(element => {
      if (element.classList.contains("ui-enter")) return;
      element.classList.remove("ui-exit");
      element.classList.add("ui-enter");
      window.setTimeout(() => element.classList.remove("ui-enter"), 320);
    });
  }

  function init() {
    const observer = new MutationObserver(records => {
      records.forEach(record => record.addedNodes.forEach(animateInserted));
    });
    observer.observe(document.body, { childList: true, subtree: true });

    document.addEventListener("click", event => {
      const button = event.target.closest("button:not(:disabled),[role='button']");
      if (!button || button.matches("[data-no-press-effect]")) return;
      button.classList.remove("ui-pressed");
      requestAnimationFrame(() => {
        button.classList.add("ui-pressed");
        window.setTimeout(() => button.classList.remove("ui-pressed"), 180);
      });
    }, true);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();