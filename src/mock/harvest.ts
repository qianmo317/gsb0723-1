import Mock from 'mockjs'
import type {
  HarvestRecord,
  HarvestStatistics,
  Plot,
  PlantingPlan,
  ApiResponse,
  ValidationError,
  CostReportItem,
  ToolUsage
} from '@/types'
import type { Inventory, InventoryRecord } from '@/types'
import { useIndexedDB } from '@/composables/useIndexedDB'
import { generateId } from '@/utils/generateId'
import {
  validateHarvest,
  createHarvestRecord,
  rollbackHarvest,
  recalculateHarvest,
  generateCostReport,
  previewEditDeductions
} from '@/services/harvestService'

const { getAll, add, put, remove, bulkAdd } = useIndexedDB()

let cachedHarvestRecords: HarvestRecord[] = []
let cachedPlots: Plot[] = []
let cachedPlans: PlantingPlan[] = []
let cachedInventories: Inventory[] = []
let cachedInventoryRecords: InventoryRecord[] = []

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

async function refreshCaches() {
  const [records, plans, invs, invRecs] = await Promise.all([
    getAll<HarvestRecord>('harvest_records'),
    getAll<PlantingPlan>('planting_plans'),
    getAll<Inventory>('inventories'),
    getAll<InventoryRecord>('inventory_records')
  ])
  cachedHarvestRecords = records
  cachedPlans = plans
  cachedInventories = invs
  cachedInventoryRecords = invRecs
}

function addPlotNameToRecord(record: HarvestRecord): HarvestRecord {
  const plotMap = new Map(cachedPlots.map(p => [p.id, p.name]))
  return { ...record, plotName: record.plotName || plotMap.get(record.plotId) }
}

function sortRecordsByDate(records: HarvestRecord[]): HarvestRecord[] {
  return [...records].sort((a, b) => new Date(b.harvestDate).getTime() - new Date(a.harvestDate).getTime())
}

async function initializeMockData() {
  cachedPlans = await getAll<PlantingPlan>('planting_plans')
  cachedInventories = await getAll<Inventory>('inventories')
  cachedPlots = await getAll<Plot>('plots')
  const records = await getAll<HarvestRecord>('harvest_records')

  if (records.length === 0 && cachedPlans.length > 0) {
    const plansWithStatus = cachedPlans.filter(p => p.status === 'growing' || p.status === 'planting')
    const mockRecords: HarvestRecord[] = []

    for (const plan of plansWithStatus.slice(0, 3)) {
      const harvestYield = Mock.Random.float(plan.expectedYield * 0.2, plan.expectedYield * 0.6, 1, 2)
      const isLast = Mock.Random.boolean()
      const existingRecords = mockRecords.filter(r => r.planId === plan.id)

      const grades: ('A' | 'B' | 'C')[] = ['A', 'B', 'C']
      const prices = [3.5, 2.8, 2.0]
      const gradeIdx = Mock.Random.integer(0, 2)

      const toolUsages: ToolUsage[] = plan.materials
        .filter(m => m.category === 'tool')
        .map(m => ({
          inventoryId: m.inventoryId,
          inventoryName: m.inventoryName,
          usageCount: Mock.Random.integer(1, 5)
        }))

      const { record } = createHarvestRecord(plan, {
        yield: harvestYield,
        unit: '公斤',
        qualityGrade: grades[gradeIdx],
        unitPrice: prices[gradeIdx],
        harvestDate: new Date().toISOString().split('T')[0],
        isLastHarvest: isLast,
        toolUsages,
        remark: '模拟采收数据'
      }, cachedInventories, existingRecords)

      mockRecords.push(record)
    }

    await bulkAdd<HarvestRecord>('harvest_records', mockRecords)
    cachedHarvestRecords = mockRecords

    for (const plan of plansWithStatus.slice(0, 3)) {
      const updatedPlan = cachedPlans.find(p => p.id === plan.id)
      if (updatedPlan && updatedPlan.harvestCount > 0) {
        put<PlantingPlan>('planting_plans', updatedPlan).catch(console.error)
      }
    }
  } else {
    cachedHarvestRecords = records
  }
}

function calculateStatistics(records: HarvestRecord[]): HarvestStatistics {
  const totalYield = records.reduce((sum, r) => sum + r.yield, 0)
  const totalRecords = records.length
  const monthlyData: { month: string; yield: number }[] = []
  const cropDistribution: { crop: string; yield: number }[] = []
  const qualityDistribution: { quality: string; count: number }[] = []

  const monthYieldMap = new Map<string, number>()
  const cropYieldMap = new Map<string, number>()
  const qualityCountMap = new Map<string, number>()

  records.forEach((record) => {
    const month = record.harvestDate.substring(0, 7)
    monthYieldMap.set(month, (monthYieldMap.get(month) || 0) + record.yield)
    cropYieldMap.set(record.crop, (cropYieldMap.get(record.crop) || 0) + record.yield)
    qualityCountMap.set(record.qualityGrade, (qualityCountMap.get(record.qualityGrade) || 0) + 1)
  })

  monthYieldMap.forEach((value, key) => monthlyData.push({ month: key, yield: value }))
  monthlyData.sort((a, b) => a.month.localeCompare(b.month))
  cropYieldMap.forEach((value, key) => cropDistribution.push({ crop: key, yield: value }))
  cropDistribution.sort((a, b) => b.yield - a.yield)
  qualityCountMap.forEach((value, key) => qualityDistribution.push({ quality: key, count: value }))

  return { totalYield, totalRecords, monthlyData, cropDistribution, qualityDistribution }
}

export function setupHarvestMock() {
  const { checkAndInitialize } = useIndexedDB()
  checkAndInitialize(initializeMockData)
  preloadData()

  Mock.mock(RegExp('/api/harvest\\?.*'), 'get', function() {
    return {
      code: 200, message: '获取成功',
      data: sortRecordsByDate(cachedHarvestRecords.map(addPlotNameToRecord))
    } as ApiResponse<HarvestRecord[]>
  })

  Mock.mock('/api/harvest', 'get', function() {
    return {
      code: 200, message: '获取成功',
      data: sortRecordsByDate(cachedHarvestRecords.map(addPlotNameToRecord))
    } as ApiResponse<HarvestRecord[]>
  })

  Mock.mock('/api/harvest/statistics', 'get', function() {
    return {
      code: 200, message: '获取成功',
      data: calculateStatistics(cachedHarvestRecords)
    } as ApiResponse<HarvestStatistics>
  })

  Mock.mock('/api/harvest/cost-report', 'get', function() {
    const report = generateCostReport(cachedPlans, cachedHarvestRecords)
    return { code: 200, message: '获取成功', data: report } as ApiResponse<CostReportItem[]>
  })

  Mock.mock(RegExp('/api/harvest/[^/]+$'), 'get', function(options: any) {
    const id = options.url.split('/').pop()
    const record = cachedHarvestRecords.find(r => r.id === id)
    if (!record) {
      return { code: 404, message: '采收记录不存在', data: null } as ApiResponse<null>
    }
    return { code: 200, message: '获取成功', data: addPlotNameToRecord(record) } as ApiResponse<HarvestRecord>
  })

  Mock.mock('/api/harvest/validate', 'post', function(options: any) {
    const body = JSON.parse(options.body)
    const plan = cachedPlans.find(p => p.id === body.planId)
    if (!plan) {
      return { code: 400, message: '种植计划不存在', data: [] } as ApiResponse<ValidationError[]>
    }

    if (body.editRecordId) {
      const oldRecord = cachedHarvestRecords.find(r => r.id === body.editRecordId)
      if (oldRecord) {
        const { validationErrors } = previewEditDeductions(
          oldRecord, plan, body.yield, body.isLastHarvest || false, cachedInventories, cachedHarvestRecords
        )
        return { code: 200, message: '校验完成', data: validationErrors } as ApiResponse<ValidationError[]>
      }
    }

    const existingRecords = cachedHarvestRecords.filter(r => r.planId === body.planId)
    const existingYield = existingRecords.reduce((s, r) => s + r.yield, 0)
    const errors = validateHarvest(plan, body.yield, body.isLastHarvest || false, cachedInventories, existingYield, body.harvestDate)
    return { code: 200, message: '校验完成', data: errors } as ApiResponse<ValidationError[]>
  })

  Mock.mock('/api/harvest', 'post', async function(options: any) {
    const body = JSON.parse(options.body)
    await refreshCaches()

    const plan = cachedPlans.find(p => p.id === body.planId)
    if (!plan) {
      return { code: 400, message: '种植计划不存在', data: null } as ApiResponse<null>
    }

    const existingRecords = cachedHarvestRecords.filter(r => r.planId === body.planId)
    const existingYield = existingRecords.reduce((s, r) => s + r.yield, 0)

    const errors = validateHarvest(plan, body.yield, body.isLastHarvest || false, cachedInventories, existingYield, body.harvestDate)
    if (errors.length > 0) {
      return {
        code: 400,
        message: errors.map(e => e.message).join('；'),
        data: errors
      } as ApiResponse<ValidationError[]>
    }

    const { record, inventoryUpdates, inventoryRecords, updatedPlan } = createHarvestRecord(
      plan,
      {
        yield: body.yield,
        unit: body.unit || '公斤',
        qualityGrade: body.qualityGrade,
        unitPrice: body.unitPrice || 0,
        harvestDate: body.harvestDate,
        isLastHarvest: body.isLastHarvest || false,
        toolUsages: body.toolUsages || [],
        remark: body.remark
      },
      cachedInventories,
      existingRecords
    )

    cachedHarvestRecords.push(record)
    add<HarvestRecord>('harvest_records', record).catch(console.error)

    for (const update of inventoryUpdates) {
      const idx = cachedInventories.findIndex(i => i.id === update.id)
      if (idx !== -1) {
        const updated = { ...cachedInventories[idx], quantity: update.quantity }
        cachedInventories[idx] = updated
        put<Inventory>('inventories', updated).catch(console.error)
      }
    }

    for (const rec of inventoryRecords) {
      const newRec: InventoryRecord = { ...rec, id: generateId(), harvestRecordId: record.id }
      cachedInventoryRecords.push(newRec)
      add<InventoryRecord>('inventory_records', newRec).catch(console.error)
    }

    const planIdx = cachedPlans.findIndex(p => p.id === plan.id)
    if (planIdx !== -1) {
      cachedPlans[planIdx] = updatedPlan
      put<PlantingPlan>('planting_plans', updatedPlan).catch(console.error)
    }

    return { code: 200, message: '创建成功', data: addPlotNameToRecord(record) } as ApiResponse<HarvestRecord>
  })

  Mock.mock(RegExp('/api/harvest/[^/]+$'), 'put', async function(options: any) {
    const id = options.url.split('/').pop()
    const body = JSON.parse(options.body)
    await refreshCaches()

    const recordIndex = cachedHarvestRecords.findIndex(r => r.id === id)
    if (recordIndex === -1) {
      return { code: 404, message: '采收记录不存在', data: null } as ApiResponse<null>
    }

    const existingRecord = cachedHarvestRecords[recordIndex]
    const plan = cachedPlans.find(p => p.id === existingRecord.planId)
    if (!plan) {
      return { code: 400, message: '种植计划不存在', data: null } as ApiResponse<null>
    }

    const editedRecord: HarvestRecord = {
      ...existingRecord,
      yield: body.yield ?? existingRecord.yield,
      unit: body.unit ?? existingRecord.unit,
      qualityGrade: body.qualityGrade ?? existingRecord.qualityGrade,
      unitPrice: body.unitPrice ?? existingRecord.unitPrice,
      harvestDate: body.harvestDate ?? existingRecord.harvestDate,
      isLastHarvest: body.isLastHarvest ?? existingRecord.isLastHarvest,
      toolUsages: body.toolUsages ?? existingRecord.toolUsages,
      remark: body.remark ?? existingRecord.remark
    }

    const allRecords = cachedHarvestRecords
    const {
      record: recalculatedRecord,
      inventoryUpdates,
      inventoryRecords,
      updatedPlan
    } = recalculateHarvest(editedRecord, plan, allRecords, cachedInventories)

    cachedHarvestRecords[recordIndex] = recalculatedRecord
    put<HarvestRecord>('harvest_records', recalculatedRecord).catch(console.error)

    for (const update of inventoryUpdates) {
      const idx = cachedInventories.findIndex(i => i.id === update.id)
      if (idx !== -1) {
        const updated = { ...cachedInventories[idx], quantity: update.quantity }
        cachedInventories[idx] = updated
        put<Inventory>('inventories', updated).catch(console.error)
      }
    }

    const oldInvRecords = cachedInventoryRecords.filter(
      r => r.harvestRecordId === id && r.source === 'harvest_deduction'
    )
    for (const oldRec of oldInvRecords) {
      cachedInventoryRecords = cachedInventoryRecords.filter(r => r.id !== oldRec.id)
      remove('inventory_records', oldRec.id).catch(console.error)
    }

    for (const rec of inventoryRecords) {
      const newRec: InventoryRecord = { ...rec, id: generateId(), harvestRecordId: recalculatedRecord.id }
      cachedInventoryRecords.push(newRec)
      add<InventoryRecord>('inventory_records', newRec).catch(console.error)
    }

    const planIdx = cachedPlans.findIndex(p => p.id === plan.id)
    if (planIdx !== -1) {
      cachedPlans[planIdx] = updatedPlan
      put<PlantingPlan>('planting_plans', updatedPlan).catch(console.error)
    }

    return { code: 200, message: '更新成功', data: addPlotNameToRecord(recalculatedRecord) } as ApiResponse<HarvestRecord>
  })

  Mock.mock(RegExp('/api/harvest/[^/]+$'), 'delete', async function(options: any) {
    const id = options.url.split('/').pop()
    await refreshCaches()

    const recordIndex = cachedHarvestRecords.findIndex(r => r.id === id)
    if (recordIndex === -1) {
      return { code: 404, message: '采收记录不存在', data: null } as ApiResponse<null>
    }

    const recordToDelete = cachedHarvestRecords[recordIndex]
    const plan = cachedPlans.find(p => p.id === recordToDelete.planId)

    if (plan) {
      const remainingRecords = cachedHarvestRecords.filter(r => r.id !== id)
      const { inventoryUpdates, updatedPlan } = rollbackHarvest(
        recordToDelete, plan, cachedInventories, remainingRecords
      )

      for (const update of inventoryUpdates) {
        const idx = cachedInventories.findIndex(i => i.id === update.id)
        if (idx !== -1) {
          const updated = { ...cachedInventories[idx], quantity: update.quantity }
          cachedInventories[idx] = updated
          put<Inventory>('inventories', updated).catch(console.error)
        }
      }

      const planIdx = cachedPlans.findIndex(p => p.id === plan.id)
      if (planIdx !== -1) {
        cachedPlans[planIdx] = updatedPlan
        put<PlantingPlan>('planting_plans', updatedPlan).catch(console.error)
      }
    }

    const relatedInvRecords = cachedInventoryRecords.filter(
      r => r.harvestRecordId === id && r.source === 'harvest_deduction'
    )
    for (const invRec of relatedInvRecords) {
      cachedInventoryRecords = cachedInventoryRecords.filter(r => r.id !== invRec.id)
      remove('inventory_records', invRec.id).catch(console.error)
    }

    cachedHarvestRecords.splice(recordIndex, 1)
    remove('harvest_records', id).catch(console.error)

    return { code: 200, message: '删除成功', data: null } as ApiResponse<null>
  })

  Mock.mock(RegExp('/api/harvest/plot/[^/]+$'), 'get', function(options: any) {
    const plotId = options.url.split('/').pop()
    const records = cachedHarvestRecords.filter(r => r.plotId === plotId)
    return {
      code: 200, message: '获取成功',
      data: sortRecordsByDate(records.map(addPlotNameToRecord))
    } as ApiResponse<HarvestRecord[]>
  })

  Mock.mock(RegExp('/api/harvest/plan/[^/]+$'), 'get', function(options: any) {
    const planId = options.url.split('/').pop()
    const records = cachedHarvestRecords.filter(r => r.planId === planId)
    return {
      code: 200, message: '获取成功',
      data: sortRecordsByDate(records.map(addPlotNameToRecord))
    } as ApiResponse<HarvestRecord[]>
  })
}
