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
  const completion = transactionToPromise(transaction);

  try {
    const result = await requestToPromise(
      transaction.objectStore(storeName).get(id)
    );

    await completion;
    return result;
  } catch (error) {
    await completion.catch(() => {});
    throw error;
  }
}

export async function getAllRecords(storeName) {
  const database = await openDatabase();
  const transaction = database.transaction(storeName, "readonly");
  const completion = transactionToPromise(transaction);

  try {
    const result = await requestToPromise(
      transaction.objectStore(storeName).getAll()
    );

    await completion;
    return result;
  } catch (error) {
    await completion.catch(() => {});
    throw error;
  }
}

export async function saveRecord(storeName, record) {
  if (!record || record.id === undefined || record.id === null) {
    throw new Error("A saved record must have an id.");
  }

  const database = await openDatabase();
  const transaction = database.transaction(storeName, "readwrite");
  const completion = transactionToPromise(transaction);

  try {
    transaction.objectStore(storeName).put(record);
    await completion;
    return record;
  } catch (error) {
    await completion.catch(() => {});
    throw error;
  }
}

export async function deleteRecord(storeName, id) {
  const database = await openDatabase();
  const transaction = database.transaction(storeName, "readwrite");
  const completion = transactionToPromise(transaction);

  try {
    transaction.objectStore(storeName).delete(id);
    await completion;
  } catch (error) {
    await completion.catch(() => {});
    throw error;
  }
}

export async function clearStore(storeName) {
  const database = await openDatabase();
  const transaction = database.transaction(storeName, "readwrite");
  const completion = transactionToPromise(transaction);

  try {
    transaction.objectStore(storeName).clear();
    await completion;
  } catch (error) {
    await completion.catch(() => {});
    throw error;
  }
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
    try {
      transaction.abort();
    } catch {
      // The transaction may already have completed or aborted.
    }

    await completion.catch(() => {});
    throw error;
  }
}