import Mock from 'mockjs'
import type { PlantingPlan, Plot, PlanMaterial, ApiResponse } from '@/types'
import type { Inventory } from '@/types'
import { useIndexedDB } from '@/composables/useIndexedDB'
import { generateId } from '@/utils/generateId'

const { getAll, add, put, remove, checkAndInitialize, bulkAdd } = useIndexedDB()

const cropTypes = [
  '水稻', '小麦', '玉米', '大豆', '花生', '棉花', '油菜', '甘蔗',
  '番茄', '黄瓜', '茄子', '辣椒', '白菜', '萝卜', '土豆', '红薯',
  '苹果', '梨', '桃', '葡萄', '草莓', '西瓜', '甜瓜', '柑橘'
]

const varieties: Record<string, string[]> = {
  '水稻': ['籼稻', '粳稻', '糯稻', '杂交稻'],
  '小麦': ['冬小麦', '春小麦', '硬质小麦', '软质小麦'],
  '玉米': ['甜玉米', '糯玉米', '高油玉米', '普通玉米'],
  '大豆': ['黄豆', '黑豆', '青豆', '饲料豆'],
  '花生': ['白沙果', '鲁花', '海花', '四粒红'],
  '番茄': ['大红番茄', '粉红番茄', '樱桃番茄'],
  '黄瓜': ['刺黄瓜', '水果黄瓜'],
  '辣椒': ['尖椒', '甜椒', '朝天椒'],
  '白菜': ['大白菜', '小白菜', '娃娃菜']
}

const statuses: PlantingPlan['status'][] = ['planned', 'planting', 'growing', 'harvested']
const remarks = [
  '选用优质品种，预计高产',
  '采用有机种植方式',
  '地膜覆盖栽培',
  '滴灌节水种植',
  '病虫害绿色防控',
  '测土配方施肥'
]

let cachedPlans: PlantingPlan[] = []
let cachedPlots: Plot[] = []
let cachedInventories: Inventory[] = []

async function preloadData() {
  try {
    cachedPlans = await getAll<PlantingPlan>('planting_plans')
    cachedPlots = await getAll<Plot>('plots')
    cachedInventories = await getAll<Inventory>('inventories')
  } catch (e) {
    console.error('preloadData error:', e)
  }
}

function generateMaterialsForPlan(crop: string): PlanMaterial[] {
  const materials: PlanMaterial[] = []
  const seeds = cachedInventories.filter(i => i.category === 'seed')
  const fertilizers = cachedInventories.filter(i => i.category === 'fertilizer')
  const pesticides = cachedInventories.filter(i => i.category === 'pesticide')
  const tools = cachedInventories.filter(i => i.category === 'tool')

  const matchingSeeds = seeds.filter(s => s.name.includes(crop) || s.name.includes('种子'))
  const selectedSeed = matchingSeeds.length > 0
    ? matchingSeeds[Mock.Random.integer(0, matchingSeeds.length - 1)]
    : seeds.length > 0 ? seeds[Mock.Random.integer(0, seeds.length - 1)] : null

  if (selectedSeed) {
    materials.push({
      inventoryId: selectedSeed.id,
      inventoryName: selectedSeed.name,
      category: 'seed',
      expectedQuantity: Mock.Random.float(5, 50, 1, 2),
      actualUsedQuantity: 0,
      unit: selectedSeed.unit
    })
  }

  const fertCount = Mock.Random.integer(1, Math.min(2, fertilizers.length))
  const shuffledFerts = [...fertilizers].sort(() => Math.random() - 0.5).slice(0, fertCount)
  for (const fert of shuffledFerts) {
    materials.push({
      inventoryId: fert.id,
      inventoryName: fert.name,
      category: 'fertilizer',
      expectedQuantity: Mock.Random.float(5, 30, 1, 2),
      actualUsedQuantity: 0,
      unit: fert.unit
    })
  }

  const pestCount = Mock.Random.integer(1, Math.min(2, pesticides.length))
  const shuffledPests = [...pesticides].sort(() => Math.random() - 0.5).slice(0, pestCount)
  for (const pest of shuffledPests) {
    materials.push({
      inventoryId: pest.id,
      inventoryName: pest.name,
      category: 'pesticide',
      expectedQuantity: Mock.Random.float(2, 15, 1, 2),
      actualUsedQuantity: 0,
      unit: pest.unit
    })
  }

  const toolCount = Mock.Random.integer(1, Math.min(3, tools.length))
  const shuffledTools = [...tools].sort(() => Math.random() - 0.5).slice(0, toolCount)
  for (const tool of shuffledTools) {
    materials.push({
      inventoryId: tool.id,
      inventoryName: tool.name,
      category: 'tool',
      expectedQuantity: Mock.Random.integer(5, 30),
      actualUsedQuantity: 0,
      unit: '次'
    })
  }

  return materials
}

function generateMockPlantingPlans(): PlantingPlan[] {
  const plans: PlantingPlan[] = []
  const count = Mock.Random.integer(8, 12)

  for (let i = 0; i < count; i++) {
    const plot = cachedPlots.length > 0 ? cachedPlots[Mock.Random.integer(0, cachedPlots.length - 1)] : null
    const crop = cropTypes[Mock.Random.integer(0, cropTypes.length - 1)]
    const cropVarieties = varieties[crop] || ['常规品种']
    const variety = cropVarieties[Mock.Random.integer(0, cropVarieties.length - 1)]
    const status = statuses[Mock.Random.integer(0, 3)]

    const now = new Date()
    const plantDate = new Date(now.getTime() - Mock.Random.integer(0, 180) * 24 * 60 * 60 * 1000)
    const expectedHarvestDate = new Date(plantDate.getTime() + Mock.Random.integer(60, 180) * 24 * 60 * 60 * 1000)
    const expectedYield = Mock.Random.float(500, 8000, 1, 2)
    const materials = generateMaterialsForPlan(crop)

    const plan: PlantingPlan = {
      id: generateId(),
      plotId: plot?.id || generateId(),
      plotName: plot?.name,
      crop,
      variety,
      plantDate: plantDate.toISOString().split('T')[0],
      expectedHarvestDate: expectedHarvestDate.toISOString().split('T')[0],
      actualHarvestDate: status === 'harvested'
        ? new Date(expectedHarvestDate.getTime() + Mock.Random.integer(-10, 10) * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
        : undefined,
      status,
      expectedYield,
      actualYield: 0,
      materials,
      harvestCount: 0,
      isFullyHarvested: false,
      isOverProducing: false,
      remark: remarks[Mock.Random.integer(0, remarks.length - 1)],
      createdAt: new Date(plantDate.getTime() - Mock.Random.integer(0, 30) * 24 * 60 * 60 * 1000).toISOString()
    }

    plans.push(plan)
  }

  return plans
}

async function initializeMockData() {
  cachedPlots = await getAll<Plot>('plots')
  cachedInventories = await getAll<Inventory>('inventories')
  const plans = await getAll<PlantingPlan>('planting_plans')
  if (plans.length === 0) {
    const mockPlans = generateMockPlantingPlans()
    await bulkAdd<PlantingPlan>('planting_plans', mockPlans)
    cachedPlans = mockPlans
  } else {
    cachedPlans = plans
  }
}

function addPlotNameToPlan(plan: PlantingPlan): PlantingPlan {
  const plotMap = new Map(cachedPlots.map(p => [p.id, p.name]))
  return {
    ...plan,
    plotName: plan.plotName || plotMap.get(plan.plotId)
  }
}

export function setupPlantingMock() {
  checkAndInitialize(initializeMockData)
  preloadData()

  Mock.mock(RegExp('/api/planting\\?.*'), 'get', function() {
    return { code: 200, message: '获取成功', data: cachedPlans.map(addPlotNameToPlan) } as ApiResponse<PlantingPlan[]>
  })

  Mock.mock('/api/planting', 'get', function() {
    return { code: 200, message: '获取成功', data: cachedPlans.map(addPlotNameToPlan) } as ApiResponse<PlantingPlan[]>
  })

  Mock.mock(RegExp('/api/planting/[^/]+$'), 'get', function(options: any) {
    const id = options.url.split('/').pop()
    const plan = cachedPlans.find(p => p.id === id)
    if (!plan) {
      return { code: 404, message: '种植计划不存在', data: null } as ApiResponse<null>
    }
    return { code: 200, message: '获取成功', data: addPlotNameToPlan(plan) } as ApiResponse<PlantingPlan>
  })

  Mock.mock('/api/planting', 'post', function(options: any) {
    const body = JSON.parse(options.body)
    const plotMap = new Map(cachedPlots.map(p => [p.id, p.name]))

    const newPlan: PlantingPlan = {
      ...body,
      id: generateId(),
      plotName: body.plotName || plotMap.get(body.plotId),
      actualYield: 0,
      harvestCount: 0,
      isFullyHarvested: false,
      isOverProducing: false,
      materials: (body.materials || []).map((m: any) => ({
        ...m,
        actualUsedQuantity: 0
      })),
      createdAt: new Date().toISOString()
    }

    cachedPlans.push(newPlan)
    add<PlantingPlan>('planting_plans', newPlan).catch(console.error)
    return { code: 200, message: '创建成功', data: addPlotNameToPlan(newPlan) } as ApiResponse<PlantingPlan>
  })

  Mock.mock(RegExp('/api/planting/[^/]+$'), 'put', function(options: any) {
    const id = options.url.split('/').pop()
    const body: Partial<PlantingPlan> = JSON.parse(options.body)
    const index = cachedPlans.findIndex(p => p.id === id)
    if (index === -1) {
      return { code: 404, message: '种植计划不存在', data: null } as ApiResponse<null>
    }
    const updatedPlan: PlantingPlan = { ...cachedPlans[index], ...body, id }
    cachedPlans[index] = updatedPlan
    put<PlantingPlan>('planting_plans', updatedPlan).catch(console.error)
    return { code: 200, message: '更新成功', data: addPlotNameToPlan(updatedPlan) } as ApiResponse<PlantingPlan>
  })

  Mock.mock(RegExp('/api/planting/[^/]+$'), 'delete', function(options: any) {
    const id = options.url.split('/').pop()
    const index = cachedPlans.findIndex(p => p.id === id)
    if (index === -1) {
      return { code: 404, message: '种植计划不存在', data: null } as ApiResponse<null>
    }
    cachedPlans.splice(index, 1)
    remove('planting_plans', id).catch(console.error)
    return { code: 200, message: '删除成功', data: null } as ApiResponse<null>
  })

  Mock.mock(RegExp('/api/planting/plot/[^/]+$'), 'get', function(options: any) {
    const plotId = options.url.split('/').pop()
    const plans = cachedPlans.filter(p => p.plotId === plotId)
    return { code: 200, message: '获取成功', data: plans.map(addPlotNameToPlan) } as ApiResponse<PlantingPlan[]>
  })

  Mock.mock(RegExp('/api/planting/[^/]+/materials$'), 'put', function(options: any) {
    const id = options.url.split('/')[3]
    const body: { materials: PlanMaterial[] } = JSON.parse(options.body)
    const index = cachedPlans.findIndex(p => p.id === id)
    if (index === -1) {
      return { code: 404, message: '种植计划不存在', data: null } as ApiResponse<null>
    }
    const existing = cachedPlans[index]
    const updatedMaterials = body.materials.map(m => {
      const existingMat = existing.materials.find(em => em.inventoryId === m.inventoryId)
      return {
        ...m,
        actualUsedQuantity: existingMat?.actualUsedQuantity || 0
      }
    })
    const updatedPlan: PlantingPlan = { ...existing, materials: updatedMaterials }
    cachedPlans[index] = updatedPlan
    put<PlantingPlan>('planting_plans', updatedPlan).catch(console.error)
    return { code: 200, message: '更新成功', data: addPlotNameToPlan(updatedPlan) } as ApiResponse<PlantingPlan>
  })
}
