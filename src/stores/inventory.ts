import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { getItems, addItem, updateItem, getRecords, addRecord, deleteItem } from '@/api/inventory'
import type { Inventory, InventoryRecord } from '@/types'
import { isConsumableCategory, isToolCategory, isExpired, isExpiringSoon } from '@/types/inventory'

export const useInventoryStore = defineStore('inventory', () => {
  const items = ref<Inventory[]>([])
  const records = ref<InventoryRecord[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  const consumables = computed(() => items.value.filter(i => isConsumableCategory(i.category)))
  const tools = computed(() => items.value.filter(i => isToolCategory(i.category)))
  const expiredItems = computed(() => items.value.filter(i => isExpired(i)))
  const expiringSoonItems = computed(() => items.value.filter(i => isExpiringSoon(i) && !isExpired(i)))
  const lowStockItems = computed(() => items.value.filter(i => i.quantity <= i.warningThreshold && !isToolCategory(i.category)))

  async function fetchItems(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      const res = await getItems()
      items.value = res
    } catch (err: any) {
      error.value = err.message || '获取库存列表失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function addItemAction(data: Omit<Inventory, 'id'>): Promise<Inventory> {
    loading.value = true
    error.value = null
    try {
      const res = await addItem(data)
      items.value.push(res)
      return res
    } catch (err: any) {
      error.value = err.message || '添加库存失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function updateItemAction(id: string, data: Partial<Inventory>): Promise<Inventory> {
    loading.value = true
    error.value = null
    try {
      const res = await updateItem(id, data)
      const index = items.value.findIndex(item => item.id === id)
      if (index !== -1) {
        items.value[index] = res
      }
      return res
    } catch (err: any) {
      error.value = err.message || '更新库存失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function stockIn(data: Omit<InventoryRecord, 'id' | 'type'>): Promise<InventoryRecord> {
    loading.value = true
    error.value = null
    try {
      const recordData: Omit<InventoryRecord, 'id'> = { ...data, type: 'in', source: 'manual' }
      const res = await addRecord(recordData)
      records.value.push(res)
      const itemIndex = items.value.findIndex(item => item.id === data.inventoryId)
      if (itemIndex !== -1) {
        const item = items.value[itemIndex]
        if (!isToolCategory(item.category)) {
          items.value[itemIndex] = { ...item, quantity: item.quantity + data.quantity }
        }
      }
      return res
    } catch (err: any) {
      error.value = err.message || '入库失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function stockOut(data: Omit<InventoryRecord, 'id' | 'type'>): Promise<InventoryRecord> {
    loading.value = true
    error.value = null
    try {
      const item = items.value.find(i => i.id === data.inventoryId)
      if (item && !isToolCategory(item.category) && data.quantity > item.quantity) {
        throw new Error('出库数量不能大于库存数量')
      }
      const recordData: Omit<InventoryRecord, 'id'> = { ...data, type: 'out', source: 'manual' }
      const res = await addRecord(recordData)
      records.value.push(res)
      const itemIndex = items.value.findIndex(i => i.id === data.inventoryId)
      if (itemIndex !== -1) {
        const inv = items.value[itemIndex]
        if (!isToolCategory(inv.category)) {
          items.value[itemIndex] = { ...inv, quantity: Math.max(0, inv.quantity - data.quantity) }
        }
      }
      return res
    } catch (err: any) {
      error.value = err.message || '出库失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function registerToolUsage(data: {
    inventoryId: string
    inventoryName?: string
    operator: string
    date: string
    usageCount: number
    remark?: string
  }): Promise<void> {
    const item = items.value.find(i => i.id === data.inventoryId)
    if (!item || !isToolCategory(item.category)) {
      throw new Error('只能登记农具使用次数')
    }
  }

  async function fetchRecords(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      const res = await getRecords()
      records.value = res
    } catch (err: any) {
      error.value = err.message || '获取出入库记录失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function deleteItemAction(id: string): Promise<void> {
    loading.value = true
    error.value = null
    try {
      await deleteItem(id)
      items.value = items.value.filter(item => item.id !== id)
    } catch (err: any) {
      error.value = err.message || '删除库存失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  function getItemById(id: string): Inventory | undefined {
    return items.value.find(i => i.id === id)
  }

  function getItemsByCategory(category: Inventory['category']): Inventory[] {
    return items.value.filter(i => i.category === category)
  }

  return {
    items,
    records,
    loading,
    error,
    consumables,
    tools,
    expiredItems,
    expiringSoonItems,
    lowStockItems,
    fetchItems,
    addItem: addItemAction,
    updateItem: updateItemAction,
    deleteItem: deleteItemAction,
    stockIn,
    stockOut,
    registerToolUsage,
    fetchRecords,
    getItemById,
    getItemsByCategory
  }
})
