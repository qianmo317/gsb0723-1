export type InventoryCategory = 'seed' | 'fertilizer' | 'pesticide' | 'tool' | 'other'
export type RecordType = 'in' | 'out'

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
  remark?: string
  harvestId?: string              // 由采收产生时记录来源采收 id，回滚可批量定位/删除
  source?: 'manual' | 'harvest'   // 默认 manual
}

export const inventoryCategoryMap: Record<InventoryCategory, { label: string; color: string; icon: string }> = {
  seed: { label: '种子', color: '#2E7D32', icon: '🌱' },
  fertilizer: { label: '化肥', color: '#F9A825', icon: '🧪' },
  pesticide: { label: '农药', color: '#E53935', icon: '🧴' },
  tool: { label: '农具', color: '#8D6E63', icon: '🔧' },
  other: { label: '其他', color: '#9E9E9E', icon: '📦' }
}
