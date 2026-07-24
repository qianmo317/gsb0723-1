export type InventoryCategory = 'seed' | 'fertilizer' | 'pesticide' | 'tool' | 'other'
export type RecordType = 'in' | 'out'
export type ConsumableCategory = 'seed' | 'fertilizer' | 'pesticide'

export function isConsumableCategory(category: InventoryCategory): category is ConsumableCategory {
  return category === 'seed' || category === 'fertilizer' || category === 'pesticide'
}

export function isToolCategory(category: InventoryCategory): boolean {
  return category === 'tool'
}

export const CONSUMABLE_CATEGORIES: ConsumableCategory[] = ['seed', 'fertilizer', 'pesticide']

export interface Inventory {
  id: string
  name: string
  category: InventoryCategory
  quantity: number
  unit: string
  warningThreshold: number
  supplier: string
  purchaseDate: string
  expiryDate?: string
  remark?: string
}

export interface InventoryRecord {
  id: string
  inventoryId: string
  inventoryName?: string
  type: RecordType
  quantity: number
  operator: string
  date: string
  source?: 'manual' | 'harvest_deduction'
  harvestRecordId?: string
  planId?: string
  remark?: string
}

export const inventoryCategoryMap: Record<InventoryCategory, { label: string; color: string; icon: string }> = {
  seed: { label: '种子', color: '#2E7D32', icon: '🌱' },
  fertilizer: { label: '化肥', color: '#F9A825', icon: '🧪' },
  pesticide: { label: '农药', color: '#E53935', icon: '🧴' },
  tool: { label: '农具', color: '#8D6E63', icon: '🔧' },
  other: { label: '其他', color: '#9E9E9E', icon: '📦' }
}

export function isExpired(inventoryOrDate: Inventory | string | undefined, referenceDate?: string): boolean {
  if (!inventoryOrDate) return false
  const expiryDate = typeof inventoryOrDate === 'string' ? inventoryOrDate : inventoryOrDate.expiryDate
  if (!expiryDate) return false
  const ref = referenceDate ? new Date(referenceDate) : new Date()
  return new Date(expiryDate) < ref
}

export function isExpiringSoon(inventoryOrDate: Inventory | string | undefined, daysThreshold: number = 30): boolean {
  if (!inventoryOrDate) return false
  const expiryDate = typeof inventoryOrDate === 'string' ? inventoryOrDate : inventoryOrDate.expiryDate
  if (!expiryDate) return false
  const now = new Date()
  const expiry = new Date(expiryDate)
  const diffDays = Math.ceil((expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
  return diffDays >= 0 && diffDays <= daysThreshold
}
