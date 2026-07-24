import { ref } from 'vue'

const DB_NAME = 'farm_management_db'
const DB_VERSION = 2

interface StoreConfig {
  name: string
  keyPath: string
  indexes?: { name: string; keyPath: string; unique?: boolean }[]
}

const STORES: StoreConfig[] = [
  {
    name: 'users',
    keyPath: 'id',
    indexes: [{ name: 'username', keyPath: 'username', unique: true }]
  },
  {
    name: 'plots',
    keyPath: 'id',
    indexes: [
      { name: 'name', keyPath: 'name' },
      { name: 'status', keyPath: 'status' }
    ]
  },
  {
    name: 'planting_plans',
    keyPath: 'id',
    indexes: [
      { name: 'plotId', keyPath: 'plotId' },
      { name: 'status', keyPath: 'status' },
      { name: 'crop', keyPath: 'crop' }
    ]
  },
  {
    name: 'inventories',
    keyPath: 'id',
    indexes: [
      { name: 'name', keyPath: 'name' },
      { name: 'category', keyPath: 'category' }
    ]
  },
  {
    name: 'inventory_records',
    keyPath: 'id',
    indexes: [
      { name: 'inventoryId', keyPath: 'inventoryId' },
      { name: 'type', keyPath: 'type' },
      { name: 'date', keyPath: 'date' },
      { name: 'harvestRecordId', keyPath: 'harvestRecordId' },
      { name: 'planId', keyPath: 'planId' }
    ]
  },
  {
    name: 'harvest_records',
    keyPath: 'id',
    indexes: [
      { name: 'planId', keyPath: 'planId' },
      { name: 'plotId', keyPath: 'plotId' },
      { name: 'crop', keyPath: 'crop' },
      { name: 'harvestDate', keyPath: 'harvestDate' }
    ]
  }
]

export function useIndexedDB() {
  const dbInstance = ref<IDBDatabase | null>(null)
  const isReady = ref(false)
  const isInitialized = ref(false)

  function openDB(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      if (dbInstance.value) {
        resolve(dbInstance.value)
        return
      }

      const request = indexedDB.open(DB_NAME, DB_VERSION)

      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        dbInstance.value = request.result
        isReady.value = true
        resolve(request.result)
      }

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result

        STORES.forEach((store) => {
          if (db.objectStoreNames.contains(store.name)) {
            db.deleteObjectStore(store.name)
          }
          const objectStore = db.createObjectStore(store.name, {
            keyPath: store.keyPath
          })
          store.indexes?.forEach((idx) => {
            objectStore.createIndex(idx.name, idx.keyPath, {
              unique: idx.unique || false
            })
          })
        })
      }
    })
  }

  function closeDB() {
    if (dbInstance.value) {
      dbInstance.value.close()
      dbInstance.value = null
      isReady.value = false
    }
  }

  function getAll<T>(storeName: string): Promise<T[]> {
    return new Promise(async (resolve, reject) => {
      const db = await openDB()
      const transaction = db.transaction(storeName, 'readonly')
      const store = transaction.objectStore(storeName)
      const request = store.getAll()

      request.onsuccess = () => resolve(request.result as T[])
      request.onerror = () => reject(request.error)
    })
  }

  function get<T>(storeName: string, key: string): Promise<T | null> {
    return new Promise(async (resolve, reject) => {
      const db = await openDB()
      const transaction = db.transaction(storeName, 'readonly')
      const store = transaction.objectStore(storeName)
      const request = store.get(key)

      request.onsuccess = () => resolve((request.result as T) || null)
      request.onerror = () => reject(request.error)
    })
  }

  function add<T>(storeName: string, data: T): Promise<T> {
    return new Promise(async (resolve, reject) => {
      const db = await openDB()
      const transaction = db.transaction(storeName, 'readwrite')
      const store = transaction.objectStore(storeName)
      const request = store.add(data)

      request.onsuccess = () => resolve(data)
      request.onerror = () => reject(request.error)
    })
  }

  function put<T>(storeName: string, data: T): Promise<T> {
    return new Promise(async (resolve, reject) => {
      const db = await openDB()
      const transaction = db.transaction(storeName, 'readwrite')
      const store = transaction.objectStore(storeName)
      const request = store.put(data)

      request.onsuccess = () => resolve(data)
      request.onerror = () => reject(request.error)
    })
  }

  function remove(storeName: string, key: string): Promise<void> {
    return new Promise(async (resolve, reject) => {
      const db = await openDB()
      const transaction = db.transaction(storeName, 'readwrite')
      const store = transaction.objectStore(storeName)
      const request = store.delete(key)

      request.onsuccess = () => resolve()
      request.onerror = () => reject(request.error)
    })
  }

  function getByIndex<T>(
    storeName: string,
    indexName: string,
    value: any
  ): Promise<T[]> {
    return new Promise(async (resolve, reject) => {
      const db = await openDB()
      const transaction = db.transaction(storeName, 'readonly')
      const store = transaction.objectStore(storeName)
      const index = store.index(indexName)
      const request = index.getAll(value)

      request.onsuccess = () => resolve(request.result as T[])
      request.onerror = () => reject(request.error)
    })
  }

  function bulkAdd<T>(storeName: string, data: T[]): Promise<T[]> {
    return new Promise(async (resolve, reject) => {
      const db = await openDB()
      const transaction = db.transaction(storeName, 'readwrite')
      const store = transaction.objectStore(storeName)

      let completed = 0
      let hasError = false
      data.forEach((item) => {
        const request = store.add(item)
        request.onsuccess = () => {
          completed++
          if (completed === data.length && !hasError) {
            resolve(data)
          }
        }
        request.onerror = () => {
          if (!hasError) {
            hasError = true
            reject(request.error)
          }
        }
      })
    })
  }

  function bulkPut<T>(storeName: string, data: T[]): Promise<T[]> {
    return new Promise(async (resolve, reject) => {
      const db = await openDB()
      const transaction = db.transaction(storeName, 'readwrite')
      const store = transaction.objectStore(storeName)

      let completed = 0
      let hasError = false
      data.forEach((item) => {
        const request = store.put(item)
        request.onsuccess = () => {
          completed++
          if (completed === data.length && !hasError) {
            resolve(data)
          }
        }
        request.onerror = () => {
          if (!hasError) {
            hasError = true
            reject(request.error)
          }
        }
      })
    })
  }

  function executeTransaction(
    storeNames: string[],
    mode: 'readonly' | 'readwrite',
    callback: (stores: IDBObjectStore[]) => Promise<void>
  ): Promise<void> {
    return new Promise(async (resolve, reject) => {
      const db = await openDB()
      const transaction = db.transaction(storeNames, mode)

      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)

      const stores = storeNames.map(name => transaction.objectStore(name))
      try {
        await callback(stores)
      } catch (e) {
        transaction.abort()
        reject(e)
      }
    })
  }

  function checkAndInitialize(initFn: () => Promise<void>): Promise<void> {
    return new Promise(async (resolve, reject) => {
      if (isInitialized.value) {
        resolve()
        return
      }

      try {
        const db = await openDB()
        const transaction = db.transaction('users', 'readonly')
        const store = transaction.objectStore('users')
        const countRequest = store.count()

        countRequest.onsuccess = async () => {
          if (countRequest.result === 0) {
            await initFn()
          }
          isInitialized.value = true
          resolve()
        }
        countRequest.onerror = () => reject(countRequest.error)
      } catch (e) {
        reject(e)
      }
    })
  }

  return {
    isReady,
    isInitialized,
    openDB,
    closeDB,
    getAll,
    get,
    add,
    put,
    remove,
    getByIndex,
    bulkAdd,
    bulkPut,
    executeTransaction,
    checkAndInitialize
  }
}
