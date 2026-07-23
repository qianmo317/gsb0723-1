import Mock from 'mockjs'
import type { HarvestRecord, HarvestStatistics, Plot, PlantingPlan, ApiResponse } from '@/types'
import { useIndexedDB } from '@/composables/useIndexedDB'
import { generateId } from '@/utils/generateId'

const { getAll, add, put, remove, get, checkAndInitialize, bulkAdd, getByIndex } = useIndexedDB()

type QualityLevel = 'excellent' | 'good' | 'average' | 'poor'

const cropTypes = [
  '水稻', '小麦', '玉米', '大豆', '花生', '棉花', '油菜', '甘蔗',
  '番茄', '黄瓜', '茄子', '辣椒', '白菜', '萝卜', '土豆', '红薯',
  '苹果', '梨', '桃', '葡萄', '草莓', '西瓜', '甜瓜', '柑橘'
]

const units = ['公斤', '吨', '斤', '千克']
const qualities: QualityLevel[] = ['excellent', 'good', 'average', 'poor']
const harvesters = ['张三', '李四', '王五', '赵六', '钱七', '孙八', '周九', '吴十', '郑十一', '王十二']
const remarks = [
  '丰收年，品质优良',
  '受天气影响，产量略低',
  '病虫害较轻，品质良好',
  '采用新种植技术，产量提高',
  '有机种植，品质上乘',
  '机械化采收，效率高',
  '人工精选，品质保证',
  '晚收一周，甜度增加',
  '早收，避免雨季',
  '正常采收，品质稳定'
]

const monthlyDistribution = [
  { month: 1, weight: 3 },
  { month: 2, weight: 4 },
  { month: 3, weight: 6 },
  { month: 4, weight: 8 },
  { month: 5, weight: 12 },
  { month: 6, weight: 15 },
  { month: 7, weight: 18 },
  { month: 8, weight: 16 },
  { month: 9, weight: 14 },
  { month: 10, weight: 10 },
  { month: 11, weight: 7 },
  { month: 12, weight: 4 }
]

function getWeightedRandomMonth(): number {
  const totalWeight = monthlyDistribution.reduce((sum, item) => sum + item.weight, 0)
  let random = Mock.Random.integer(1, totalWeight)

  for (const item of monthlyDistribution) {
    random -= item.weight
    if (random <= 0) {
      return item.month
    }
  }

  return 7
}

function generateRandomHarvestDate(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = getWeightedRandomMonth()
  const day = Mock.Random.integer(1, 28)
  const date = new Date(year, month - 1, day)

  if (date > now) {
    date.setFullYear(year - 1)
  }

  return date.toISOString().split('T')[0]
}

let cachedHarvestRecords: HarvestRecord[] = []
let cachedPlots: Plot[] = []

async function preloadData() {
  try {
    cachedHarvestRecords = await getAll<HarvestRecord>('harvest_records')
    cachedPlots = await getAll<Plot>('plots')
  } catch (e) {
    console.error('preloadData error:', e)
  }
}

function getPlotNameMap(): Map<string, string> {
  return new Map(cachedPlots.map(p => [p.id, p.name]))
}

function addPlotNameToRecord(record: HarvestRecord, plotMap: Map<string, string>): HarvestRecord {
  return {
    ...record,
    plotName: record.plotName || plotMap.get(record.plotId)
  }
}

function sortRecordsByDate(records: HarvestRecord[]): HarvestRecord[] {
  return [...records].sort((a, b) => new Date(b.harvestDate).getTime() - new Date(a.harvestDate).getTime())
}

async function generateMockHarvestRecords(): Promise<HarvestRecord[]> {
  const records: HarvestRecord[] = []
  const plots = await getAll<Plot>('plots')
  const plans = await getAll<PlantingPlan>('planting_plans')
  const harvestedPlans = plans.filter(p => p.status === 'harvested')
  const count = Mock.Random.integer(20, 30)

  for (let i = 0; i < count; i++) {
    const plot = plots.length > 0 ? plots[Mock.Random.integer(0, plots.length - 1)] : null
    const plan = harvestedPlans.length > 0 && Mock.Random.boolean()
      ? harvestedPlans[Mock.Random.integer(0, harvestedPlans.length - 1)]
      : null

    const crop = plan?.crop || cropTypes[Mock.Random.integer(0, cropTypes.length - 1)]
    const quality = qualities[Mock.Random.integer(0, 3)]
    const harvestDate = generateRandomHarvestDate()
    const createdAt = new Date(harvestDate).toISOString()

    const record: HarvestRecord = {
      id: generateId(),
      planId: plan?.id,
      crop,
      plotId: plot?.id || generateId(),
      plotName: plot?.name,
      yield: Mock.Random.float(100, 10000, 1, 2),
      unit: units[Mock.Random.integer(0, 3)],
      quality,
      harvestDate,
      harvester: harvesters[Mock.Random.integer(0, harvesters.length - 1)],
      remark: remarks[Mock.Random.integer(0, remarks.length - 1)],
      createdAt
    }

    records.push(record)
  }

  return records.sort((a, b) => new Date(b.harvestDate).getTime() - new Date(a.harvestDate).getTime())
}

async function initializeMockData() {
  const records = await getAll<HarvestRecord>('harvest_records')
  if (records.length === 0) {
    const mockRecords = await generateMockHarvestRecords()
    await bulkAdd<HarvestRecord>('harvest_records', mockRecords)
    cachedHarvestRecords = mockRecords
  } else {
    cachedHarvestRecords = records
  }
  cachedPlots = await getAll<Plot>('plots')
}

function calculateStatistics(records: HarvestRecord[]): HarvestStatistics {
  const totalYield = records.reduce((sum, r) => sum + r.yield, 0)
  const totalRecords = records.length

  const monthlyData: { month: string; yield: number }[] = []
  const cropDistribution: { crop: string; yield: number }[] = []
  const qualityDistribution: { quality: string; count: number }[] = []

  const qualityMap: Record<QualityLevel, string> = {
    excellent: '优',
    good: '良',
    average: '中',
    poor: '差'
  }

  const monthYieldMap = new Map<string, number>()
  const cropYieldMap = new Map<string, number>()
  const qualityCountMap = new Map<string, number>()

  records.forEach((record) => {
    const month = record.harvestDate.substring(0, 7)
    monthYieldMap.set(month, (monthYieldMap.get(month) || 0) + record.yield)

    cropYieldMap.set(record.crop, (cropYieldMap.get(record.crop) || 0) + record.yield)

    const qualityLabel = qualityMap[record.quality]
    qualityCountMap.set(qualityLabel, (qualityCountMap.get(qualityLabel) || 0) + 1)
  })

  monthYieldMap.forEach((value, key) => {
    monthlyData.push({ month: key, yield: value })
  })
  monthlyData.sort((a, b) => a.month.localeCompare(b.month))

  cropYieldMap.forEach((value, key) => {
    cropDistribution.push({ crop: key, yield: value })
  })
  cropDistribution.sort((a, b) => b.yield - a.yield)

  qualityCountMap.forEach((value, key) => {
    qualityDistribution.push({ quality: key, count: value })
  })

  return {
    totalYield,
    totalRecords,
    monthlyData,
    cropDistribution,
    qualityDistribution
  }
}

export function setupHarvestMock() {
  checkAndInitialize(initializeMockData)
  preloadData()

  Mock.mock(RegExp('/api/harvest\\?.*'), 'get', function() {
    const plotMap = getPlotNameMap()
    const recordsWithPlotNames = cachedHarvestRecords.map(record => addPlotNameToRecord(record, plotMap))
    return {
      code: 200,
      message: '获取成功',
      data: sortRecordsByDate(recordsWithPlotNames)
    } as ApiResponse<HarvestRecord[]>
  })

  Mock.mock('/api/harvest', 'get', function() {
    const plotMap = getPlotNameMap()
    const recordsWithPlotNames = cachedHarvestRecords.map(record => addPlotNameToRecord(record, plotMap))
    return {
      code: 200,
      message: '获取成功',
      data: sortRecordsByDate(recordsWithPlotNames)
    } as ApiResponse<HarvestRecord[]>
  })

  Mock.mock('/api/harvest/statistics', 'get', function() {
    const statistics = calculateStatistics(cachedHarvestRecords)
    return {
      code: 200,
      message: '获取成功',
      data: statistics
    } as ApiResponse<HarvestStatistics>
  })

  Mock.mock(RegExp('/api/harvest/[^/]+$'), 'get', function(options: any) {
    const id = options.url.split('/').pop()
    const record = cachedHarvestRecords.find(r => r.id === id)

    if (!record) {
      return {
        code: 404,
        message: '采收记录不存在',
        data: null
      } as ApiResponse<null>
    }

    const plotMap = getPlotNameMap()
    const recordWithPlotName = addPlotNameToRecord(record, plotMap)

    return {
      code: 200,
      message: '获取成功',
      data: recordWithPlotName
    } as ApiResponse<HarvestRecord>
  })

  Mock.mock('/api/harvest', 'post', function(options: any) {
    const body: Omit<HarvestRecord, 'id' | 'createdAt'> = JSON.parse(options.body)
    const plotMap = getPlotNameMap()

    const newRecord: HarvestRecord = {
      ...body,
      id: generateId(),
      plotName: body.plotName || plotMap.get(body.plotId),
      createdAt: new Date().toISOString()
    }

    cachedHarvestRecords.push(newRecord)
    add<HarvestRecord>('harvest_records', newRecord).catch(console.error)
    return {
      code: 200,
      message: '创建成功',
      data: newRecord
    } as ApiResponse<HarvestRecord>
  })

  Mock.mock(RegExp('/api/harvest/[^/]+$'), 'put', function(options: any) {
    const id = options.url.split('/').pop()
    const body: Partial<HarvestRecord> = JSON.parse(options.body)

    const index = cachedHarvestRecords.findIndex(r => r.id === id)
    if (index === -1) {
      return {
        code: 404,
        message: '采收记录不存在',
        data: null
      } as ApiResponse<null>
    }

    const updatedRecord: HarvestRecord = {
      ...cachedHarvestRecords[index],
      ...body,
      id
    }

    cachedHarvestRecords[index] = updatedRecord
    put<HarvestRecord>('harvest_records', updatedRecord).catch(console.error)
    return {
      code: 200,
      message: '更新成功',
      data: updatedRecord
    } as ApiResponse<HarvestRecord>
  })

  Mock.mock(RegExp('/api/harvest/[^/]+$'), 'delete', function(options: any) {
    const id = options.url.split('/').pop()

    const index = cachedHarvestRecords.findIndex(r => r.id === id)
    if (index === -1) {
      return {
        code: 404,
        message: '采收记录不存在',
        data: null
      } as ApiResponse<null>
    }

    cachedHarvestRecords.splice(index, 1)
    remove('harvest_records', id).catch(console.error)
    return {
      code: 200,
      message: '删除成功',
      data: null
    } as ApiResponse<null>
  })

  Mock.mock(RegExp('/api/harvest/plot/[^/]+$'), 'get', function(options: any) {
    const plotId = options.url.split('/').pop()
    const records = cachedHarvestRecords.filter(r => r.plotId === plotId)
    const plotMap = getPlotNameMap()
    const recordsWithPlotNames = records.map(record => addPlotNameToRecord(record, plotMap))

    return {
      code: 200,
      message: '获取成功',
      data: sortRecordsByDate(recordsWithPlotNames)
    } as ApiResponse<HarvestRecord[]>
  })
}
