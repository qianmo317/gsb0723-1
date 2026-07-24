import { request } from '@/utils/request'
import type { HarvestRecord, HarvestStatistics, HarvestConfirmPayload, HarvestConfirmResult } from '@/types'

export function getRecords(): Promise<HarvestRecord[]> {
  return request<HarvestRecord[]>({
    url: '/harvest',
    method: 'get'
  })
}

// 确认采收（含农资按比例自动扣减）；返回 ok/record/failures
export function confirmHarvest(data: HarvestConfirmPayload): Promise<HarvestConfirmResult> {
  return request<HarvestConfirmResult>({
    url: '/harvest/confirm',
    method: 'post',
    data
  })
}

export function getRecord(id: string): Promise<HarvestRecord> {
  return request<HarvestRecord>({
    url: `/harvest/${id}`,
    method: 'get'
  })
}


// 编辑采收：后端会先回滚旧联动再按新数据重扣，返回 ok/record/failures
export function updateRecord(id: string, data: Partial<HarvestRecord> & { isFinal?: boolean }): Promise<HarvestConfirmResult> {
  return request<HarvestConfirmResult>({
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
