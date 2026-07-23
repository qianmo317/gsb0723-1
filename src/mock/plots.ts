import Mock from 'mockjs'
import type { Plot, ApiResponse } from '@/types'
import { useIndexedDB } from '@/composables/useIndexedDB'
import { generateId } from '@/utils/generateId'

const { getAll, add, put, remove, get, checkAndInitialize, bulkAdd } = useIndexedDB()

const plotNames = [
  '东一号田', '西二号地', '南三号田', '北四号地', '中五号田',
  '东北六号地', '西北七号田', '东南八号地', '西南九号田', '后备十号地'
]

const statuses: Plot['status'][] = ['idle', 'planting', 'harvested', 'fallow']
const units: Plot['unit'][] = ['mu', 'hectare']
const soilTypes = ['壤土', '砂质土', '黏质土', '黑土', '黄土', '红土', '褐土', '水稻土']
const descriptions = [
  '地势平坦，灌溉便利，适合种植水稻',
  '土壤肥沃，光照充足，适合种植小麦',
  '排水良好，适合种植玉米',
  '靠近水源，适合种植蔬菜',
  '土壤深厚，适合种植果树',
  '新开垦地块，需要改良土壤',
  '轮作休耕地块，恢复地力中',
  '高产稳产地块，连年丰收'
]

function generateMockPlots(): Plot[] {
  const plots: Plot[] = []
  const count = Mock.Random.integer(8, 10)

  for (let i = 0; i < count; i++) {
    const now = new Date()
    const createdAt = new Date(now.getTime() - Mock.Random.integer(0, 365) * 24 * 60 * 60 * 1000)
    const updatedAt = new Date(createdAt.getTime() + Mock.Random.integer(0, 30) * 24 * 60 * 60 * 1000)

    plots.push({
      id: generateId(),
      name: plotNames[i % plotNames.length],
      area: Mock.Random.float(1, 100, 1, 2),
      unit: units[Mock.Random.integer(0, 1)],
      soilType: soilTypes[Mock.Random.integer(0, soilTypes.length - 1)],
      status: statuses[Mock.Random.integer(0, 3)],
      lat: Mock.Random.float(30, 45, 4, 6),
      lng: Mock.Random.float(100, 130, 4, 6),
      description: descriptions[Mock.Random.integer(0, descriptions.length - 1)],
      createdAt: createdAt.toISOString(),
      updatedAt: updatedAt.toISOString()
    })
  }

  return plots
}

let cachedPlots: Plot[] = []

async function preloadPlots() {
  try {
    cachedPlots = await getAll<Plot>('plots')
  } catch (e) {
    console.error('preloadPlots error:', e)
  }
}

async function initializeMockData() {
  const plots = await getAll<Plot>('plots')
  if (plots.length === 0) {
    const mockPlots = generateMockPlots()
    await bulkAdd<Plot>('plots', mockPlots)
    cachedPlots = mockPlots
  } else {
    cachedPlots = plots
  }
}

export function setupPlotsMock() {
  checkAndInitialize(initializeMockData)
  preloadPlots()

  Mock.mock(RegExp('/api/plots\\?.*'), 'get', function() {
    return {
      code: 200,
      message: '获取成功',
      data: cachedPlots
    } as ApiResponse<Plot[]>
  })

  Mock.mock('/api/plots', 'get', function() {
    return {
      code: 200,
      message: '获取成功',
      data: cachedPlots
    } as ApiResponse<Plot[]>
  })

  Mock.mock(RegExp('/api/plots/[^/]+$'), 'get', function(options: any) {
    const id = options.url.split('/').pop()
    const plot = cachedPlots.find(p => p.id === id)

    if (!plot) {
      return {
        code: 404,
        message: '地块不存在',
        data: null
      } as ApiResponse<null>
    }

    return {
      code: 200,
      message: '获取成功',
      data: plot
    } as ApiResponse<Plot>
  })

  Mock.mock('/api/plots', 'post', function(options: any) {
    const body: Omit<Plot, 'id' | 'createdAt' | 'updatedAt'> = JSON.parse(options.body)
    const now = new Date().toISOString()

    const newPlot: Plot = {
      ...body,
      id: generateId(),
      createdAt: now,
      updatedAt: now
    }

    cachedPlots.push(newPlot)
    add<Plot>('plots', newPlot).catch(console.error)
    return {
      code: 200,
      message: '创建成功',
      data: newPlot
    } as ApiResponse<Plot>
  })

  Mock.mock(RegExp('/api/plots/[^/]+$'), 'put', function(options: any) {
    const id = options.url.split('/').pop()
    const body: Partial<Plot> = JSON.parse(options.body)

    const index = cachedPlots.findIndex(p => p.id === id)
    if (index === -1) {
      return {
        code: 404,
        message: '地块不存在',
        data: null
      } as ApiResponse<null>
    }

    const updatedPlot: Plot = {
      ...cachedPlots[index],
      ...body,
      id,
      updatedAt: new Date().toISOString()
    }

    cachedPlots[index] = updatedPlot
    put<Plot>('plots', updatedPlot).catch(console.error)
    return {
      code: 200,
      message: '更新成功',
      data: updatedPlot
    } as ApiResponse<Plot>
  })

  Mock.mock(RegExp('/api/plots/[^/]+$'), 'delete', function(options: any) {
    const id = options.url.split('/').pop()

    const index = cachedPlots.findIndex(p => p.id === id)
    if (index === -1) {
      return {
        code: 404,
        message: '地块不存在',
        data: null
      } as ApiResponse<null>
    }

    cachedPlots.splice(index, 1)
    remove('plots', id).catch(console.error)
    return {
      code: 200,
      message: '删除成功',
      data: null
    } as ApiResponse<null>
  })
}
