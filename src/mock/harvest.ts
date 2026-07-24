import Mock from 'mockjs'
import type { HarvestRecord, HarvestStatistics, Plot, PlantingPlan, Inventory, InventoryRecord, HarvestDeduction, ApiResponse } from '@/types'
import { useIndexedDB } from '@/composables/useIndexedDB'
import type { TxOp } from '@/composables/useIndexedDB'
import { generateId } from '@/utils/generateId'
import { computeHarvest } from '@/services/harvestFlow'
import type { HarvestValidation } from '@/services/harvestFlow'
import {
  getInventoryCache,
  getInventoryRecordCache,
  setInventoryInCache,
  addInventoryRecordToCache,
  removeInventoryRecordFromCache
} from './inventory'
import { getPlanCache, setPlanInCache } from './planting'

const { getAll, add, put, remove, get, checkAndInitialize, bulkAdd, getByIndex, runTransaction } = useIndexedDB()

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

// 确认采收的输入（来自 store/UI，不含 id/派生字段）
interface HarvestBase {
  planId?: string
  crop: string
  plotId: string
  plotName?: string
  yield: number
  unit: string
  quality: QualityLevel
  harvestDate: string
  harvester: string
  remark?: string
  isFinal?: boolean
}

// 回滚一条采收记录对库存/出库记录/计划的联动（幂等）；返回持久化 ops 与内存还原闭包
function rollbackRecordInCache(rec: HarvestRecord): { ops: TxOp[]; restore: () => void } {
  const ops: TxOp[] = []
  const restores: (() => void)[] = []
  const invCache = getInventoryCache()
  const recCache = getInventoryRecordCache()

  for (const d of rec.deductions ?? []) {
    const inv = invCache.find(i => i.id === d.inventoryId)
    if (inv) {
      const prev = { ...inv }
      const updated: Inventory = { ...inv, quantity: round2(inv.quantity + d.qty) }
      setInventoryInCache(updated)
      ops.push({ store: 'inventories', action: 'put', value: updated })
      restores.push(() => setInventoryInCache(prev))
    }
    const existing = recCache.find(r => r.id === d.inventoryRecordId)
    if (existing) {
      const backup = { ...existing }
      removeInventoryRecordFromCache(d.inventoryRecordId)
      ops.push({ store: 'inventory_records', action: 'delete', key: d.inventoryRecordId })
      restores.push(() => addInventoryRecordToCache(backup))
    }
  }

  if (rec.planId) {
    const plan = getPlanCache().find(p => p.id === rec.planId)
    if (plan) {
      const prev: PlantingPlan = { ...plan, materials: plan.materials?.map(m => ({ ...m })) }
      const dedMap = new Map((rec.deductions ?? []).map(d => [d.inventoryId, d.qty]))
      const newMaterials = (plan.materials ?? []).map(m => {
        const qty = dedMap.get(m.inventoryId)
        if (qty && m.category !== 'tool') {
          return { ...m, deductedQty: Math.max(round2((m.deductedQty ?? 0) - qty), 0) }
        }
        return { ...m }
      })
      const updated: PlantingPlan = {
        ...plan,
        materials: newMaterials,
        status: rec.planStatusBefore ?? plan.status,
        materialsSettled: rec.isFinal ? false : plan.materialsSettled
      }
      setPlanInCache(updated)
      ops.push({ store: 'planting_plans', action: 'put', value: updated })
      restores.push(() => setPlanInCache(prev))
    }
  }

  return { ops, restore: () => restores.forEach(r => r()) }
}

// 应用一次采收的扣减：扣库存、写 out 记录、更新计划累计已扣与收尾状态
function applyConfirmInCache(
  base: HarvestBase,
  plan: PlantingPlan | undefined,
  validation: HarvestValidation,
  harvestId: string
): { ops: TxOp[]; restore: () => void; deductions: HarvestDeduction[] } {
  const ops: TxOp[] = []
  const restores: (() => void)[] = []
  const invCache = getInventoryCache()
  const deductions: HarvestDeduction[] = []

  for (const item of validation.items) {
    if (item.thisDeduct <= 0) continue
    const inv = invCache.find(i => i.id === item.inventoryId)
    if (!inv) continue

    const prev = { ...inv }
    const updated: Inventory = { ...inv, quantity: round2(inv.quantity - item.thisDeduct) }
    setInventoryInCache(updated)
    ops.push({ store: 'inventories', action: 'put', value: updated })
    restores.push(() => setInventoryInCache(prev))

    const recId = generateId()
    const invRecord: InventoryRecord = {
      id: recId,
      inventoryId: inv.id,
      inventoryName: inv.name,
      type: 'out',
      quantity: item.thisDeduct,
      operator: base.harvester,
      date: base.harvestDate,
      remark: `采收自动扣减`,
      harvestId,
      source: 'harvest'
    }
    addInventoryRecordToCache(invRecord)
    ops.push({ store: 'inventory_records', action: 'add', value: invRecord })
    restores.push(() => removeInventoryRecordFromCache(recId))

    deductions.push({
      inventoryId: inv.id,
      inventoryName: inv.name,
      category: item.category,
      qty: item.thisDeduct,
      inventoryRecordId: recId
    })
  }

  if (plan) {
    const prev: PlantingPlan = { ...plan, materials: plan.materials?.map(m => ({ ...m })) }
    const dedMap = new Map(deductions.map(d => [d.inventoryId, d.qty]))
    const newMaterials = (plan.materials ?? []).map(m => {
      const qty = dedMap.get(m.inventoryId)
      if (qty && m.category !== 'tool') {
        return { ...m, deductedQty: round2((m.deductedQty ?? 0) + qty) }
      }
      return { ...m }
    })
    const updated: PlantingPlan = {
      ...plan,
      materials: newMaterials,
      status: base.isFinal ? 'harvested' : plan.status,
      materialsSettled: base.isFinal ? true : plan.materialsSettled
    }
    setPlanInCache(updated)
    ops.push({ store: 'planting_plans', action: 'put', value: updated })
    restores.push(() => setPlanInCache(prev))
  }

  return { ops, restore: () => restores.forEach(r => r()), deductions }
}

// 单事务持久化：等待 runTransaction 真正落盘完成后再返回；失败则回滚内存缓存并返回失败响应
async function persistHarvestTx(ops: TxOp[], rollbackCache: () => void, data: any, message: string): Promise<ApiResponse<any>> {
  const stores = Array.from(new Set(ops.map(o => o.store)))
  try {
    await runTransaction(stores, ops)
    return { code: 200, message, data } as ApiResponse<any>
  } catch (err) {
    console.error('采收事务持久化失败，回滚内存缓存:', err)
    rollbackCache()
    return {
      code: 500,
      message: '采收数据落盘失败，操作已回滚，请重试',
      data: { ok: false, failures: [] }
    } as ApiResponse<any>
  }
}

// 采收确认核心：整笔校验 → 通过则同步提交扣减 → 单事务落盘（等待完成）。
// 编辑场景可传入 existingId/preOps/preRestore（先回滚旧联动的 ops 与内存还原闭包）。
async function runConfirm(
  base: HarvestBase,
  existingId: string | undefined,
  existingCreatedAt: string | undefined,
  preOps: TxOp[],
  preRestore: () => void,
  message: string
): Promise<ApiResponse<any>> {
  const plan = base.planId ? getPlanCache().find(p => p.id === base.planId) : undefined
  const materials = plan?.materials ?? []

  const validation = computeHarvest({
    materials,
    inventories: getInventoryCache(),
    thisYield: base.yield,
    expectedYield: plan?.expectedYield ?? 0,
    harvestDate: base.harvestDate,
    isFinal: !!base.isFinal
  })

  // 整笔校验不过：撤销可能已做的回滚（编辑场景），缓存零净改动，直接返回失败
  if (!validation.ok) {
    preRestore()
    return {
      code: 200,
      message: '库存不足或农资已过期，无法确认采收',
      data: { ok: false, failures: validation.failures }
    } as ApiResponse<any>
  }

  const harvestId = existingId ?? generateId()
  const apply = applyConfirmInCache(base, plan, validation, harvestId)

  const plotMap = getPlotNameMap()
  const record: HarvestRecord = {
    planId: base.planId,
    crop: base.crop,
    plotId: base.plotId,
    plotName: base.plotName || plotMap.get(base.plotId),
    yield: base.yield,
    unit: base.unit,
    quality: base.quality,
    harvestDate: base.harvestDate,
    harvester: base.harvester,
    remark: base.remark,
    id: harvestId,
    createdAt: existingCreatedAt ?? new Date().toISOString(),
    isFinal: !!base.isFinal,
    ratio: validation.ratio,
    costOverrun: validation.costOverrun,
    deductions: apply.deductions,
    toolUses: validation.toolUses.map(t => ({ inventoryId: t.inventoryId, uses: t.uses })),
    planStatusBefore: plan?.status
  }

  // 同步提交采收记录到缓存
  const hrIndex = cachedHarvestRecords.findIndex(r => r.id === harvestId)
  const hrPrev = hrIndex !== -1 ? cachedHarvestRecords[hrIndex] : null
  if (hrIndex !== -1) {
    cachedHarvestRecords[hrIndex] = record
  } else {
    cachedHarvestRecords.push(record)
  }

  const ops: TxOp[] = [
    ...preOps,
    ...apply.ops,
    { store: 'harvest_records', action: existingId ? 'put' : 'add', value: record }
  ]

  const rollbackCache = () => {
    apply.restore()
    preRestore()
    if (hrPrev) {
      const i = cachedHarvestRecords.findIndex(r => r.id === harvestId)
      if (i !== -1) cachedHarvestRecords[i] = hrPrev
    } else {
      const i = cachedHarvestRecords.findIndex(r => r.id === harvestId)
      if (i !== -1) cachedHarvestRecords.splice(i, 1)
    }
  }

  return persistHarvestTx(ops, rollbackCache, { ok: true, record }, message)
}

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

  Mock.mock('/api/harvest/confirm', 'post', function(options: any) {
    const base: HarvestBase = JSON.parse(options.body)
    return runConfirm(base, undefined, undefined, [], () => {}, '采收确认成功')
  })

  // 旧的无联动扣减入口 POST /api/harvest 已移除：新增采收统一走 /api/harvest/confirm，
  // 以保证农资按比例自动扣减、库存/过期校验与计划联动不被绕过。
  Mock.mock('/api/harvest', 'post', function() {
    return {
      code: 410,
      message: '该接口已停用，请使用 POST /api/harvest/confirm 确认采收',
      data: null
    } as ApiResponse<null>
  })

  // 编辑：先回滚旧联动 → 用新数据重跑确认（含整笔校验）→ 单事务提交
  Mock.mock(RegExp('/api/harvest/[^/]+$'), 'put', function(options: any) {
    const id = options.url.split('/').pop()
    const body: Partial<HarvestRecord> & { isFinal?: boolean } = JSON.parse(options.body)

    const existing = cachedHarvestRecords.find(r => r.id === id)
    if (!existing) {
      return { code: 404, message: '采收记录不存在', data: null } as ApiResponse<null>
    }

    const { ops: preOps, restore: preRestore } = rollbackRecordInCache(existing)

    const base: HarvestBase = {
      planId: body.planId ?? existing.planId,
      crop: body.crop ?? existing.crop,
      plotId: body.plotId ?? existing.plotId,
      plotName: body.plotName ?? existing.plotName,
      yield: body.yield ?? existing.yield,
      unit: body.unit ?? existing.unit,
      quality: body.quality ?? existing.quality,
      harvestDate: body.harvestDate ?? existing.harvestDate,
      harvester: body.harvester ?? existing.harvester,
      remark: body.remark ?? existing.remark,
      isFinal: body.isFinal ?? existing.isFinal
    }

    return runConfirm(base, id, existing.createdAt, preOps, preRestore, '更新成功')
  })

  // 删除：先回滚该记录造成的库存/出库/计划联动，再连同采收记录一起单事务落盘
  Mock.mock(RegExp('/api/harvest/[^/]+$'), 'delete', function(options: any) {
    const id = options.url.split('/').pop()

    const index = cachedHarvestRecords.findIndex(r => r.id === id)
    if (index === -1) {
      return { code: 404, message: '采收记录不存在', data: null } as ApiResponse<null>
    }

    const existing = cachedHarvestRecords[index]
    const { ops: preOps, restore: preRestore } = rollbackRecordInCache(existing)

    cachedHarvestRecords.splice(index, 1)

    const ops: TxOp[] = [...preOps, { store: 'harvest_records', action: 'delete', key: id }]
    const rollbackCache = () => {
      preRestore()
      cachedHarvestRecords.splice(index, 0, existing)
    }

    return persistHarvestTx(ops, rollbackCache, null, '删除成功')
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
