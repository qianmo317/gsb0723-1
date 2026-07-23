import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getItems, addItem, updateItem, getRecords, addRecord, deleteItem } from '@/api/inventory'
import type { Inventory, InventoryRecord } from '@/types'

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
        items.value[itemIndex].quantity += data.quantity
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
      const recordData: Omit<InventoryRecord, 'id'> = {
        ...data,
        type: 'out'
      }
      const res = await addRecord(recordData)
      records.value.push(res)
      const itemIndex = items.value.findIndex(item => item.id === data.inventoryId)
      if (itemIndex !== -1) {
        items.value[itemIndex].quantity -= data.quantity
      }
      return res
    } catch (err: any) {
      error.value = err.message || '出库失败'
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

  return {
    items,
    records,
    loading,
    error,
    fetchItems,
    addItem: addItemAction,
    updateItem: updateItemAction,
    deleteItem: deleteItemAction,
    stockIn,
    stockOut,
    fetchRecords
  }
})
