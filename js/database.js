const DATABASE_NAME = "forest-of-chance";
const DATABASE_VERSION = 1;

const STORE_NAMES = [
  "players",
  "photos",
  "settings",
  "sessions",
  "replay",
  "customPrompts",
  "packs"
];

let databasePromise;

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionToPromise(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => {
      reject(transaction.error || new Error("Database transaction aborted."));
    };
    transaction.onerror = () => {
      reject(transaction.error || new Error("Database transaction failed."));
    };
  });
}

export function openDatabase() {
  if (databasePromise) return databasePromise;

  databasePromise = new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("This browser does not support IndexedDB."));
      return;
    }

    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;

      STORE_NAMES.forEach(storeName => {
        if (!database.objectStoreNames.contains(storeName)) {
          database.createObjectStore(storeName, { keyPath: "id" });
        }
      });
    };

    request.onsuccess = () => {
      const database = request.result;

      database.onversionchange = () => {
        database.close();
        databasePromise = null;
      };

      resolve(database);
    };

    request.onerror = () => {
      databasePromise = null;
      reject(request.error || new Error("Could not open the database."));
    };

    request.onblocked = () => {
      console.warn("Database upgrade is waiting for another open app tab.");
    };
  });

  return databasePromise;
}

export async function getRecord(storeName, id) {
  const database = await openDatabase();
  const transaction = database.transaction(storeName, "readonly");
  const result = await requestToPromise(
    transaction.objectStore(storeName).get(id)
  );

  await transactionToPromise(transaction);
  return result;
}

export async function getAllRecords(storeName) {
  const database = await openDatabase();
  const transaction = database.transaction(storeName, "readonly");
  const result = await requestToPromise(
    transaction.objectStore(storeName).getAll()
  );

  await transactionToPromise(transaction);
  return result;
}

export async function saveRecord(storeName, record) {
  if (!record || record.id === undefined || record.id === null) {
    throw new Error("A saved record must have an id.");
  }

  const database = await openDatabase();
  const transaction = database.transaction(storeName, "readwrite");

  transaction.objectStore(storeName).put(record);

  await transactionToPromise(transaction);
  return record;
}

export async function deleteRecord(storeName, id) {
  const database = await openDatabase();
  const transaction = database.transaction(storeName, "readwrite");

  transaction.objectStore(storeName).delete(id);

  await transactionToPromise(transaction);
}

export async function clearStore(storeName) {
  const database = await openDatabase();
  const transaction = database.transaction(storeName, "readwrite");

  transaction.objectStore(storeName).clear();

  await transactionToPromise(transaction);
}

export async function runTransaction(storeNames, mode, operation) {
  const database = await openDatabase();
  const transaction = database.transaction(storeNames, mode);
  const completion = transactionToPromise(transaction);

  const stores = Object.fromEntries(
    storeNames.map(storeName => [
      storeName,
      transaction.objectStore(storeName)
    ])
  );

  try {
    const result = await operation(stores, requestToPromise);
    await completion;
    return result;
  } catch (error) {
    if (transaction.readyState !== "done") {
      transaction.abort();
    }

    await completion.catch(() => {});
    throw error;
  }
}