import { Injectable } from '@angular/core';

const DATABASE_NAME = 'ai-enhanced-cdms-mobile';
const DATABASE_VERSION = 1;

type StoreName = 'metadata' | 'observations' | 'session' | 'syncQueue';

@Injectable({ providedIn: 'root' })
export class IndexedDbService {
  private dbPromise?: Promise<IDBDatabase>;
  private readonly memoryStore = new Map<StoreName, Map<IDBValidKey, unknown>>([
    ['metadata', new Map()],
    ['observations', new Map()],
    ['session', new Map()],
    ['syncQueue', new Map()],
  ]);

  private openDatabase(): Promise<IDBDatabase> {
    if (typeof indexedDB === 'undefined') {
      return Promise.reject(new Error('IndexedDB is not available in this environment.'));
    }

    if (!this.dbPromise) {
      this.dbPromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);

        request.onupgradeneeded = () => {
          const database = request.result;

          if (!database.objectStoreNames.contains('metadata')) {
            database.createObjectStore('metadata', { keyPath: 'key' });
          }

          if (!database.objectStoreNames.contains('session')) {
            database.createObjectStore('session', { keyPath: 'key' });
          }

          if (!database.objectStoreNames.contains('observations')) {
            database.createObjectStore('observations', { keyPath: 'id' });
          }

          if (!database.objectStoreNames.contains('syncQueue')) {
            database.createObjectStore('syncQueue', { keyPath: 'id' });
          }
        };

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }

    return this.dbPromise;
  }

  async getAll<T>(storeName: StoreName): Promise<T[]> {
    if (typeof indexedDB === 'undefined') {
      return [...this.memoryStore.get(storeName)!.values()] as T[];
    }

    return this.runTransaction<T[]>(storeName, 'readonly', (store) => store.getAll());
  }

  async getByKey<T>(storeName: StoreName, key: IDBValidKey): Promise<T | undefined> {
    if (typeof indexedDB === 'undefined') {
      return this.memoryStore.get(storeName)!.get(key) as T | undefined;
    }

    const result = await this.runTransaction<T | undefined>(storeName, 'readonly', (store) =>
      store.get(key),
    );
    return result ?? undefined;
  }

  async put<T>(storeName: StoreName, value: T): Promise<void> {
    if (typeof indexedDB === 'undefined') {
      const key = this.extractKey(value);
      this.memoryStore.get(storeName)!.set(key, value);
      return;
    }

    await this.runTransaction(storeName, 'readwrite', (store) => store.put(value));
  }

  async delete(storeName: StoreName, key: IDBValidKey): Promise<void> {
    if (typeof indexedDB === 'undefined') {
      this.memoryStore.get(storeName)!.delete(key);
      return;
    }

    await this.runTransaction(storeName, 'readwrite', (store) => store.delete(key));
  }

  async count(storeName: StoreName): Promise<number> {
    if (typeof indexedDB === 'undefined') {
      return this.memoryStore.get(storeName)!.size;
    }

    return this.runTransaction<number>(storeName, 'readonly', (store) => store.count());
  }

  async clear(storeName: StoreName): Promise<void> {
    if (typeof indexedDB === 'undefined') {
      this.memoryStore.get(storeName)!.clear();
      return;
    }

    await this.runTransaction(storeName, 'readwrite', (store) => store.clear());
  }

  private async runTransaction<T>(
    storeName: StoreName,
    mode: IDBTransactionMode,
    operation: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const database = await this.openDatabase();

    return new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(storeName, mode);
      const store = transaction.objectStore(storeName);
      const request = operation(store);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  private extractKey<T>(value: T): IDBValidKey {
    if (typeof value === 'object' && value !== null) {
      const record = value as Record<string, unknown>;
      const key = record['id'] ?? record['key'];

      if (typeof key === 'string' || typeof key === 'number' || key instanceof Date) {
        return key;
      }
    }

    throw new Error('Value is missing a supported id/key property.');
  }
}
