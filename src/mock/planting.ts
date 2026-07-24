import Mock from 'mockjs'
import type { PlantingPlan, Plot, Inventory, PlannedInput, ApiResponse } from '@/types'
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
  '棉花': ['陆地棉', '海岛棉', '长绒棉', '彩色棉'],
  '油菜': ['甘蓝型', '白菜型', '芥菜型'],
  '甘蔗': ['糖蔗', '果蔗', '紫皮蔗', '青皮蔗'],
  '番茄': ['大红番茄', '粉红番茄', '樱桃番茄', '牛排番茄'],
  '黄瓜': ['刺黄瓜', '水果黄瓜', '华南黄瓜', '华北黄瓜'],
  '茄子': ['圆茄', '长茄', '矮茄', '彩茄'],
  '辣椒': ['尖椒', '甜椒', '朝天椒', '线椒'],
  '白菜': ['大白菜', '小白菜', '娃娃菜', '紫白菜'],
  '萝卜': ['白萝卜', '红萝卜', '青萝卜', '胡萝卜'],
  '土豆': ['土豆', '紫薯', '红薯', '白薯'],
  '苹果': ['红富士', '嘎啦', '金帅', '花牛'],
  '梨': ['鸭梨', '雪梨', '酥梨', '香梨'],
  '桃': ['水蜜桃', '油桃', '蟠桃', '黄桃'],
  '葡萄': ['巨峰', '夏黑', '阳光玫瑰', '红提'],
  '草莓': ['红颜', '章姬', '甜查理', '法兰地'],
  '西瓜': ['麒麟瓜', '黑美人', '无籽瓜', '小凤瓜'],
  '甜瓜': ['哈密瓜', '白兰瓜', '网纹瓜', '羊角蜜']
}

const statuses: PlantingPlan['status'][] = ['planned', 'planting', 'growing', 'harvested']
const remarks = [
  '选用优质品种，预计高产',
  '采用有机种植方式',
  '地膜覆盖栽培',
  '滴灌节水种植',
  '病虫害绿色防控',
  '测土配方施肥',
  '全程机械化作业',
  '与畜牧养殖结合，循环农业'
]

let cachedPlans: PlantingPlan[] = []
let cachedPlots: Plot[] = []
let cachedInventories: Inventory[] = []

function getPlotNameMap(): Map<string, string> {
  return new Map(cachedPlots.map(p => [p.id, p.name]))
}

function addPlotNameToPlan(plan: PlantingPlan): PlantingPlan {
  const plotMap = getPlotNameMap()
  return {
    ...plan,
    plotName: plan.plotName || plotMap.get(plan.plotId),
    plannedInputs: plan.plannedInputs || []
  }
}

async function preloadData() {
  try {
    cachedPlans = await getAll<PlantingPlan>('planting_plans')
    cachedPlots = await getAll<Plot>('plots')
    cachedInventories = await getAll<Inventory>('inventories')
  } catch (e) {
    console.error('preloadData error:', e)
  }
}

function getRandomPlotId(): string {
  if (cachedPlots.length === 0) return generateId()
  return cachedPlots[Mock.Random.integer(0, cachedPlots.length - 1)].id
}

function pickInventoryByCategory(category: string): Inventory | null {
  const items = cachedInventories.filter(i => i.category === category)
  if (items.length === 0) return null
  return items[Mock.Random.integer(0, items.length - 1)]
}

function generatePlannedInputs(): PlannedInput[] {
  const inputs: PlannedInput[] = []

  const seed = pickInventoryByCategory('seed')
  if (seed) {
    inputs.push({
      inventoryId: seed.id,
      inventoryName: seed.name,
      category: 'seed',
      plannedQuantity: Mock.Random.float(5, 100, 1, 2),
      unit: seed.unit
    })
  }

  const fertCount = Mock.Random.integer(1, 2)
  const fertilizers = cachedInventories.filter(i => i.category === 'fertilizer')
  for (let i = 0; i < Math.min(fertCount, fertilizers.length); i++) {
    const fert = fertilizers[Mock.Random.integer(0, fertilizers.length - 1)]
    if (fert && !inputs.find(x => x.inventoryId === fert.id)) {
      inputs.push({
        inventoryId: fert.id,
        inventoryName: fert.name,
        category: 'fertilizer',
        plannedQuantity: Mock.Random.float(5, 80, 1, 2),
        unit: fert.unit
      })
    }
  }

  const pestCount = Mock.Random.integer(0, 2)
  const pesticides = cachedInventories.filter(i => i.category === 'pesticide')
  for (let i = 0; i < pestCount; i++) {
    const pest = pesticides[Mock.Random.integer(0, pesticides.length - 1)]
    if (pest && !inputs.find(x => x.inventoryId === pest.id)) {
      inputs.push({
        inventoryId: pest.id,
        inventoryName: pest.name,
        category: 'pesticide',
        plannedQuantity: Mock.Random.float(2, 30, 1, 2),
        unit: pest.unit
      })
    }
  }

  return inputs
}

function generateMockPlantingPlans(): PlantingPlan[] {
  const plans: PlantingPlan[] = []
  const count = Mock.Random.integer(10, 15)

  for (let i = 0; i < count; i++) {
    const plot = cachedPlots.length > 0 ? cachedPlots[Mock.Random.integer(0, cachedPlots.length - 1)] : null
    const crop = cropTypes[Mock.Random.integer(0, cropTypes.length - 1)]
    const cropVarieties = varieties[crop] || ['常规品种']
    const variety = cropVarieties[Mock.Random.integer(0, cropVarieties.length - 1)]
    const status = statuses[Mock.Random.integer(0, 3)]

    const now = new Date()
    const plantDate = new Date(now.getTime() - Mock.Random.integer(0, 180) * 24 * 60 * 60 * 1000)
    const expectedHarvestDate = new Date(plantDate.getTime() + Mock.Random.integer(60, 180) * 24 * 60 * 60 * 1000)
    const actualHarvestDate = status === 'harvested'
      ? new Date(expectedHarvestDate.getTime() + Mock.Random.integer(-15, 15) * 24 * 60 * 60 * 1000)
      : undefined

    const createdAt = new Date(plantDate.getTime() - Mock.Random.integer(0, 30) * 24 * 60 * 60 * 1000)

    const plan: PlantingPlan = {
      id: generateId(),
      plotId: plot?.id || generateId(),
      plotName: plot?.name,
      crop,
      variety,
      plantDate: plantDate.toISOString().split('T')[0],
      expectedHarvestDate: expectedHarvestDate.toISOString().split('T')[0],
      actualHarvestDate: actualHarvestDate?.toISOString().split('T')[0],
      status,
      expectedYield: Mock.Random.float(500, 10000, 1, 2),
      actualYield: status === 'harvested' ? Mock.Random.float(400, 12000, 1, 2) : undefined,
      plannedInputs: generatePlannedInputs(),
      remark: remarks[Mock.Random.integer(0, remarks.length - 1)],
      createdAt: createdAt.toISOString()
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
    cachedPlans = plans.map(p => ({
      ...p,
      plannedInputs: p.plannedInputs || []
    }))
  }
}

export function getCachedPlans(): PlantingPlan[] {
  return cachedPlans
}

export function updateCachedPlan(plan: PlantingPlan) {
  const idx = cachedPlans.findIndex(p => p.id === plan.id)
  if (idx !== -1) {
    cachedPlans[idx] = plan
  } else {
    cachedPlans.push(plan)
  }
}

export function setupPlantingMock() {
  checkAndInitialize(initializeMockData)
  preloadData()

  Mock.mock(RegExp('/api/planting\\?.*'), 'get', function() {
    const plansWithPlotNames = cachedPlans.map(addPlotNameToPlan)
    return {
      code: 200,
      message: '获取成功',
      data: plansWithPlotNames
    } as ApiResponse<PlantingPlan[]>
  })

  Mock.mock('/api/planting', 'get', function() {
    const plansWithPlotNames = cachedPlans.map(addPlotNameToPlan)
    return {
      code: 200,
      message: '获取成功',
      data: plansWithPlotNames
    } as ApiResponse<PlantingPlan[]>
  })

  Mock.mock(RegExp('/api/planting/[^/]+$'), 'get', function(options: any) {
    const id = options.url.split('/').pop()
    const plan = cachedPlans.find(p => p.id === id)

    if (!plan) {
      return {
        code: 404,
        message: '种植计划不存在',
        data: null
      } as ApiResponse<null>
    }

    const planWithPlotName = addPlotNameToPlan(plan)
    return {
      code: 200,
      message: '获取成功',
      data: planWithPlotName
    } as ApiResponse<PlantingPlan>
  })

  Mock.mock('/api/planting', 'post', function(options: any) {
    const body: Omit<PlantingPlan, 'id' | 'createdAt'> = JSON.parse(options.body)

    const newPlan: PlantingPlan = {
      ...body,
      id: generateId(),
      plannedInputs: body.plannedInputs || [],
      createdAt: new Date().toISOString()
    }

    cachedPlans.push(newPlan)
    add<PlantingPlan>('planting_plans', newPlan).catch(console.error)
    return {
      code: 200,
      message: '创建成功',
      data: addPlotNameToPlan(newPlan)
    } as ApiResponse<PlantingPlan>
  })

  Mock.mock(RegExp('/api/planting/[^/]+$'), 'put', function(options: any) {
    const id = options.url.split('/').pop()
    const body: Partial<PlantingPlan> = JSON.parse(options.body)

    const index = cachedPlans.findIndex(p => p.id === id)
    if (index === -1) {
      return {
        code: 404,
        message: '种植计划不存在',
        data: null
      } as ApiResponse<null>
    }

    const updatedPlan: PlantingPlan = {
      ...cachedPlans[index],
      ...body,
      id,
      plannedInputs: body.plannedInputs || cachedPlans[index].plannedInputs || []
    }

    cachedPlans[index] = updatedPlan
    put<PlantingPlan>('planting_plans', updatedPlan).catch(console.error)
    return {
      code: 200,
      message: '更新成功',
      data: addPlotNameToPlan(updatedPlan)
    } as ApiResponse<PlantingPlan>
  })

  Mock.mock(RegExp('/api/planting/[^/]+$'), 'delete', function(options: any) {
    const id = options.url.split('/').pop()

    const index = cachedPlans.findIndex(p => p.id === id)
    if (index === -1) {
      return {
        code: 404,
        message: '种植计划不存在',
        data: null
      } as ApiResponse<null>
    }

    cachedPlans.splice(index, 1)
    remove('planting_plans', id).catch(console.error)
    return {
      code: 200,
      message: '删除成功',
      data: null
    } as ApiResponse<null>
  })

  Mock.mock(RegExp('/api/planting/plot/[^/]+$'), 'get', function(options: any) {
    const plotId = options.url.split('/').pop()
    const plans = cachedPlans.filter(p => p.plotId === plotId)
    const plansWithPlotNames = plans.map(addPlotNameToPlan)

    return {
      code: 200,
      message: '获取成功',
      data: plansWithPlotNames
    } as ApiResponse<PlantingPlan[]>
  })
}