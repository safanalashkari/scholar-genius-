

const DB_NAME = 'ScholarGeniusDB';
const DB_VERSION = 3; // Upgraded to v3 for Summaries and Citations

export interface DBConfig {
  name: string;
  version: number;
  stores: { [key: string]: string };
}

const config: DBConfig = {
  name: DB_NAME,
  version: DB_VERSION,
  stores: {
    users: 'username',
    reports: 'id',
    analytics: 'id',
    sessions: 'id',
    summaries: 'id', // New store
    citations: 'id'  // New store
  }
};

// Singleton instance to hold the open connection
let dbInstance: IDBDatabase | null = null;
// Promise to track pending connection attempts (prevents race conditions)
let connectionPromise: Promise<IDBDatabase> | null = null;

export const getDB = (): Promise<IDBDatabase> => {
  // 1. If we have a valid open connection, return it immediately.
  if (dbInstance) return Promise.resolve(dbInstance);

  // 2. If a connection is already being established, return that promise.
  if (connectionPromise) return connectionPromise;

  // 3. Otherwise, start a new connection attempt.
  connectionPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(config.name, config.version);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      Object.entries(config.stores).forEach(([storeName, keyPath]) => {
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName, { keyPath });
        }
      });
    };

    request.onsuccess = () => {
      const db = request.result;
      dbInstance = db;
      connectionPromise = null; // Clear the pending promise

      // Robustness: Handle unexpected closures (e.g., browser gc, user clearing data)
      db.onclose = () => {
        console.warn("IndexedDB connection closed unexpectedly. Resetting instance.");
        dbInstance = null;
      };

      // Robustness: Handle version changes (e.g., another tab upgrades the DB)
      db.onversionchange = () => {
        console.warn("IndexedDB version change detected. Closing connection.");
        db.close();
        dbInstance = null;
      };

      resolve(db);
    };

    request.onerror = () => {
      connectionPromise = null; // Clear promise so we can retry later
      reject(request.error);
    };
  });

  return connectionPromise;
};

// Generic Transaction Helper
const performTransaction = async <T>(
  storeName: string, 
  mode: IDBTransactionMode, 
  callback: (store: IDBObjectStore) => IDBRequest<T> | void
): Promise<T> => {
  const db = await getDB();
  
  return new Promise((resolve, reject) => {
    let transaction: IDBTransaction;
    try {
      transaction = db.transaction(storeName, mode);
    } catch (e) {
      // If the transaction fails creation (e.g. "Database is closing"), force reset the instance.
      console.error("Transaction creation failed. Resetting DB connection.", e);
      dbInstance = null;
      reject(e);
      return;
    }

    const store = transaction.objectStore(storeName);
    const request = callback(store);

    transaction.oncomplete = () => {
      if (request) {
        resolve((request as IDBRequest).result);
      } else {
        resolve(undefined as any);
      }
    };
    
    transaction.onerror = () => reject(transaction.error);
  });
};

export const dbService = {
  getAll: async <T>(storeName: string): Promise<T[]> => {
    return performTransaction<T[]>(storeName, 'readonly', (store) => store.getAll());
  },

  get: async <T>(storeName: string, key: string): Promise<T | undefined> => {
    return performTransaction<T>(storeName, 'readonly', (store) => store.get(key));
  },

  add: async <T>(storeName: string, item: T): Promise<IDBValidKey> => {
    return performTransaction<IDBValidKey>(storeName, 'readwrite', (store) => store.put(item));
  },

  delete: async (storeName: string, key: string): Promise<void> => {
    return performTransaction<void>(storeName, 'readwrite', (store) => store.delete(key));
  },
  
  clear: async (storeName: string): Promise<void> => {
    return performTransaction<void>(storeName, 'readwrite', (store) => store.clear());
  }
};