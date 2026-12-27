(() => {
  document.querySelectorAll("[data-delivery-date-picker]").forEach((picker) => {
    const input = picker.querySelector("[data-delivery-date-input]");
    if (!input) return;

    let workDays = [1, 2, 3, 4, 5];
    let holidays = new Set();
    try {
      const parsedDays = JSON.parse(picker.dataset.workDays || "[]");
      if (Array.isArray(parsedDays) && parsedDays.length) workDays = parsedDays.map(Number);
      holidays = new Set(JSON.parse(picker.dataset.holidays || "[]"));
    } catch {
      // Si la configuración no se puede leer, se conserva el calendario hábil estándar.
    }

    const baseDate = picker.dataset.baseDate || input.min;
    const buttons = Array.from(picker.querySelectorAll("[data-delivery-days]"));
    const noDateButton = picker.querySelector("[data-delivery-no-date]");

    function addWorkingDays(amount) {
      const parts = baseDate.split("-").map(Number);
      const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12));
      let counted = 0;
      let safety = 0;

      while (counted < amount && safety < 1000) {
        date.setUTCDate(date.getUTCDate() + 1);
        safety += 1;
        const weekday = date.getUTCDay() === 0 ? 7 : date.getUTCDay();
        const key = date.getUTCFullYear() + "-" +
          String(date.getUTCMonth() + 1).padStart(2, "0") + "-" +
          String(date.getUTCDate()).padStart(2, "0");

        if (workDays.includes(weekday) && !holidays.has(key)) counted += 1;
      }

      return date.getUTCFullYear() + "-" +
        String(date.getUTCMonth() + 1).padStart(2, "0") + "-" +
        String(date.getUTCDate()).padStart(2, "0");
    }

    noDateButton?.addEventListener("click", () => {
      input.value = "";
      input.dispatchEvent(new Event("change", { bubbles: true }));
      buttons.forEach((item) => item.classList.remove("is-active"));
      noDateButton.classList.add("is-active");
    });

    buttons.forEach((button) => {
      button.addEventListener("click", () => {
        const days = Number(button.dataset.deliveryDays);
        if (!Number.isInteger(days) || days <= 0) return;
        input.value = addWorkingDays(days);
        input.dispatchEvent(new Event("change", { bubbles: true }));
        buttons.forEach((item) => item.classList.toggle("is-active", item === button));
      });
    });

    function syncQuickOptions() {
      if (input.value) {
        buttons.forEach((button) => button.classList.remove("is-active"));
        noDateButton?.classList.remove("is-active");
      } else {
        buttons.forEach((button) => button.classList.remove("is-active"));
        noDateButton?.classList.add("is-active");
      }
    }
    input.addEventListener("change", syncQuickOptions);
    picker.closest("form")?.addEventListener("reset", () => requestAnimationFrame(syncQuickOptions));
    syncQuickOptions();
  });
})();
