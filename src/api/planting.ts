import { request } from '@/utils/request'
import type { PlantingPlan, PlanMaterial } from '@/types'

export function getPlans(): Promise<PlantingPlan[]> {
  return request<PlantingPlan[]>({ url: '/planting', method: 'get' })
}

export function getPlan(id: string): Promise<PlantingPlan> {
  return request<PlantingPlan>({ url: `/planting/${id}`, method: 'get' })
}

export function addPlan(data: Omit<PlantingPlan, 'id' | 'createdAt' | 'actualYield' | 'harvestCount' | 'isFullyHarvested' | 'isOverProducing'>): Promise<PlantingPlan> {
  return request<PlantingPlan>({ url: '/planting', method: 'post', data })
}

export function updatePlan(id: string, data: Partial<PlantingPlan>): Promise<PlantingPlan> {
  return request<PlantingPlan>({ url: `/planting/${id}`, method: 'put', data })
}

export function deletePlan(id: string): Promise<void> {
  return request<void>({ url: `/planting/${id}`, method: 'delete' })
}

export function getPlansByPlot(plotId: string): Promise<PlantingPlan[]> {
  return request<PlantingPlan[]>({ url: `/planting/plot/${plotId}`, method: 'get' })
}

export function updatePlanMaterials(id: string, materials: PlanMaterial[]): Promise<PlantingPlan> {
  return request<PlantingPlan>({ url: `/planting/${id}/materials`, method: 'put', data: { materials } })
}
