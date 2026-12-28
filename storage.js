const DATABASE_NAME = "diario-pessoal";
const DATABASE_VERSION = 1;
const ENTRY_STORE = "entries";

let databasePromise;

function openDatabase() {
  if (databasePromise) return databasePromise;

  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(ENTRY_STORE)) {
        const store = database.createObjectStore(ENTRY_STORE, { keyPath: "id" });
        store.createIndex("createdAt", "createdAt");
        store.createIndex("updatedAt", "updatedAt");
        store.createIndex("archived", "archived");
        store.createIndex("favorite", "favorite");
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      databasePromise = undefined;
      reject(request.error ?? new Error("Não foi possível abrir o armazenamento local."));
    };
    request.onblocked = () => reject(new Error("O armazenamento está sendo atualizado em outra aba."));
  });

  return databasePromise;
}

function transact(mode, operation) {
  return openDatabase().then((database) => new Promise((resolve, reject) => {
    const transaction = database.transaction(ENTRY_STORE, mode);
    const store = transaction.objectStore(ENTRY_STORE);
    let result;

    try {
      result = operation(store);
    } catch (error) {
      transaction.abort();
      reject(error);
      return;
    }

    transaction.oncomplete = () => resolve(result);
    transaction.onerror = () => reject(transaction.error ?? new Error("Falha ao acessar os registros."));
    transaction.onabort = () => reject(transaction.error ?? new Error("A operação local foi cancelada."));
  }));
}

export function getEntries() {
  return openDatabase().then((database) => new Promise((resolve, reject) => {
    const request = database.transaction(ENTRY_STORE, "readonly").objectStore(ENTRY_STORE).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Não foi possível carregar os registros."));
  }));
}

export function saveEntry(entry) {
  return transact("readwrite", (store) => store.put(entry));
}

export function deleteEntry(id) {
  return transact("readwrite", (store) => store.delete(id));
}

export function saveEntries(entries) {
  return transact("readwrite", (store) => {
    for (const entry of entries) store.put(entry);
  });
}
