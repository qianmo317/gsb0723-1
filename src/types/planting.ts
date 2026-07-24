import type { InventoryCategory } from './inventory'

export type PlantingStatus = 'planned' | 'planting' | 'growing' | 'harvested'

export interface PlannedInput {
  inventoryId: string
  inventoryName?: string
  category: InventoryCategory
  plannedQuantity: number
  unit: string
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
  plannedInputs: PlannedInput[]
  remark?: string
  createdAt: string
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