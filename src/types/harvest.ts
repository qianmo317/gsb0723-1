export type QualityLevel = 'A' | 'B' | 'C'

export interface HarvestDeduction {
  inventoryId: string
  inventoryName: string
  category: 'seed' | 'fertilizer' | 'pesticide'
  deductedQuantity: number
  unit: string
  ratio: number
}

export interface ToolUsage {
  inventoryId: string
  inventoryName: string
  usageCount: number
}

export interface HarvestRecord {
  id: string
  planId: string
  crop: string
  variety: string
  plotId: string
  plotName?: string
  yield: number
  unit: string
  qualityGrade: QualityLevel
  unitPrice: number
  harvestDate: string
  deductions: HarvestDeduction[]
  toolUsages: ToolUsage[]
  ratio: number
  isLastHarvest: boolean
  isOverProducing: boolean
  remark?: string
  createdAt: string
}

export const qualityGradeMap: Record<QualityLevel, { label: string; color: string }> = {
  A: { label: 'A级', color: '#2E7D32' },
  B: { label: 'B级', color: '#4FC3F7' },
  C: { label: 'C级', color: '#F9A825' }
}

export interface HarvestStatistics {
  totalYield: number
  totalRecords: number
  monthlyData: { month: string; yield: number }[]
  cropDistribution: { crop: string; yield: number }[]
  qualityDistribution: { quality: string; count: number }[]
}

export interface CostReportItem {
  planId: string
  crop: string
  variety: string
  plotName: string
  expectedYield: number
  actualYield: number
  yieldRatio: number
  harvestCount: number
  totalRevenue: number
  materials: {
    inventoryId: string
    inventoryName: string
    category: string
    expectedQuantity: number
    actualUsedQuantity: number
    unit: string
    overUsed: boolean
  }[]
  tools: {
    inventoryId: string
    inventoryName: string
    expectedUsage: number
    actualUsage: number
  }[]
  isFullyHarvested: boolean
  isOverProducing: boolean
}

export interface ValidationError {
  type: 'insufficient_stock' | 'expired' | 'no_plan' | 'already_completed'
  inventoryId?: string
  inventoryName?: string
  message: string
}
