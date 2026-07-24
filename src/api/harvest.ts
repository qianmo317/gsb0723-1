import { request } from '@/utils/request'
import type { HarvestRecord, HarvestStatistics } from '@/types'

export function getRecords(): Promise<HarvestRecord[]> {
  return request<HarvestRecord[]>({
    url: '/harvest',
    method: 'get'
  })
}

export function getRecord(id: string): Promise<HarvestRecord> {
  return request<HarvestRecord>({
    url: `/harvest/${id}`,
    method: 'get'
  })
}

export function addRecord(data: Omit<HarvestRecord, 'id' | 'createdAt'>): Promise<HarvestRecord> {
  return request<HarvestRecord>({
    url: '/harvest',
    method: 'post',
    data
  })
}

export function updateRecord(id: string, data: Partial<HarvestRecord>): Promise<HarvestRecord> {
  return request<HarvestRecord>({
    url: `/harvest/${id}`,
    method: 'put',
    data
  })
}

export function deleteRecord(id: string): Promise<void> {
  return request<void>({
    url: `/harvest/${id}`,
    method: 'delete'
  })
}

export function getStatistics(): Promise<HarvestStatistics> {
  return request<HarvestStatistics>({
    url: '/harvest/statistics',
    method: 'get'
  })
}

export function getRecordsByPlot(plotId: string): Promise<HarvestRecord[]> {
  return request<HarvestRecord[]>({
    url: `/harvest/plot/${plotId}`,
    method: 'get'
  })
}

export function getRecordsByPlan(planId: string): Promise<HarvestRecord[]> {
  return request<HarvestRecord[]>({
    url: `/harvest/plan/${planId}`,
    method: 'get'
  })
}
