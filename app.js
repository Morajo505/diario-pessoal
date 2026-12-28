import { deleteEntry, getEntries, saveEntries, saveEntry } from "./storage.js";

const $ = (selector) => document.querySelector(selector);
const entryList = $("#entry-list");
const statusMessage = $("#status-message");
const searchInput = $("#search-input");
const dialog = $("#entry-dialog");
const form = $("#entry-form");
const views = new Set(["all", "favorites", "archive"]);

let entries = [];
let currentView = "all";
let deferredInstallPrompt;
let statusTimeout;

const dateFormatter = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const entryDateFormatter = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function updateClock() {
  const now = new Date();
  $("#clock").textContent = new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now);
  $("#today-date").textContent = dateFormatter.format(now);
  const hour = now.getHours();
  $("#greeting").textContent = hour < 12 ? "BOM DIA" : hour < 18 ? "BOA TARDE" : "BOA NOITE";
}

function showStatus(message, isError = false) {
  window.clearTimeout(statusTimeout);
  statusMessage.textContent = message;
  statusMessage.classList.toggle("is-error", isError);
  if (message) {
    statusTimeout = window.setTimeout(() => {
      statusMessage.textContent = "";
      statusMessage.classList.remove("is-error");
    }, 5000);
  }
}

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function makeAction(label, symbol, action, entry, active = false) {
  const button = createElement("button", `entry-action${active ? " is-favorite" : ""}`, symbol);
  button.type = "button";
  button.dataset.action = action;
  button.dataset.id = entry.id;
  button.setAttribute("aria-label", label);
  button.title = label;
  return button;
}

function makeEntryCard(entry) {
  const article = createElement("article", "entry-card");
  const topLine = createElement("div", "entry-topline");
  topLine.append(createElement("time", "entry-date", entryDateFormatter.format(new Date(entry.updatedAt))));

  const controls = createElement("div", "entry-controls");
  controls.append(makeAction(entry.favorite ? "Remover dos favoritos" : "Adicionar aos favoritos", entry.favorite ? "★" : "☆", "favorite", entry, entry.favorite));
  controls.append(makeAction("Editar registro", "✎", "edit", entry));
  controls.append(makeAction(entry.archived ? "Restaurar do arquivo" : "Arquivar registro", entry.archived ? "↶" : "▤", "archive", entry));
  controls.append(makeAction("Excluir registro", "×", "delete", entry));
  topLine.append(controls);

  article.append(topLine, createElement("h3", "entry-title", entry.title), createElement("p", "entry-content", entry.content));

  const footer = createElement("div", "entry-card-footer");
  const tags = createElement("div", "tag-list");
  for (const tag of entry.tags) tags.append(createElement("span", "tag", `#${tag}`));
  footer.append(tags);
  if (entry.createdAt !== entry.updatedAt) footer.append(createElement("span", "edited-label", "editado"));
  article.append(footer);
  return article;
}

function showEmptyState() {
  const empty = createElement("div", "empty-state");
  const content = createElement("div");
  const symbol = createElement("div", "empty-symbol", currentView === "archive" ? "▤" : currentView === "favorites" ? "☆" : "✳");
  symbol.setAttribute("aria-hidden", "true");
  content.append(symbol);

  const query = searchInput.value.trim();
  const heading = query
    ? "Nenhum resultado encontrado"
    : currentView === "archive"
      ? "Seu arquivo está vazio"
      : currentView === "favorites"
        ? "Sem favoritos por enquanto"
        : "Seu diário começa aqui";
  const description = query
    ? "Tente buscar por outro termo ou tag."
    : currentView === "archive"
      ? "Registros arquivados aparecerão neste espaço."
      : currentView === "favorites"
        ? "Marque um registro com a estrela para encontrá-lo aqui."
        : "Crie seu primeiro registro. Tudo fica salvo neste dispositivo.";
  content.append(createElement("h3", "", heading), createElement("p", "", description));
  empty.append(content);
  entryList.append(empty);
}

function render() {
  const query = searchInput.value.trim().toLocaleLowerCase("pt-BR");
  const visibleEntries = entries
    .filter((entry) => currentView === "archive"
      ? entry.archived
      : !entry.archived && (currentView !== "favorites" || entry.favorite))
    .filter((entry) => !query || [entry.title, entry.content, ...entry.tags]
      .some((value) => value.toLocaleLowerCase("pt-BR").includes(query)))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  entryList.replaceChildren();
  if (visibleEntries.length) {
    for (const entry of visibleEntries) entryList.append(makeEntryCard(entry));
  } else {
    showEmptyState();
  }

  $("#all-count").textContent = String(entries.filter((entry) => !entry.archived).length);
  $("#favorite-count").textContent = String(entries.filter((entry) => entry.favorite && !entry.archived).length);
  $("#archive-count").textContent = String(entries.filter((entry) => entry.archived).length);
  $("#results-label").textContent = `${visibleEntries.length} ${visibleEntries.length === 1 ? "registro" : "registros"}`;
  const titles = { all: "Seus registros", favorites: "Seus favoritos", archive: "Arquivo" };
  const kickers = { all: "SEU ESPAÇO", favorites: "COM ESTRELA", archive: "GUARDADOS" };
  $("#section-title").textContent = titles[currentView];
  $("#section-kicker").textContent = kickers[currentView];
  document.querySelectorAll(".nav-item").forEach((button) => {
    const active = button.dataset.view === currentView;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-current", active ? "page" : "false");
  });
}

function refreshEntries() {
  return getEntries().then((storedEntries) => {
    entries = storedEntries;
    render();
  });
}

function openEntryDialog(entry) {
  form.reset();
  $("#form-error").textContent = "";
  $("#entry-id").value = entry?.id ?? "";
  $("#entry-title").value = entry?.title ?? "";
  $("#entry-content").value = entry?.content ?? "";
  $("#entry-tags").value = entry?.tags.join(", ") ?? "";
  $("#entry-dialog-title").textContent = entry ? "Editar registro" : "Novo registro";
  dialog.showModal();
  $("#entry-title").focus();
}

function parseTags(rawTags) {
  return [...new Set(rawTags.split(",").map((tag) => tag.trim().replace(/^#/, "")).filter(Boolean))];
}

function handleSubmit(event) {
  event.preventDefault();
  const id = $("#entry-id").value;
  const title = $("#entry-title").value.trim();
  const content = $("#entry-content").value.trim();
  const existing = entries.find((entry) => entry.id === id);
  const error = $("#form-error");

  if (!title || !content) {
    error.textContent = "Preencha o título e o conteúdo do registro.";
    return;
  }

  const timestamp = new Date().toISOString();
  const entry = {
    id: existing?.id ?? crypto.randomUUID(),
    title,
    content,
    tags: parseTags($("#entry-tags").value),
    createdAt: existing?.createdAt ?? timestamp,
    updatedAt: timestamp,
    favorite: existing?.favorite ?? false,
    archived: existing?.archived ?? false,
  };

  saveEntry(entry)
    .then(() => refreshEntries())
    .then(() => {
      dialog.close();
      showStatus(existing ? "Registro atualizado neste dispositivo." : "Registro salvo neste dispositivo.");
    })
    .catch((storageError) => {
      error.textContent = `Não foi possível salvar: ${storageError.message}`;
    });
}

function findEntry(id) {
  return entries.find((entry) => entry.id === id);
}

function handleEntryAction(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const entry = findEntry(button.dataset.id);
  if (!entry) return;

  const { action } = button.dataset;
  if (action === "edit") {
    openEntryDialog(entry);
    return;
  }
  if (action === "delete") {
    if (!window.confirm(`Excluir “${entry.title}” permanentemente deste dispositivo?`)) return;
    deleteEntry(entry.id)
      .then(() => refreshEntries())
      .then(() => showStatus("Registro excluído deste dispositivo."))
      .catch((error) => showStatus(`Não foi possível excluir: ${error.message}`, true));
    return;
  }

  const updated = {
    ...entry,
    [action === "favorite" ? "favorite" : "archived"]: action === "favorite" ? !entry.favorite : !entry.archived,
    updatedAt: new Date().toISOString(),
  };
  saveEntry(updated)
    .then(() => refreshEntries())
    .then(() => showStatus(action === "favorite"
      ? updated.favorite ? "Adicionado aos favoritos." : "Removido dos favoritos."
      : updated.archived ? "Registro arquivado." : "Registro restaurado do arquivo."))
    .catch((error) => showStatus(`Não foi possível atualizar: ${error.message}`, true));
}

function isValidEntry(entry) {
  return entry
    && typeof entry.id === "string" && entry.id.length > 0
    && typeof entry.title === "string" && entry.title.trim().length > 0 && entry.title.length <= 120
    && typeof entry.content === "string" && entry.content.trim().length > 0 && entry.content.length <= 20000
    && Array.isArray(entry.tags) && entry.tags.every((tag) => typeof tag === "string")
    && ["createdAt", "updatedAt"].every((key) => typeof entry[key] === "string" && !Number.isNaN(Date.parse(entry[key])))
    && typeof entry.favorite === "boolean" && typeof entry.archived === "boolean";
}

function exportBackup() {
  const backup = {
    format: "diario-pessoal-backup",
    version: 1,
    exportedAt: new Date().toISOString(),
    entries,
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `diario-pessoal-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
  showStatus("Backup JSON exportado. Guarde o arquivo em um local seguro.");
}

async function importBackup(file) {
  if (!file) return;
  try {
    const backup = JSON.parse(await file.text());
    if (backup?.format !== "diario-pessoal-backup" || backup.version !== 1 || !Array.isArray(backup.entries)) {
      throw new Error("Este arquivo não é um backup compatível do Diário Pessoal.");
    }
    if (!backup.entries.every(isValidEntry)) {
      throw new Error("O backup contém registros inválidos. Nenhum dado foi importado.");
    }
    const uniqueEntries = [...new Map(backup.entries.map((entry) => [entry.id, entry])).values()];
    await saveEntries(uniqueEntries);
    await refreshEntries();
    showStatus(`${uniqueEntries.length} ${uniqueEntries.length === 1 ? "registro importado" : "registros importados"}; os registros existentes foram mantidos.`);
  } catch (error) {
    showStatus(`Não foi possível importar o backup: ${error.message}`, true);
  } finally {
    $("#import-file").value = "";
  }
}

function setupInstallPrompt() {
  const installButton = $("#install-button");
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    installButton.hidden = false;
  });
  installButton.addEventListener("click", async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = undefined;
    installButton.hidden = true;
  });
  window.addEventListener("appinstalled", () => {
    installButton.hidden = true;
    showStatus("Diário Pessoal instalado.");
  });
}

document.querySelectorAll(".nav-item").forEach((button) => {
  button.addEventListener("click", () => {
    if (!views.has(button.dataset.view)) return;
    currentView = button.dataset.view;
    render();
  });
});

$("#new-entry-button").addEventListener("click", () => openEntryDialog());
$("#close-dialog").addEventListener("click", () => dialog.close());
$("#cancel-dialog").addEventListener("click", () => dialog.close());
form.addEventListener("submit", handleSubmit);
entryList.addEventListener("click", handleEntryAction);
searchInput.addEventListener("input", render);
$("#export-button").addEventListener("click", exportBackup);
$("#import-button").addEventListener("click", () => $("#import-file").click());
$("#import-file").addEventListener("change", (event) => importBackup(event.target.files?.[0]));
document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    searchInput.focus();
  }
});

updateClock();
window.setInterval(updateClock, 1000);
setupInstallPrompt();
refreshEntries().catch((error) => showStatus(`Não foi possível carregar os registros: ${error.message}`, true));

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      console.error("Falha ao preparar o modo offline:", error);
    });
  });
}
