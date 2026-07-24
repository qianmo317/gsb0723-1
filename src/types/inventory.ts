export type InventoryCategory = 'seed' | 'fertilizer' | 'pesticide' | 'tool' | 'other'
export type ItemNature = 'consumable' | 'equipment'
export type RecordType = 'in' | 'out'

export interface Inventory {
  id: string
  name: string
  category: InventoryCategory
  nature: ItemNature
  quantity: number
  unit: string
  warningThreshold: number
  supplier: string
  purchaseDate: string
  expiryDate?: string
  usageCount: number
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
  source?: 'manual' | 'harvest'
  harvestRecordId?: string
  remark?: string
}

export function isConsumable(category: InventoryCategory): boolean {
  return category !== 'tool'
}

export function isEquipment(category: InventoryCategory): boolean {
  return category === 'tool'
}

export function natureFromCategory(category: InventoryCategory): ItemNature {
  return category === 'tool' ? 'equipment' : 'consumable'
}

export const inventoryCategoryMap: Record<InventoryCategory, { label: string; color: string; icon: string }> = {
  seed: { label: '种子', color: '#2E7D32', icon: '🌱' },
  fertilizer: { label: '化肥', color: '#F9A825', icon: '🧪' },
  pesticide: { label: '农药', color: '#E53935', icon: '🧴' },
  tool: { label: '农具', color: '#8D6E63', icon: '🔧' },
  other: { label: '其他', color: '#9E9E9E', icon: '📦' }
}

export const natureMap: Record<ItemNature, { label: string; color: string }> = {
  consumable: { label: '消耗品', color: '#2E7D32' },
  equipment: { label: '农具', color: '#8D6E63' }
}