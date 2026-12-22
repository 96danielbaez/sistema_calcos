// Calendario argentino. Los feriados nacionales se calculan por ley y los
// turísticos/especiales se agregan únicamente cuando fueron publicados oficialmente.
function addDays(date, amount) {
  const result = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  result.setUTCDate(result.getUTCDate() + amount);
  return result;
}
function key(date) {
  return date.toISOString().slice(0, 10);
}
function easterSunday(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}
function mondayTransfer(date) {
  const day = date.getUTCDay();
  if (day === 2 || day === 3) return addDays(date, -day + 1);
  if (day === 4 || day === 5) return addDays(date, 8 - day);
  return date;
}
function feriadosArgentina(year, provincia = "Buenos Aires") {
  const result = [];
  const add = (date, nombre, tipo = "feriado", alcance = "Nacional") => {
    const fecha = typeof date === "string" ? date : key(date);
    const existing = result.find(item => item.fecha === fecha);
    if (existing) {
      if (existing.tipo === "feriado" && tipo === "no-laborable") return;
      if (existing.tipo === "no-laborable" && tipo === "feriado") Object.assign(existing, { nombre, tipo, alcance });
      return;
    }
    result.push({ fecha, nombre, tipo, alcance });
  };
  const fixed = [
    ["01-01", "Año Nuevo"], ["03-24", "Día Nacional de la Memoria por la Verdad y la Justicia"],
    ["04-02", "Día del Veterano y de los Caídos en la Guerra de Malvinas"],
    ["05-01", "Día del Trabajo"], ["05-25", "Día de la Revolución de Mayo"],
    ["06-20", "Paso a la Inmortalidad del General Manuel Belgrano"],
    ["07-09", "Día de la Independencia"], ["12-08", "Inmaculada Concepción de María"],
    ["12-25", "Navidad"]
  ];
  fixed.forEach(([date, name]) => add(`${year}-${date}`, name));

  const easter = easterSunday(year);
  add(addDays(easter, -48), "Carnaval");
  add(addDays(easter, -47), "Carnaval");
  add(addDays(easter, -3), "Jueves Santo", "no-laborable");
  add(addDays(easter, -2), "Viernes Santo");

  add(mondayTransfer(new Date(Date.UTC(year, 5, 17))), "Paso a la Inmortalidad del General Martín Miguel de Güemes");
  add(mondayTransfer(new Date(Date.UTC(year, 7, 17))), "Paso a la Inmortalidad del General José de San Martín");
  add(mondayTransfer(new Date(Date.UTC(year, 9, 12))), "Día del Respeto a la Diversidad Cultural");
  add(mondayTransfer(new Date(Date.UTC(year, 10, 20))), "Día de la Soberanía Nacional");

  // Fechas turísticas y feriados especiales confirmados oficialmente para 2026.
  if (year === 2026) {
    add("2026-03-23", "Día no laborable con fines turísticos", "no-laborable");
    add("2026-07-10", "Día no laborable con fines turísticos", "no-laborable");
    add("2026-12-07", "Día no laborable con fines turísticos", "no-laborable");
    add("2026-11-09", "Feriado especial por visita oficial", "feriado");
    if (provincia === "Buenos Aires") {
      add("2026-11-11", "Feriado especial de la Provincia de Buenos Aires", "feriado", "Provincia de Buenos Aires");
    }
  }

  const unique = new Map();
  result.forEach(item => unique.set(item.fecha + "|" + item.nombre, item));
  return [...unique.values()].sort((a, b) => a.fecha.localeCompare(b.fecha));
}
module.exports = feriadosArgentina;
