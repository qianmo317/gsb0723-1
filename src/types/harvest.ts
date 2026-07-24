import type { InventoryCategory } from './inventory'
import type { PlantingStatus } from './planting'

export type QualityLevel = 'excellent' | 'good' | 'average' | 'poor'

// 一条采收记录造成的单项库存扣减明细（回滚依据）
export interface HarvestDeduction {
  inventoryId: string
  inventoryName?: string
  category: InventoryCategory
  qty: number                     // 本次实际扣减量（正数），回滚时加回
  inventoryRecordId: string       // 本次产生的那条 out InventoryRecord 的 id
}

export interface HarvestRecord {
  id: string
  planId?: string
  crop: string
  plotId: string
  plotName?: string
  yield: number
  unit: string
  quality: QualityLevel
  harvestDate: string
  harvester: string
  remark?: string
  createdAt: string
  isFinal?: boolean               // 本次为最后一次收
  ratio?: number                  // 本次比例 = yield / expectedYield（可 >1）
  costOverrun?: boolean           // 成本偏高标记
  deductions?: HarvestDeduction[] // 本次可消耗品实际扣减明细（回滚依据）
  toolUses?: { inventoryId: string; uses: number }[] // 农具使用次数登记（不扣量）
  planStatusBefore?: PlantingStatus // confirm 前计划状态，回滚时还原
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
  monthlyData: { month: string; yield: number }[]
  cropDistribution: { crop: string; yield: number }[]
  qualityDistribution: { quality: string; count: number }[]
}

// 确认采收（含扣减）的输入
export interface HarvestConfirmPayload {
  planId?: string
  crop: string
  plotId: string
  plotName?: string
  yield: number
  unit: string
  quality: QualityLevel
  harvestDate: string
  harvester: string
  remark?: string
  isFinal?: boolean
}

// 确认采收失败项
export interface HarvestConfirmFailure {
  inventoryId: string
  inventoryName: string
  reason: 'insufficient' | 'expired'
  detail: string
}

// 确认采收结果：ok=false 时携带 failures，用于整笔拦截提示
export interface HarvestConfirmResult {
  ok: boolean
  record?: HarvestRecord
  failures?: HarvestConfirmFailure[]
}
