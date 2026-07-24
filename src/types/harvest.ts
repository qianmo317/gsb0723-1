import type { InventoryCategory } from './inventory'

export type QualityLevel = 'excellent' | 'good' | 'average' | 'poor'

export interface InventoryDeduction {
  inventoryId: string
  inventoryName?: string
  category: InventoryCategory
  quantity: number
  unit: string
}

export interface EquipmentUsage {
  inventoryId: string
  inventoryName?: string
  usageCount: number
}

export interface HarvestRecord {
  id: string
  planId: string
  crop: string
  plotId: string
  plotName?: string
  yield: number
  unit: string
  quality: QualityLevel
  harvestDate: string
  harvester: string
  isFinal: boolean
  deductions: InventoryDeduction[]
  equipmentUsage: EquipmentUsage[]
  costOverrun: boolean
  remark?: string
  createdAt: string
}

export const qualityMap: Record<QualityLevel, { label: string; color: string }> = {
  excellent: { label: '优', color: '#2E7D32' },
  good: { label: '良', color: '#4FC3F7' },
  average: { label: '中', color: '#F9A825' },
  poor: { label: '差', color: '#E53935' }
}

export interface HarvestStatistics {
  totalYield: number
  totalRecords: number
  costOverrunCount: number
  monthlyData: { month: string; yield: number }[]
  cropDistribution: { crop: string; yield: number }[]
  qualityDistribution: { quality: string; count: number }[]
}