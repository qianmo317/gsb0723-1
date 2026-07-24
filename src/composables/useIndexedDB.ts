import { ref } from 'vue'

const DB_NAME = 'farm_management_db'
const DB_VERSION = 6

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
      { name: 'date', keyPath: 'date' }
    ]
  },
  {
    name: 'harvest_records',
    keyPath: 'id',
    indexes: [
      { name: 'plotId', keyPath: 'plotId' },
      { name: 'planId', keyPath: 'planId' },
      { name: 'crop', keyPath: 'crop' },
      { name: 'harvestDate', keyPath: 'harvestDate' }
    ]
  }
]

function migrateInventoryV1toV2(data: any): any {
  if (data.nature) return data
  return {
    ...data,
    nature: data.category === 'tool' ? 'equipment' : 'consumable',
    usageCount: data.usageCount || 0
  }
}

function migratePlantingPlanV1toV2(data: any): any {
  if (data.plannedInputs !== undefined) return data
  return {
    ...data,
    plannedInputs: []
  }
}

function migrateHarvestRecordV1toV2(data: any): any {
  if (data.deductions !== undefined) return data
  return {
    ...data,
    isFinal: data.isFinal ?? false,
    deductions: [],
    equipmentUsage: [],
    costOverrun: false
  }
}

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
        const oldVersion = event.oldVersion

        STORES.forEach((store) => {
          if (!db.objectStoreNames.contains(store.name)) {
            const objectStore = db.createObjectStore(store.name, {
              keyPath: store.keyPath
            })
            store.indexes?.forEach((idx) => {
              objectStore.createIndex(idx.name, idx.keyPath, {
                unique: idx.unique || false
              })
            })
          } else {
            const transaction = (event.target as IDBOpenDBRequest).transaction!
            const objectStore = transaction.objectStore(store.name)
            store.indexes?.forEach((idx) => {
              if (!objectStore.indexNames.contains(idx.name)) {
                objectStore.createIndex(idx.name, idx.keyPath, {
                  unique: idx.unique || false
                })
              }
            })
          }
        })

        if (oldVersion < 2) {
          const transaction = (event.target as IDBOpenDBRequest).transaction!

          const invStore = transaction.objectStore('inventories')
          const invRequest = invStore.getAll()
          invRequest.onsuccess = () => {
            invRequest.result.forEach((item: any) => {
              const migrated = migrateInventoryV1toV2(item)
              if (migrated !== item) {
                invStore.put(migrated)
              }
            })
          }

          const planStore = transaction.objectStore('planting_plans')
          const planRequest = planStore.getAll()
          planRequest.onsuccess = () => {
            planRequest.result.forEach((item: any) => {
              const migrated = migratePlantingPlanV1toV2(item)
              if (migrated !== item) {
                planStore.put(migrated)
              }
            })
          }

          const harvestStore = transaction.objectStore('harvest_records')
          if (!harvestStore.indexNames.contains('planId')) {
            harvestStore.createIndex('planId', 'planId', { unique: false })
          }
          const harvestRequest = harvestStore.getAll()
          harvestRequest.onsuccess = () => {
            harvestRequest.result.forEach((item: any) => {
              const migrated = migrateHarvestRecordV1toV2(item)
              if (migrated !== item) {
                harvestStore.put(migrated)
              }
            })
          }
        }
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

      request.onsuccess = () => {
        let result = request.result as T[]
        if (storeName === 'inventories') {
          result = result.map((item: any) => migrateInventoryV1toV2(item)) as T[]
        } else if (storeName === 'planting_plans') {
          result = result.map((item: any) => migratePlantingPlanV1toV2(item)) as T[]
        } else if (storeName === 'harvest_records') {
          result = result.map((item: any) => migrateHarvestRecordV1toV2(item)) as T[]
        }
        resolve(result)
      }
      request.onerror = () => reject(request.error)
    })
  }

  function get<T>(storeName: string, key: string): Promise<T | null> {
    return new Promise(async (resolve, reject) => {
      const db = await openDB()
      const transaction = db.transaction(storeName, 'readonly')
      const store = transaction.objectStore(storeName)
      const request = store.get(key)

      request.onsuccess = () => {
        let data = request.result as T
        if (data) {
          if (storeName === 'inventories') data = migrateInventoryV1toV2(data) as T
          else if (storeName === 'planting_plans') data = migratePlantingPlanV1toV2(data) as T
          else if (storeName === 'harvest_records') data = migrateHarvestRecordV1toV2(data) as T
        }
        resolve(data || null)
      }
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

      request.onsuccess = () => {
        let result = request.result as T[]
        if (storeName === 'harvest_records') {
          result = result.map((item: any) => migrateHarvestRecordV1toV2(item)) as T[]
        }
        resolve(result)
      }
      request.onerror = () => reject(request.error)
    })
  }

  function bulkAdd<T>(storeName: string, data: T[]): Promise<T[]> {
    return new Promise(async (resolve, reject) => {
      const db = await openDB()
      const transaction = db.transaction(storeName, 'readwrite')
      const store = transaction.objectStore(storeName)

      let completed = 0
      data.forEach((item) => {
        const request = store.add(item)
        request.onsuccess = () => {
          completed++
          if (completed === data.length) {
            resolve(data)
          }
        }
        request.onerror = () => reject(request.error)
      })
    })
  }

  function bulkPut<T>(storeName: string, data: T[]): Promise<T[]> {
    return new Promise(async (resolve, reject) => {
      const db = await openDB()
      const transaction = db.transaction(storeName, 'readwrite')
      const store = transaction.objectStore(storeName)

      let completed = 0
      data.forEach((item) => {
        const request = store.put(item)
        request.onsuccess = () => {
          completed++
          if (completed === data.length) {
            resolve(data)
          }
        }
        request.onerror = () => reject(request.error)
      })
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
    checkAndInitialize
  }
}