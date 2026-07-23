import { request } from '@/utils/request'
import type { Plot } from '@/types'

export function getPlots(): Promise<Plot[]> {
  return request<Plot[]>({
    url: '/plots',
    method: 'get'
  })
}

export function getPlot(id: string): Promise<Plot> {
  return request<Plot>({
    url: `/plots/${id}`,
    method: 'get'
  })
}

export function addPlot(data: Omit<Plot, 'id' | 'createdAt' | 'updatedAt'>): Promise<Plot> {
  return request<Plot>({
    url: '/plots',
    method: 'post',
    data
  })
}

export function updatePlot(id: string, data: Partial<Plot>): Promise<Plot> {
  return request<Plot>({
    url: `/plots/${id}`,
    method: 'put',
    data
  })
}

export function deletePlot(id: string): Promise<void> {
  return request<void>({
    url: `/plots/${id}`,
    method: 'delete'
  })
}
