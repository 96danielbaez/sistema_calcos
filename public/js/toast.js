(() => {
  const stack = document.querySelector("[data-toast-stack]");
  if (!stack) return;

  const DURATION = 4000;
  const icons = { success: "✓", error: "!", warning: "!", info: "i" };

  function prepareToast(toast) {
    let remaining = DURATION;
    let startedAt = 0;
    let timer = null;
    let removed = false;

    const dismiss = () => {
      if (removed) return;
      removed = true;
      window.clearTimeout(timer);
      toast.classList.add("toast-hiding");
      toast.addEventListener("animationend", () => toast.remove(), { once: true });
      window.setTimeout(() => toast.remove(), 260);
    };

    const startTimer = () => {
      if (removed || timer !== null) return;
      startedAt = Date.now();
      timer = window.setTimeout(dismiss, remaining);
    };

    const pauseTimer = () => {
      if (timer === null || removed) return;
      window.clearTimeout(timer);
      timer = null;
      remaining = Math.max(0, remaining - (Date.now() - startedAt));
      const progress = toast.querySelector(".toast-progress");
      if (progress) progress.style.animationPlayState = "paused";
    };

    const resumeTimer = () => {
      const progress = toast.querySelector(".toast-progress");
      if (progress) progress.style.animationPlayState = "running";
      startTimer();
    };

    toast.querySelector("[data-toast-close]")?.addEventListener("click", dismiss);
    toast.addEventListener("mouseenter", pauseTimer);
    toast.addEventListener("mouseleave", resumeTimer);
    toast.addEventListener("focusin", pauseTimer);
    toast.addEventListener("focusout", resumeTimer);
    startTimer();
  }

  stack.querySelectorAll("[data-toast-initial]").forEach(prepareToast);

  window.showToast = (message, type = "success") => {
    if (!message) return;
    const safeType = Object.prototype.hasOwnProperty.call(icons, type) ? type : "success";
    const toast = document.createElement("div");
    toast.className = "toast-notification toast-" + safeType;
    toast.setAttribute("role", safeType === "error" ? "alert" : "status");
    toast.setAttribute("aria-live", safeType === "error" ? "assertive" : "polite");

    const icon = document.createElement("span");
    icon.className = "toast-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = icons[safeType];

    const text = document.createElement("p");
    text.className = "toast-message";
    text.textContent = String(message);

    const close = document.createElement("button");
    close.className = "toast-close";
    close.type = "button";
    close.setAttribute("aria-label", "Cerrar notificación");
    close.setAttribute("data-toast-close", "");
    close.textContent = "×";

    const progress = document.createElement("span");
    progress.className = "toast-progress";
    progress.setAttribute("aria-hidden", "true");

    toast.append(icon, text, close, progress);
    stack.appendChild(toast);
    prepareToast(toast);
    return toast;
  };

  window.addEventListener("toast:show", event => {
    const detail = event.detail || {};
    window.showToast(detail.message, detail.type);
  });
})();
