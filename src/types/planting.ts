import type { InventoryCategory } from './inventory'

export type PlantingStatus = 'planned' | 'planting' | 'growing' | 'harvested'

// 会被按比例扣减的可消耗品类别
export type ConsumableCategory = 'seed' | 'fertilizer' | 'pesticide'

// 种植计划上登记的农资用量清单项
export interface PlanMaterialItem {
  inventoryId: string
  inventoryName?: string
  category: InventoryCategory     // seed|fertilizer|pesticide 扣减；tool 只记次数；other 不参与
  plannedQty: number              // 消耗品：本季计划总用量
  deductedQty: number             // 消耗品：累计已扣（防超扣/漏扣的账本）
  plannedUses?: number            // 仅 tool：预计使用次数，绝不影响 quantity
}

export interface PlantingPlan {
  id: string
  plotId: string
  plotName?: string
  crop: string
  variety: string
  plantDate: string
  expectedHarvestDate: string
  actualHarvestDate?: string
  status: PlantingStatus
  expectedYield: number
  actualYield?: number
  remark?: string
  createdAt: string
  materials?: PlanMaterialItem[]  // 农资用量清单，老数据为 undefined
  materialsSettled?: boolean      // 勾选"本次为最后一次收"后置 true
}

export const plantingStatusMap: Record<PlantingStatus, { label: string; color: string }> = {
  planned: { label: '待播种', color: '#9E9E9E' },
  planting: { label: '播种中', color: '#4FC3F7' },
  growing: { label: '生长中', color: '#2E7D32' },
  harvested: { label: '已收获', color: '#F9A825' }
}

export const cropTypes = [
  '水稻', '小麦', '玉米', '大豆', '花生', '棉花', '油菜', '甘蔗',
  '番茄', '黄瓜', '茄子', '辣椒', '白菜', '萝卜', '土豆', '红薯',
  '苹果', '梨', '桃', '葡萄', '草莓', '西瓜', '甜瓜', '柑橘'
]
