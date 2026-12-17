const key = "colombaire_frecuencias_v1";
const search = document.getElementById("frequency-search");
const list = document.getElementById("frequency-list");
const status = document.getElementById("frequency-status");
const dialog = document.getElementById("frequency-dialog");
const form = document.getElementById("frequency-form");
const title = document.getElementById("form-title");
const town = document.getElementById("frequency-town");
const mhz = document.getElementById("frequency-mhz");
const channel = document.getElementById("frequency-channel");
const note = document.getElementById("frequency-note");
const error = document.getElementById("frequency-error");
const numberFormat = new Intl.NumberFormat("es-ES", {useGrouping: false, maximumFractionDigits: 6});
let editing = null;

function readFrequencies() {
  const stored = JSON.parse(localStorage.getItem(key) || "[]");
  if (!Array.isArray(stored)) throw new Error("Formato de frecuencias desconocido");
  return stored;
}

function normalize(value) {
  return String(value ?? "").toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/,/g, ".");
}

function render() {
  let records;
  try {
    records = readFrequencies();
  } catch {
    list.replaceChildren();
    status.textContent = "No se pudieron leer las frecuencias guardadas.";
    return;
  }
  const terms = normalize(search.value).trim().split(/\s+/).filter(Boolean);
  const matched = records.filter(record =>
    terms.every(term => normalize(`${record.town} ${record.mhz} ${record.channel} ${record.note}`).includes(term)));
  matched.sort((a, b) => a.town.localeCompare(b.town, "es") || a.mhz - b.mhz);

  list.replaceChildren(...matched.map(record => {
    const row = document.createElement("li");
    const content = document.createElement("div");
    const heading = document.createElement("h3");
    const value = document.createElement("p");
    const edit = document.createElement("button");
    heading.textContent = record.town;
    value.textContent = numberFormat.format(record.mhz) + " MHz" + (record.channel ? " · Canal " + record.channel : "");
    content.append(heading, value);
    if (record.note) {
      const details = document.createElement("p");
      details.textContent = record.note;
      content.append(details);
    }
    edit.className = "secondary";
    edit.textContent = "Editar";
    edit.setAttribute("aria-label", `Editar ${record.town}, ${numberFormat.format(record.mhz)} MHz`);
    edit.addEventListener("click", () => openForm(record));
    row.append(content, edit);
    return row;
  }));

  status.textContent = !records.length ? "Todavía no hay frecuencias guardadas."
    : !matched.length ? "Ninguna frecuencia coincide con la búsqueda." : "";
}

function openForm(record) {
  form.reset();
  editing = record?.id ?? null;
  title.textContent = editing ? "Editar frecuencia" : "Añadir frecuencia";
  town.value = record?.town ?? "";
  mhz.value = record ? numberFormat.format(record.mhz) : "";
  channel.value = record?.channel ?? "";
  note.value = record?.note ?? "";
  error.textContent = "";
  dialog.showModal();
}

form.addEventListener("submit", event => {
  event.preventDefault();
  const townName = town.value.trim().replace(/\s+/g, " ");
  const input = mhz.value.trim().replace(",", ".");
  if (!townName || !/^\d+(?:\.\d{1,6})?$/.test(input) || Number(input) <= 0) {
    error.textContent = "Indica el municipio y una frecuencia válida en MHz.";
    return;
  }
  const record = {
    id: editing || crypto.randomUUID(),
    town: townName,
    mhz: Number(input),
    channel: channel.value.trim(),
    note: note.value.trim(),
  };
  try {
    const records = readFrequencies();
    if (records.some(saved => saved.id !== editing && normalize(saved.town) === normalize(record.town) && saved.mhz === record.mhz)) {
      error.textContent = "Ya hay una frecuencia igual para ese municipio.";
      return;
    }
    localStorage.setItem(key, JSON.stringify([...records.filter(saved => saved.id !== editing), record]));
  } catch {
    error.textContent = "No se pudo guardar la frecuencia en este dispositivo.";
    return;
  }
  search.value = "";
  dialog.close();
  render();
});

search.addEventListener("input", render);
document.getElementById("add-frequency").addEventListener("click", () => openForm());
document.getElementById("cancel-frequency").addEventListener("click", () => dialog.close());
window.addEventListener("storage", event => { if (event.key === key || event.key === null) render(); });
render();
