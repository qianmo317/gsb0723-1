import { request } from '@/utils/request'
import type { HarvestRecord, HarvestStatistics, ValidationError, CostReportItem, ToolUsage } from '@/types'

export interface CreateHarvestData {
  planId: string
  crop: string
  variety: string
  plotId: string
  plotName: string
  yield: number
  unit: string
  qualityGrade: HarvestRecord['qualityGrade']
  unitPrice: number
  harvestDate: string
  isLastHarvest: boolean
  toolUsages: ToolUsage[]
  remark?: string
}

export function getRecords(): Promise<HarvestRecord[]> {
  return request<HarvestRecord[]>({ url: '/harvest', method: 'get' })
}

export function getRecord(id: string): Promise<HarvestRecord> {
  return request<HarvestRecord>({ url: `/harvest/${id}`, method: 'get' })
}

export function addRecord(data: CreateHarvestData): Promise<HarvestRecord> {
  return request<HarvestRecord>({ url: '/harvest', method: 'post', data })
}

export function updateRecord(id: string, data: Partial<CreateHarvestData>): Promise<HarvestRecord> {
  return request<HarvestRecord>({ url: `/harvest/${id}`, method: 'put', data })
}

export function deleteRecord(id: string): Promise<void> {
  return request<void>({ url: `/harvest/${id}`, method: 'delete' })
}

export function getStatistics(): Promise<HarvestStatistics> {
  return request<HarvestStatistics>({ url: '/harvest/statistics', method: 'get' })
}

export function getRecordsByPlan(planId: string): Promise<HarvestRecord[]> {
  return request<HarvestRecord[]>({ url: `/harvest/plan/${planId}`, method: 'get' })
}

export function validateHarvest(data: { planId: string; harvestDate: string; yield: number; isLastHarvest: boolean; toolUsages: ToolUsage[]; editRecordId?: string }): Promise<ValidationError[]> {
  return request<ValidationError[]>({ url: '/harvest/validate', method: 'post', data })
}

export function getCostReport(): Promise<CostReportItem[]> {
  return request<CostReportItem[]>({ url: '/harvest/cost-report', method: 'get' })
}
