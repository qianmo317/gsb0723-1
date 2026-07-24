import Mock from 'mockjs'
import type {
  HarvestRecord,
  HarvestStatistics,
  Plot,
  PlantingPlan,
  Inventory,
  InventoryRecord,
  ApiResponse,
  InventoryDeduction,
  EquipmentUsage
} from '@/types'
import { useIndexedDB } from '@/composables/useIndexedDB'
import { generateId } from '@/utils/generateId'
import {
  computeDeductionsForPlan,
  validateHarvestDeductions,
  sortHarvestsByDate
} from '@/utils/harvestDeduction'

const { getAll, add, put, remove, checkAndInitialize, bulkAdd } = useIndexedDB()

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

let cachedHarvestRecords: HarvestRecord[] = []
let cachedPlots: Plot[] = []
let cachedPlans: PlantingPlan[] = []
let cachedInventories: Inventory[] = []
let cachedInventoryRecords: InventoryRecord[] = []

function getWeightedRandomMonth(): number {
  const totalWeight = monthlyDistribution.reduce((sum, item) => sum + item.weight, 0)
  let random = Mock.Random.integer(1, totalWeight)
  for (const item of monthlyDistribution) {
    random -= item.weight
    if (random <= 0) return item.month
  }
  return 7
}

function generateRandomHarvestDate(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = getWeightedRandomMonth()
  const day = Mock.Random.integer(1, 28)
  const date = new Date(year, month - 1, day)
  if (date > now) date.setFullYear(year - 1)
  return date.toISOString().split('T')[0]
}

function getPlotNameMap(): Map<string, string> {
  return new Map(cachedPlots.map(p => [p.id, p.name]))
}

function addPlotNameToRecord(record: HarvestRecord): HarvestRecord {
  const plotMap = getPlotNameMap()
  return {
    ...record,
    plotName: record.plotName || plotMap.get(record.plotId)
  }
}

async function preloadData() {
  try {
    cachedHarvestRecords = await getAll<HarvestRecord>('harvest_records')
    cachedPlots = await getAll<Plot>('plots')
    cachedPlans = await getAll<PlantingPlan>('planting_plans')
    cachedInventories = await getAll<Inventory>('inventories')
    cachedInventoryRecords = await getAll<InventoryRecord>('inventory_records')
  } catch (e) {
    console.error('preloadData error:', e)
  }
}

function generateMockHarvestRecords(): HarvestRecord[] {
  const records: HarvestRecord[] = []
  const harvestedPlans = cachedPlans.filter(p => p.status === 'harvested' && p.plannedInputs && p.plannedInputs.length > 0)
  const count = Mock.Random.integer(20, 30)

  for (let i = 0; i < count; i++) {
    const plot = cachedPlots.length > 0 ? cachedPlots[Mock.Random.integer(0, cachedPlots.length - 1)] : null
    const plan = harvestedPlans.length > 0 && Mock.Random.boolean()
      ? harvestedPlans[Mock.Random.integer(0, harvestedPlans.length - 1)]
      : null

    const crop = plan?.crop || cropTypes[Mock.Random.integer(0, cropTypes.length - 1)]
    const quality = qualities[Mock.Random.integer(0, 3)]
    const harvestDate = generateRandomHarvestDate()
    const createdAt = new Date(harvestDate).toISOString()
    const yieldVal = Mock.Random.float(100, 10000, 1, 2)

    const record: HarvestRecord = {
      id: generateId(),
      planId: plan?.id || '',
      crop,
      plotId: plot?.id || (plan?.plotId || generateId()),
      plotName: plot?.name,
      yield: yieldVal,
      unit: units[Mock.Random.integer(0, 3)],
      quality,
      harvestDate,
      harvester: harvesters[Mock.Random.integer(0, harvesters.length - 1)],
      isFinal: Math.random() < 0.3,
      deductions: [],
      equipmentUsage: [],
      costOverrun: false,
      remark: remarks[Mock.Random.integer(0, remarks.length - 1)],
      createdAt
    }

    records.push(record)
  }

  return records.sort((a, b) => new Date(b.harvestDate).getTime() - new Date(a.harvestDate).getTime())
}

async function initializeMockData() {
  cachedPlots = await getAll<Plot>('plots')
  cachedPlans = await getAll<PlantingPlan>('planting_plans')
  cachedInventories = await getAll<Inventory>('inventories')
  cachedInventoryRecords = await getAll<InventoryRecord>('inventory_records')

  const existingRecords = await getAll<HarvestRecord>('harvest_records')
  if (existingRecords.length === 0) {
    const mockRecords = generateMockHarvestRecords()
    await bulkAdd<HarvestRecord>('harvest_records', mockRecords)
    cachedHarvestRecords = mockRecords
  } else {
    cachedHarvestRecords = existingRecords.map(r => ({
      ...r,
      isFinal: r.isFinal ?? false,
      deductions: r.deductions || [],
      equipmentUsage: r.equipmentUsage || [],
      costOverrun: r.costOverrun || false,
      planId: r.planId || ''
    }))
  }
}

function calculateStatistics(records: HarvestRecord[]): HarvestStatistics {
  const totalYield = records.reduce((sum, r) => sum + r.yield, 0)
  const totalRecords = records.length
  const costOverrunCount = records.filter(r => r.costOverrun).length

  const monthlyData: { month: string; yield: number }[] = []
  const cropDistribution: { crop: string; yield: number }[] = []
  const qualityDistribution: { quality: string; count: number }[] = []

  const qualityLabels: Record<QualityLevel, string> = {
    excellent: '优', good: '良', average: '中', poor: '差'
  }

  const monthYieldMap = new Map<string, number>()
  const cropYieldMap = new Map<string, number>()
  const qualityCountMap = new Map<string, number>()

  records.forEach((record) => {
    const month = record.harvestDate.substring(0, 7)
    monthYieldMap.set(month, (monthYieldMap.get(month) || 0) + record.yield)
    cropYieldMap.set(record.crop, (cropYieldMap.get(record.crop) || 0) + record.yield)
    const qualityLabel = qualityLabels[record.quality]
    qualityCountMap.set(qualityLabel, (qualityCountMap.get(qualityLabel) || 0) + 1)
  })

  monthYieldMap.forEach((value, key) => monthlyData.push({ month: key, yield: value }))
  monthlyData.sort((a, b) => a.month.localeCompare(b.month))

  cropYieldMap.forEach((value, key) => cropDistribution.push({ crop: key, yield: value }))
  cropDistribution.sort((a, b) => b.yield - a.yield)

  qualityCountMap.forEach((value, key) => qualityDistribution.push({ quality: key, count: value }))

  return { totalYield, totalRecords, costOverrunCount, monthlyData, cropDistribution, qualityDistribution }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

interface RecalcPlanResult {
  updatedHarvests: HarvestRecord[]
  updatedInventories: Inventory[]
  removedRecordIds: string[]
  newRecords: InventoryRecord[]
  errors: string[]
}

function reverseDeductionsPure(inventories: Inventory[], harvest: HarvestRecord): Inventory[] {
  const invMap = new Map(inventories.map(i => [i.id, { ...i }]))

  harvest.deductions?.forEach(d => {
    const inv = invMap.get(d.inventoryId)
    if (inv) {
      inv.quantity = round2(inv.quantity + d.quantity)
    }
  })

  harvest.equipmentUsage?.forEach(eu => {
    const inv = invMap.get(eu.inventoryId)
    if (inv) {
      inv.usageCount = Math.max(0, (inv.usageCount || 0) - eu.usageCount)
    }
  })

  return Array.from(invMap.values())
}

function applyDeductionsPure(
  inventories: Inventory[],
  harvest: HarvestRecord,
  deductions: InventoryDeduction[],
  equipmentUsage: EquipmentUsage[]
): { inventories: Inventory[]; records: InventoryRecord[] } {
  const invMap = new Map(inventories.map(i => [i.id, { ...i }]))
  const newRecords: InventoryRecord[] = []

  deductions.forEach(d => {
    const inv = invMap.get(d.inventoryId)
    if (inv) {
      inv.quantity = round2(inv.quantity - d.quantity)
      if (inv.quantity < 0) inv.quantity = 0

      newRecords.push({
        id: generateId(),
        inventoryId: d.inventoryId,
        inventoryName: d.inventoryName || inv.name,
        type: 'out',
        quantity: d.quantity,
        operator: harvest.harvester,
        date: harvest.harvestDate,
        source: 'harvest',
        harvestRecordId: harvest.id,
        remark: `采收扣减：${harvest.crop} - ${harvest.yield}${harvest.unit}`
      })
    }
  })

  equipmentUsage.forEach(eu => {
    const inv = invMap.get(eu.inventoryId)
    if (inv) {
      inv.usageCount = (inv.usageCount || 0) + eu.usageCount
    }
  })

  return { inventories: Array.from(invMap.values()), records: newRecords }
}

function collectHarvestRecordIds(harvestIds: string[]): string[] {
  const idSet = new Set(harvestIds)
  return cachedInventoryRecords
    .filter(r => r.type === 'out' && r.source === 'harvest' && r.harvestRecordId && idSet.has(r.harvestRecordId))
    .map(r => r.id)
}

function recalcPlanHarvests(planId: string, baseInventories?: Inventory[]): RecalcPlanResult {
  const plan = cachedPlans.find(p => p.id === planId)
  const planHarvests = cachedHarvestRecords.filter(h => h.planId === planId)

  if (!plan || planHarvests.length === 0) {
    return {
      updatedHarvests: [],
      updatedInventories: baseInventories ? baseInventories.map(i => ({ ...i })) : cachedInventories.map(i => ({ ...i })),
      removedRecordIds: [],
      newRecords: [],
      errors: []
    }
  }

  const startInventories = baseInventories || cachedInventories

  const removedRecordIds = collectHarvestRecordIds(planHarvests.map(h => h.id))

  let workingInventories = startInventories.map(i => ({ ...i }))
  planHarvests.forEach(h => {
    workingInventories = reverseDeductionsPure(workingInventories, h)
  })

  const deductionMap = computeDeductionsForPlan(plan, planHarvests)
  const errors = validateHarvestDeductions(plan, planHarvests, workingInventories, deductionMap)

  if (errors.length > 0) {
    return { updatedHarvests: [], updatedInventories: [], removedRecordIds: [], newRecords: [], errors: errors.map(e => e.message) }
  }

  const sortedHarvests = sortHarvestsByDate(planHarvests)
  const totalActualYield = sortedHarvests.reduce((s, h) => s + h.yield, 0)
  const isOverHarvest = totalActualYield > plan.expectedYield

  const updatedHarvests: HarvestRecord[] = []
  const newRecords: InventoryRecord[] = []
  let currentInventories = workingInventories

  sortedHarvests.forEach(harvest => {
    const deductions = deductionMap.get(harvest.id) || []
    const { inventories: newInv, records } = applyDeductionsPure(currentInventories, harvest, deductions, harvest.equipmentUsage || [])
    currentInventories = newInv
    newRecords.push(...records)
    updatedHarvests.push({ ...harvest, deductions, costOverrun: isOverHarvest })
  })

  return { updatedHarvests, updatedInventories: currentInventories, removedRecordIds, newRecords, errors: [] }
}

function commitRecalcChanges(
  result: RecalcPlanResult,
  originalInventories: Inventory[]
) {
  result.removedRecordIds.forEach(id => {
    const idx = cachedInventoryRecords.findIndex(r => r.id === id)
    if (idx !== -1) cachedInventoryRecords.splice(idx, 1)
    remove('inventory_records', id).catch(console.error)
  })

  result.newRecords.forEach(r => {
    cachedInventoryRecords.push(r)
    add<InventoryRecord>('inventory_records', r).catch(console.error)
  })

  result.updatedInventories.forEach(inv => {
    const orig = originalInventories.find(i => i.id === inv.id)
    if (!orig || orig.quantity !== inv.quantity || orig.usageCount !== inv.usageCount) {
      put<Inventory>('inventories', inv).catch(console.error)
      const idx = cachedInventories.findIndex(i => i.id === inv.id)
      if (idx !== -1) cachedInventories[idx] = inv
      else cachedInventories.push(inv)
    }
  })

  result.updatedHarvests.forEach(h => {
    put<HarvestRecord>('harvest_records', h).catch(console.error)
    const idx = cachedHarvestRecords.findIndex(r => r.id === h.id)
    if (idx !== -1) cachedHarvestRecords[idx] = h
    else cachedHarvestRecords.push(h)
  })
}

function snapshotCaches(): { inventories: Inventory[]; records: InventoryRecord[] } {
  return {
    inventories: cachedInventories.map(i => ({ ...i })),
    records: cachedInventoryRecords.map(r => ({ ...r }))
  }
}

function restoreCaches(snapshot: { inventories: Inventory[]; records: InventoryRecord[] }) {
  cachedInventories = snapshot.inventories
  cachedInventoryRecords = snapshot.records
}

export function setupHarvestMock() {
  checkAndInitialize(initializeMockData)
  preloadData()

  Mock.mock(RegExp('/api/harvest\\?.*'), 'get', function() {
    const plotMap = getPlotNameMap()
    const records = cachedHarvestRecords.map(r => addPlotNameToRecord(r))
    return {
      code: 200,
      message: '获取成功',
      data: records.sort((a, b) => new Date(b.harvestDate).getTime() - new Date(a.harvestDate).getTime())
    } as ApiResponse<HarvestRecord[]>
  })

  Mock.mock('/api/harvest', 'get', function() {
    const plotMap = getPlotNameMap()
    const records = cachedHarvestRecords.map(r => addPlotNameToRecord(r))
    return {
      code: 200,
      message: '获取成功',
      data: records.sort((a, b) => new Date(b.harvestDate).getTime() - new Date(a.harvestDate).getTime())
    } as ApiResponse<HarvestRecord[]>
  })

  Mock.mock('/api/harvest/statistics', 'get', function() {
    return {
      code: 200,
      message: '获取成功',
      data: calculateStatistics(cachedHarvestRecords)
    } as ApiResponse<HarvestStatistics>
  })

  Mock.mock(RegExp('/api/harvest/plan/[^/]+$'), 'get', function(options: any) {
    const planId = options.url.split('/').pop()
    const records = cachedHarvestRecords.filter(r => r.planId === planId)
    const plotMap = getPlotNameMap()
    return {
      code: 200,
      message: '获取成功',
      data: records.map(r => addPlotNameToRecord(r)).sort((a, b) => new Date(a.harvestDate).getTime() - new Date(b.harvestDate).getTime())
    } as ApiResponse<HarvestRecord[]>
  })

  Mock.mock(RegExp('/api/harvest/(?!statistics$)[^/]+$'), 'get', function(options: any) {
    const id = options.url.split('/').pop()
    const record = cachedHarvestRecords.find(r => r.id === id)
    if (!record) {
      return { code: 404, message: '采收记录不存在', data: null } as ApiResponse<null>
    }
    return {
      code: 200,
      message: '获取成功',
      data: addPlotNameToRecord(record)
    } as ApiResponse<HarvestRecord>
  })

  Mock.mock('/api/harvest', 'post', function(options: any) {
    const body = JSON.parse(options.body)
    const plotMap = getPlotNameMap()

    const newRecord: HarvestRecord = {
      ...body,
      id: generateId(),
      plotName: body.plotName || plotMap.get(body.plotId),
      planId: body.planId || '',
      isFinal: body.isFinal || false,
      deductions: [],
      equipmentUsage: body.equipmentUsage || [],
      costOverrun: false,
      createdAt: new Date().toISOString()
    }

    if (newRecord.planId) {
      cachedHarvestRecords.push(newRecord)

      const snapshot = snapshotCaches()
      const result = recalcPlanHarvests(newRecord.planId)

      if (result.errors.length > 0) {
        const idx = cachedHarvestRecords.findIndex(r => r.id === newRecord.id)
        if (idx !== -1) cachedHarvestRecords.splice(idx, 1)
        restoreCaches(snapshot)
        return {
          code: 400,
          message: result.errors.join('；'),
          data: null
        } as ApiResponse<null>
      }

      commitRecalcChanges(result, snapshot.inventories)
      add<HarvestRecord>('harvest_records', newRecord).catch(console.error)

      const plan = cachedPlans.find(p => p.id === newRecord.planId)
      if (plan) {
        const allPlanHarvests = cachedHarvestRecords.filter(h => h.planId === newRecord.planId)
        const totalYield = allPlanHarvests.reduce((s, h) => s + h.yield, 0)
        const hasFinal = allPlanHarvests.some(h => h.isFinal)
        const updatedPlan = {
          ...plan,
          actualYield: Math.round(totalYield * 100) / 100,
          actualHarvestDate: hasFinal ? allPlanHarvests.sort((a, b) => new Date(b.harvestDate).getTime() - new Date(a.harvestDate).getTime())[0].harvestDate : plan.actualHarvestDate,
          status: hasFinal ? 'harvested' as const : plan.status
        }
        const planIdx = cachedPlans.findIndex(p => p.id === plan.id)
        if (planIdx !== -1) cachedPlans[planIdx] = updatedPlan
        put<PlantingPlan>('planting_plans', updatedPlan).catch(console.error)
      }

      const finalRecord = result.updatedHarvests.find(h => h.id === newRecord.id) || newRecord
      return {
        code: 200,
        message: finalRecord.costOverrun ? '采收成功，但实际产量超出预计，农资消耗偏高，请注意成本控制' : '创建成功',
        data: addPlotNameToRecord(finalRecord)
      } as ApiResponse<HarvestRecord>
    }

    cachedHarvestRecords.push(newRecord)
    add<HarvestRecord>('harvest_records', newRecord).catch(console.error)
    return {
      code: 200,
      message: '创建成功',
      data: addPlotNameToRecord(newRecord)
    } as ApiResponse<HarvestRecord>
  })

  Mock.mock(RegExp('/api/harvest/(?!statistics$)[^/]+$'), 'put', function(options: any) {
    const id = options.url.split('/').pop()
    const body = JSON.parse(options.body)

    const index = cachedHarvestRecords.findIndex(r => r.id === id)
    if (index === -1) {
      return { code: 404, message: '采收记录不存在', data: null } as ApiResponse<null>
    }

    const oldRecord = cachedHarvestRecords[index]
    const originalPlanId = oldRecord.planId

    const updatedRecord: HarvestRecord = {
      ...oldRecord,
      ...body,
      id,
      deductions: oldRecord.deductions,
      costOverrun: oldRecord.costOverrun,
      planId: body.planId || oldRecord.planId || '',
      equipmentUsage: body.equipmentUsage || oldRecord.equipmentUsage || []
    }

    const snapshot = snapshotCaches()

    cachedHarvestRecords[index] = updatedRecord

    const affectedPlanIds = new Set<string>()
    if (originalPlanId) affectedPlanIds.add(originalPlanId)
    if (updatedRecord.planId && updatedRecord.planId !== originalPlanId) affectedPlanIds.add(updatedRecord.planId)

    let allErrors: string[] = []
    const allUpdatedHarvests: HarvestRecord[] = []
    const allRemovedRecordIds: string[] = []
    const allNewRecords: InventoryRecord[] = []
    let workingInv: Inventory[] = [...snapshot.inventories]

    for (const planId of affectedPlanIds) {
      const result = recalcPlanHarvests(planId, workingInv)
      if (result.errors.length > 0) {
        allErrors = allErrors.concat(result.errors)
        break
      }
      workingInv = result.updatedInventories
      allUpdatedHarvests.push(...result.updatedHarvests)
      allRemovedRecordIds.push(...result.removedRecordIds)
      allNewRecords.push(...result.newRecords)
    }

    if (allErrors.length > 0) {
      cachedHarvestRecords[index] = oldRecord
      restoreCaches(snapshot)
      return {
        code: 400,
        message: allErrors.join('；'),
        data: null
      } as ApiResponse<null>
    }

    const combinedResult: RecalcPlanResult = {
      updatedHarvests: allUpdatedHarvests,
      updatedInventories: workingInv,
      removedRecordIds: allRemovedRecordIds,
      newRecords: allNewRecords,
      errors: []
    }
    commitRecalcChanges(combinedResult, snapshot.inventories)

    for (const planId of affectedPlanIds) {
      const plan = cachedPlans.find(p => p.id === planId)
      if (plan) {
        const allPlanHarvests = cachedHarvestRecords.filter(h => h.planId === planId)
        const totalYield = allPlanHarvests.reduce((s, h) => s + h.yield, 0)
        const hasFinal = allPlanHarvests.some(h => h.isFinal)
        const updatedPlan = {
          ...plan,
          actualYield: allPlanHarvests.length > 0 ? Math.round(totalYield * 100) / 100 : undefined,
          actualHarvestDate: hasFinal ? allPlanHarvests.sort((a, b) => new Date(b.harvestDate).getTime() - new Date(a.harvestDate).getTime())[0].harvestDate : (allPlanHarvests.length > 0 ? plan.actualHarvestDate : undefined),
          status: hasFinal ? 'harvested' as const : (plan.status === 'harvested' ? 'growing' as const : plan.status)
        }
        const planIdx = cachedPlans.findIndex(p => p.id === planId)
        if (planIdx !== -1) cachedPlans[planIdx] = updatedPlan
        put<PlantingPlan>('planting_plans', updatedPlan).catch(console.error)
      }
    }

    const finalRecord = cachedHarvestRecords.find(r => r.id === id)!
    return {
      code: 200,
      message: finalRecord.costOverrun ? '更新成功，但实际产量超出预计，农资消耗偏高' : '更新成功',
      data: addPlotNameToRecord(finalRecord)
    } as ApiResponse<HarvestRecord>
  })

  Mock.mock(RegExp('/api/harvest/(?!statistics$)[^/]+$'), 'delete', function(options: any) {
    const id = options.url.split('/').pop()
    const index = cachedHarvestRecords.findIndex(r => r.id === id)
    if (index === -1) {
      return { code: 404, message: '采收记录不存在', data: null } as ApiResponse<null>
    }

    const record = cachedHarvestRecords[index]
    const planId = record.planId

    const deletedRecordIds = collectHarvestRecordIds([id])
    const snapshot = snapshotCaches()

    cachedHarvestRecords.splice(index, 1)

    if (planId) {
      const result = recalcPlanHarvests(planId)

      if (result.errors.length > 0) {
        cachedHarvestRecords.splice(index, 0, record)
        restoreCaches(snapshot)
        return {
          code: 400,
          message: '无法删除：' + result.errors.join('；'),
          data: null
        } as ApiResponse<null>
      }

      const combinedResult: RecalcPlanResult = {
        ...result,
        removedRecordIds: [...result.removedRecordIds, ...deletedRecordIds]
      }
      commitRecalcChanges(combinedResult, snapshot.inventories)

      const plan = cachedPlans.find(p => p.id === planId)
      if (plan) {
        const remaining = cachedHarvestRecords.filter(h => h.planId === planId)
        const totalYield = remaining.reduce((s, h) => s + h.yield, 0)
        const hasFinal = remaining.some(h => h.isFinal)
        const updatedPlan = {
          ...plan,
          actualYield: remaining.length > 0 ? Math.round(totalYield * 100) / 100 : undefined,
          actualHarvestDate: hasFinal ? remaining.sort((a, b) => new Date(b.harvestDate).getTime() - new Date(a.harvestDate).getTime())[0].harvestDate : undefined,
          status: (hasFinal ? 'harvested' : (remaining.length > 0 ? 'growing' : 'planting')) as PlantingPlan['status']
        }
        const planIdx = cachedPlans.findIndex(p => p.id === planId)
        if (planIdx !== -1) cachedPlans[planIdx] = updatedPlan
        put<PlantingPlan>('planting_plans', updatedPlan).catch(console.error)
      }
    } else {
      deletedRecordIds.forEach(rid => {
        const idx = cachedInventoryRecords.findIndex(r => r.id === rid)
        if (idx !== -1) cachedInventoryRecords.splice(idx, 1)
        remove('inventory_records', rid).catch(console.error)
      })
    }

    remove('harvest_records', id).catch(console.error)

    return { code: 200, message: '删除成功，库存已回滚', data: null } as ApiResponse<null>
  })

  Mock.mock(RegExp('/api/harvest/plot/[^/]+$'), 'get', function(options: any) {
    const plotId = options.url.split('/').pop()
    const records = cachedHarvestRecords.filter(r => r.plotId === plotId)
    const plotMap = getPlotNameMap()
    return {
      code: 200,
      message: '获取成功',
      data: records.map(r => addPlotNameToRecord(r)).sort((a, b) => new Date(b.harvestDate).getTime() - new Date(a.harvestDate).getTime())
    } as ApiResponse<HarvestRecord[]>
  })
}