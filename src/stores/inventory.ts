import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { getItems, addItem, updateItem, getRecords, addRecord, deleteItem } from '@/api/inventory'
import type { Inventory, InventoryRecord } from '@/types'
import { isEquipment } from '@/types/inventory'

export const useInventoryStore = defineStore('inventory', () => {
  const items = ref<Inventory[]>([])
  const records = ref<InventoryRecord[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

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
      const recordData: Omit<InventoryRecord, 'id'> = {
        ...data,
        type: 'in'
      }
      const res = await addRecord(recordData)
      records.value.push(res)
      const itemIndex = items.value.findIndex(item => item.id === data.inventoryId)
      if (itemIndex !== -1) {
        const item = items.value[itemIndex]
        if (!isEquipment(item.category)) {
          items.value[itemIndex].quantity = Math.round((item.quantity + data.quantity) * 100) / 100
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
      if (item && isEquipment(item.category)) {
        throw new Error('农具不能扣减数量，只能登记使用次数')
      }
      const recordData: Omit<InventoryRecord, 'id'> = {
        ...data,
        type: 'out'
      }
      const res = await addRecord(recordData)
      records.value.push(res)
      const itemIndex = items.value.findIndex(i => i.id === data.inventoryId)
      if (itemIndex !== -1) {
        const inv = items.value[itemIndex]
        inv.quantity = Math.max(0, Math.round((inv.quantity - data.quantity) * 100) / 100)
      }
      return res
    } catch (err: any) {
      error.value = err.message || '出库失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function registerEquipmentUsage(inventoryId: string, usageCount: number, operator: string, remark?: string): Promise<Inventory> {
    loading.value = true
    error.value = null
    try {
      const item = items.value.find(i => i.id === inventoryId)
      if (!item) throw new Error('农具不存在')
      if (!isEquipment(item.category)) throw new Error('只有农具可以登记使用次数')
      const newUsageCount = (item.usageCount || 0) + usageCount
      const res = await updateItem(inventoryId, { usageCount: newUsageCount })
      const idx = items.value.findIndex(i => i.id === inventoryId)
      if (idx !== -1) items.value[idx] = res
      return res
    } catch (err: any) {
      error.value = err.message || '登记农具使用次数失败'
      throw err
    } finally {
      loading.value = false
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

  function getItemsByCategory(category: string): Inventory[] {
    return items.value.filter(i => i.category === category)
  }

  const consumableItems = computed(() => items.value.filter(i => !isEquipment(i.category)))
  const equipmentItems = computed(() => items.value.filter(i => isEquipment(i.category)))
  const expiredItems = computed(() => {
    const today = new Date().toISOString().split('T')[0]
    return items.value.filter(i => i.expiryDate && i.expiryDate < today)
  })

  return {
    items,
    records,
    loading,
    error,
    consumableItems,
    equipmentItems,
    expiredItems,
    fetchItems,
    addItem: addItemAction,
    updateItem: updateItemAction,
    deleteItem: deleteItemAction,
    stockIn,
    stockOut,
    registerEquipmentUsage,
    fetchRecords,
    getItemById,
    getItemsByCategory
  }
})