export type PlotStatus = 'idle' | 'planting' | 'harvested' | 'fallow'
export type PlotUnit = 'mu' | 'hectare'

export interface Plot {
  id: string
  name: string
  area: number
  unit: PlotUnit
  soilType: string
  status: PlotStatus
  lat: number
  lng: number
  description: string
  createdAt: string
  updatedAt: string
}

export const plotStatusMap: Record<PlotStatus, { label: string; color: string }> = {
  idle: { label: '空闲', color: '#8D6E63' },
  planting: { label: '种植中', color: '#2E7D32' },
  harvested: { label: '已收获', color: '#F9A825' },
  fallow: { label: '休耕', color: '#9E9E9E' }
}

export const soilTypes = ['壤土', '砂质土', '黏质土', '黑土', '黄土', '红土', '褐土', '水稻土']
