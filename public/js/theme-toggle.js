(() => {
  const KEY = "sistema-calcos-theme";
  const body = document.body;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "theme-toggle";
  button.setAttribute("aria-label", "Cambiar modo de color");
  const meta = document.querySelector('meta[name="theme-color"]');

  let theme = "light";
  try {
    theme = localStorage.getItem(KEY) === "dark" ? "dark" : "light";
  } catch {}

  function applyTheme() {
    document.documentElement.dataset.theme = theme;
    body.dataset.theme = theme;
    button.textContent = theme === "dark" ? "☀ Modo claro" : "☾ Modo nocturno";
    button.title = theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo nocturno";
    button.setAttribute("aria-pressed", String(theme === "dark"));
    if (meta) meta.setAttribute("content", theme === "dark" ? "#171b25" : "#f5f6fa");
  }

  button.addEventListener("click", () => {
    theme = theme === "dark" ? "light" : "dark";
    try { localStorage.setItem(KEY, theme); } catch {}
    applyTheme();
  });

  const topbar = document.querySelector(".topbar-right");
  if (topbar) {
    const userLabel = topbar.querySelector(".user-label");
    topbar.insertBefore(button, userLabel || topbar.firstChild);
  }
  applyTheme();
})();