import Mock from 'mockjs'
import type { PlantingPlan, Plot, ApiResponse } from '@/types'
import { useIndexedDB } from '@/composables/useIndexedDB'
import { generateId } from '@/utils/generateId'

const { getAll, add, put, remove, get, checkAndInitialize, bulkAdd, getByIndex } = useIndexedDB()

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

// —— 供采收事务端点跨模块访问「权威计划缓存」的操作 ——
export function getPlanCache(): PlantingPlan[] {
  return cachedPlans
}

// 用同 id 的新对象替换缓存中的计划（用于更新累计已扣量/状态与回滚还原）
export function setPlanInCache(plan: PlantingPlan): void {
  const idx = cachedPlans.findIndex(p => p.id === plan.id)
  if (idx !== -1) {
    cachedPlans[idx] = plan
  }
}

function getPlotNameMap(): Map<string, string> {
  return new Map(cachedPlots.map(p => [p.id, p.name]))
}

function addPlotNameToPlan(plan: PlantingPlan): PlantingPlan {
  const plotMap = getPlotNameMap()
  return {
    ...plan,
    plotName: plan.plotName || plotMap.get(plan.plotId)
  }
}

async function preloadData() {
  try {
    cachedPlans = normalizePlans(await getAll<PlantingPlan>('planting_plans'))
    cachedPlots = await getAll<Plot>('plots')
  } catch (e) {
    console.error('preloadData error:', e)
  }
}

// 老数据惰性归一：补齐 materials 与每项 deductedQty
function normalizePlans(plans: PlantingPlan[]): PlantingPlan[] {
  return plans.map(p => ({
    ...p,
    materials: (p.materials ?? []).map(m => ({ ...m, deductedQty: m.deductedQty ?? 0 }))
  }))
}

function getRandomPlotId(): string {
  if (cachedPlots.length === 0) return generateId()
  return cachedPlots[Mock.Random.integer(0, cachedPlots.length - 1)].id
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
      remark: remarks[Mock.Random.integer(0, remarks.length - 1)],
      createdAt: createdAt.toISOString()
    }

    plans.push(plan)
  }

  return plans
}

async function initializeMockData() {
  cachedPlots = await getAll<Plot>('plots')
  const plans = await getAll<PlantingPlan>('planting_plans')
  if (plans.length === 0) {
    const mockPlans = generateMockPlantingPlans()
    await bulkAdd<PlantingPlan>('planting_plans', mockPlans)
    cachedPlans = mockPlans
  } else {
    cachedPlans = normalizePlans(plans)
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
      createdAt: new Date().toISOString()
    }

    cachedPlans.push(newPlan)
    add<PlantingPlan>('planting_plans', newPlan).catch(console.error)
    return {
      code: 200,
      message: '创建成功',
      data: newPlan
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
      id
    }

    cachedPlans[index] = updatedPlan
    put<PlantingPlan>('planting_plans', updatedPlan).catch(console.error)
    return {
      code: 200,
      message: '更新成功',
      data: updatedPlan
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
