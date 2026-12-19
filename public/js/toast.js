(() => {
  const toast = document.querySelector("[data-toast]");
  if (!toast) return;

  let dismissTimer;
  const dismiss = () => {
    toast.classList.add("toast-hiding");
    window.setTimeout(() => toast.remove(), 220);
  };

  const startTimer = () => {
    window.clearTimeout(dismissTimer);
    dismissTimer = window.setTimeout(dismiss, 3800);
  };

  toast.querySelector("[data-toast-close]")?.addEventListener("click", () => {
    window.clearTimeout(dismissTimer);
    dismiss();
  });

  toast.addEventListener("mouseenter", () => window.clearTimeout(dismissTimer));
  toast.addEventListener("mouseleave", startTimer);
  startTimer();
})();
