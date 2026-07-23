import { request } from '@/utils/request'
import type { Inventory, InventoryRecord } from '@/types'

export function getItems(): Promise<Inventory[]> {
  return request<Inventory[]>({
    url: '/inventory',
    method: 'get'
  })
}

export function getItem(id: string): Promise<Inventory> {
  return request<Inventory>({
    url: `/inventory/${id}`,
    method: 'get'
  })
}

export function addItem(data: Omit<Inventory, 'id'>): Promise<Inventory> {
  return request<Inventory>({
    url: '/inventory',
    method: 'post',
    data
  })
}

export function updateItem(id: string, data: Partial<Inventory>): Promise<Inventory> {
  return request<Inventory>({
    url: `/inventory/${id}`,
    method: 'put',
    data
  })
}

export function deleteItem(id: string): Promise<void> {
  return request<void>({
    url: `/inventory/${id}`,
    method: 'delete'
  })
}

export function getRecords(): Promise<InventoryRecord[]> {
  return request<InventoryRecord[]>({
    url: '/inventory/records',
    method: 'get'
  })
}

export function getRecordsByInventory(inventoryId: string): Promise<InventoryRecord[]> {
  return request<InventoryRecord[]>({
    url: `/inventory/${inventoryId}/records`,
    method: 'get'
  })
}

export function addRecord(data: Omit<InventoryRecord, 'id'>): Promise<InventoryRecord> {
  return request<InventoryRecord>({
    url: '/inventory/records',
    method: 'post',
    data
  })
}
