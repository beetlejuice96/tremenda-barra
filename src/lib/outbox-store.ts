import type { OutboxItem } from '../types'

const DB_NAME = 'tremenda-barra-outbox'
const DB_VERSION = 1
const STORE_NAME = 'ops'

export interface OutboxStore {
  getAll(): Promise<OutboxItem[]>
  put(item: OutboxItem): Promise<void>
  remove(id: string): Promise<void>
  clear(): Promise<void>
}

export function createMemoryOutboxStore(initial: OutboxItem[] = []): OutboxStore {
  const map = new Map<string, OutboxItem>(
    initial.map((item) => [item.id, structuredClone(item)]),
  )

  return {
    async getAll() {
      return [...map.values()]
        .map((item) => structuredClone(item))
        .sort((a, b) => a.seq - b.seq)
    },
    async put(item) {
      map.set(item.id, structuredClone(item))
    },
    async remove(id) {
      map.delete(id)
    },
    async clear() {
      map.clear()
    },
  }
}

function openOutboxDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('No se pudo abrir IndexedDB'))
  })
}

export function createIndexedDbOutboxStore(): OutboxStore {
  const fallback = createMemoryOutboxStore()
  let dbPromise: Promise<IDBDatabase | null> | null = null

  async function getDb(): Promise<IDBDatabase | null> {
    if (typeof indexedDB === 'undefined') return null
    if (!dbPromise) {
      dbPromise = openOutboxDb().catch(() => null)
    }
    return dbPromise
  }

  async function runTx<T>(
    mode: IDBTransactionMode,
    fn: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T | null> {
    const db = await getDb()
    if (!db) return null
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, mode)
      const store = tx.objectStore(STORE_NAME)
      const req = fn(store)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error ?? new Error('Error en IndexedDB'))
    })
  }

  return {
    async getAll() {
      const result = await runTx('readonly', (store) => store.getAll())
      if (!result) return fallback.getAll()
      return (result as OutboxItem[]).sort((a, b) => a.seq - b.seq)
    },
    async put(item) {
      const db = await getDb()
      if (!db) return fallback.put(item)
      await runTx('readwrite', (store) => store.put(item))
    },
    async remove(id) {
      const db = await getDb()
      if (!db) return fallback.remove(id)
      await runTx('readwrite', (store) => store.delete(id))
    },
    async clear() {
      const db = await getDb()
      if (!db) return fallback.clear()
      await runTx('readwrite', (store) => store.clear())
    },
  }
}
