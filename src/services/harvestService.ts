import type {
  PlantingPlan,
  PlanMaterial,
  HarvestRecord,
  HarvestDeduction,
  ToolUsage,
  ValidationError,
  CostReportItem
} from '@/types'
import type { Inventory, InventoryRecord } from '@/types'
import { isConsumableCategory, isToolCategory, isExpired } from '@/types/inventory'
import { generateId } from '@/utils/generateId'

function roundTo(num: number, decimals: number = 2): number {
  const factor = Math.pow(10, decimals)
  return Math.round(num * factor) / factor
}

export function calculateHarvestRatio(
  harvestYield: number,
  expectedYield: number,
  existingHarvestYield: number,
  isLastHarvest: boolean
): number {
  if (expectedYield <= 0) return 0

  const totalAfterThis = existingHarvestYield + harvestYield

  if (isLastHarvest) {
    const remainingExpected = Math.max(0, expectedYield - existingHarvestYield)
    if (remainingExpected <= 0) return roundTo(harvestYield / expectedYield, 4)
    const extraYield = Math.max(0, harvestYield - remainingExpected)
    return roundTo(remainingExpected / expectedYield + extraYield / expectedYield, 4)
  }

  const thisRatio = harvestYield / expectedYield
  const totalRatioBefore = existingHarvestYield / expectedYield

  if (totalRatioBefore + thisRatio > 1 && !isLastHarvest) {
    return roundTo(1 - totalRatioBefore, 4)
  }

  return roundTo(thisRatio, 4)
}

export function calculateDeductions(
  plan: PlantingPlan,
  harvestYield: number,
  existingTotalYield: number,
  isLastHarvest: boolean,
  inventories: Inventory[]
): { deductions: HarvestDeduction[]; validationErrors: ValidationError[]; effectiveIsLastHarvest: boolean } {
  const deductions: HarvestDeduction[] = []
  const validationErrors: ValidationError[] = []

  const totalAfterThis = existingTotalYield + harvestYield
  const effectiveIsLastHarvest = isLastHarvest || totalAfterThis >= plan.expectedYield

  const consumableMaterials = plan.materials.filter(m => isConsumableCategory(m.category as any))

  for (const material of consumableMaterials) {
    const inventory = inventories.find(inv => inv.id === material.inventoryId)

    if (!inventory) {
      validationErrors.push({
        type: 'insufficient_stock',
        inventoryId: material.inventoryId,
        inventoryName: material.inventoryName,
        message: `农资「${material.inventoryName}」不存在`
      })
      continue
    }

    const alreadyDeducted = material.actualUsedQuantity
    const remainingBudget = Math.max(0, material.expectedQuantity - alreadyDeducted)
    let deductQuantity: number

    if (effectiveIsLastHarvest) {
      deductQuantity = remainingBudget
      const overYield = totalAfterThis - plan.expectedYield
      if (overYield > 0) {
        deductQuantity = roundTo(remainingBudget + material.expectedQuantity * (overYield / plan.expectedYield))
      }
    } else {
      const thisRatio = harvestYield / plan.expectedYield
      deductQuantity = roundTo(material.expectedQuantity * thisRatio)
    }

    deductQuantity = Math.max(0, deductQuantity)

    if (isExpired(inventory.expiryDate)) {
      validationErrors.push({
        type: 'expired',
        inventoryId: inventory.id,
        inventoryName: inventory.name,
        message: `农资「${inventory.name}」已过期（有效期至 ${inventory.expiryDate}），不能使用`
      })
    }

    if (inventory.quantity < deductQuantity) {
      validationErrors.push({
        type: 'insufficient_stock',
        inventoryId: inventory.id,
        inventoryName: inventory.name,
        message: `农资「${inventory.name}」库存不足：需要 ${deductQuantity} ${inventory.unit}，当前库存 ${inventory.quantity} ${inventory.unit}`
      })
    }

    deductions.push({
      inventoryId: inventory.id,
      inventoryName: inventory.name,
      category: material.category as 'seed' | 'fertilizer' | 'pesticide',
      deductedQuantity: deductQuantity,
      unit: inventory.unit,
      ratio: material.expectedQuantity > 0 ? roundTo(deductQuantity / material.expectedQuantity, 4) : 0
    })
  }

  return { deductions, validationErrors, effectiveIsLastHarvest }
}

export function validateHarvest(
  plan: PlantingPlan | undefined,
  harvestYield: number,
  isLastHarvest: boolean,
  inventories: Inventory[],
  existingTotalYield: number,
  harvestDate: string
): ValidationError[] {
  const errors: ValidationError[] = []

  if (!plan) {
    errors.push({ type: 'no_plan', message: '请选择关联的种植计划' })
    return errors
  }

  if (plan.isFullyHarvested && !isLastHarvest === false) {
    errors.push({
      type: 'already_completed',
      message: `该种植计划（${plan.crop}-${plan.variety}）已全部采收完成`
    })
    return errors
  }

  const { validationErrors } = calculateDeductions(plan, harvestYield, existingTotalYield, isLastHarvest, inventories)
  errors.push(...validationErrors)

  return errors
}

export function createHarvestRecord(
  plan: PlantingPlan,
  data: {
    yield: number
    unit: string
    qualityGrade: HarvestRecord['qualityGrade']
    unitPrice: number
    harvestDate: string
    isLastHarvest: boolean
    toolUsages: ToolUsage[]
    remark?: string
  },
  inventories: Inventory[],
  existingRecords: HarvestRecord[]
): {
  record: HarvestRecord
  inventoryUpdates: { id: string; quantity: number }[]
  inventoryRecords: Omit<InventoryRecord, 'id'>[]
  updatedPlan: PlantingPlan
} {
  const existingTotalYield = existingRecords.reduce((sum, r) => sum + r.yield, 0)
  const { deductions, effectiveIsLastHarvest } = calculateDeductions(plan, data.yield, existingTotalYield, data.isLastHarvest, inventories)

  const totalYieldAfter = existingTotalYield + data.yield
  const isOverProducing = totalYieldAfter > plan.expectedYield
  const ratio = plan.expectedYield > 0 ? roundTo(data.yield / plan.expectedYield, 4) : 0

  const inventoryUpdates: { id: string; quantity: number }[] = []
  const inventoryRecords: Omit<InventoryRecord, 'id'>[] = []

  for (const deduction of deductions) {
    const inventory = inventories.find(inv => inv.id === deduction.inventoryId)
    if (inventory) {
      const newQuantity = Math.max(0, roundTo(inventory.quantity - deduction.deductedQuantity))
      inventoryUpdates.push({ id: inventory.id, quantity: newQuantity })
      inventoryRecords.push({
        inventoryId: inventory.id,
        inventoryName: inventory.name,
        type: 'out',
        quantity: deduction.deductedQuantity,
        operator: 'system',
        date: data.harvestDate,
        source: 'harvest_deduction',
        planId: plan.id,
        remark: `采收扣减（${plan.crop}）- 比例 ${(ratio * 100).toFixed(1)}%`
      })
    }
  }

  const updatedMaterials = plan.materials.map(m => {
    const deduction = deductions.find(d => d.inventoryId === m.inventoryId)
    if (deduction) {
      return { ...m, actualUsedQuantity: roundTo(m.actualUsedQuantity + deduction.deductedQuantity) }
    }
    if (m.category === 'tool') {
      const toolUsage = data.toolUsages.find(t => t.inventoryId === m.inventoryId)
      if (toolUsage) {
        return { ...m, actualUsedQuantity: m.actualUsedQuantity + toolUsage.usageCount }
      }
    }
    return m
  })

  const isFullyHarvested = effectiveIsLastHarvest

  const updatedPlan: PlantingPlan = {
    ...plan,
    actualYield: roundTo(totalYieldAfter),
    harvestCount: plan.harvestCount + 1,
    isFullyHarvested,
    isOverProducing,
    materials: updatedMaterials,
    status: isFullyHarvested ? 'harvested' : 'harvesting'
  }

  const record: HarvestRecord = {
    id: generateId(),
    planId: plan.id,
    crop: plan.crop,
    variety: plan.variety,
    plotId: plan.plotId,
    plotName: plan.plotName,
    yield: data.yield,
    unit: data.unit,
    qualityGrade: data.qualityGrade,
    unitPrice: data.unitPrice,
    harvestDate: data.harvestDate,
    deductions,
    toolUsages: data.toolUsages,
    ratio,
    isLastHarvest: effectiveIsLastHarvest,
    isOverProducing,
    remark: data.remark,
    createdAt: new Date().toISOString()
  }

  return { record, inventoryUpdates, inventoryRecords, updatedPlan }
}

export function rollbackHarvest(
  deletedRecord: HarvestRecord,
  plan: PlantingPlan,
  inventories: Inventory[],
  remainingRecords: HarvestRecord[]
): {
  inventoryUpdates: { id: string; quantity: number }[]
  inventoryRecordIdsToRemove: string[]
  updatedPlan: PlantingPlan
} {
  const inventoryUpdates: { id: string; quantity: number }[] = []
  const inventoryRecordIdsToRemove: string[] = []

  for (const deduction of deletedRecord.deductions) {
    const inventory = inventories.find(inv => inv.id === deduction.inventoryId)
    if (inventory) {
      const newQuantity = roundTo(inventory.quantity + deduction.deductedQuantity)
      inventoryUpdates.push({ id: inventory.id, quantity: newQuantity })
    }
  }

  const totalRemainingYield = remainingRecords.reduce((sum, r) => sum + r.yield, 0)
  const remainingDeductions = remainingRecords.flatMap(r => r.deductions)
  const remainingToolUsages = remainingRecords.flatMap(r => r.toolUsages)
  const isOverProducing = totalRemainingYield > plan.expectedYield

  const materialDeductionMap = new Map<string, number>()
  for (const rd of remainingDeductions) {
    materialDeductionMap.set(
      rd.inventoryId,
      (materialDeductionMap.get(rd.inventoryId) || 0) + rd.deductedQuantity
    )
  }

  const toolUsageMap = new Map<string, number>()
  for (const tu of remainingToolUsages) {
    toolUsageMap.set(
      tu.inventoryId,
      (toolUsageMap.get(tu.inventoryId) || 0) + tu.usageCount
    )
  }

  const updatedMaterials = plan.materials.map(m => {
    if (isToolCategory(m.category as any)) {
      return { ...m, actualUsedQuantity: toolUsageMap.get(m.inventoryId) || 0 }
    }
    return { ...m, actualUsedQuantity: roundTo(materialDeductionMap.get(m.inventoryId) || 0) }
  })

  const isFullyHarvested = remainingRecords.length > 0 && totalRemainingYield >= plan.expectedYield

  const updatedPlan: PlantingPlan = {
    ...plan,
    actualYield: roundTo(totalRemainingYield),
    harvestCount: remainingRecords.length,
    isFullyHarvested,
    isOverProducing,
    materials: updatedMaterials,
    status: remainingRecords.length === 0
      ? (plan.status === 'harvested' ? 'growing' : plan.status)
      : (isFullyHarvested ? 'harvested' : 'harvesting')
  }

  return { inventoryUpdates, inventoryRecordIdsToRemove, updatedPlan }
}

export function recalculateHarvest(
  editedRecord: HarvestRecord,
  plan: PlantingPlan,
  allRecords: HarvestRecord[],
  inventories: Inventory[]
): {
  record: HarvestRecord
  inventoryUpdates: { id: string; quantity: number }[]
  inventoryRecords: Omit<InventoryRecord, 'id'>[]
  updatedPlan: PlantingPlan
} {
  const otherRecords = allRecords.filter(r => r.id !== editedRecord.id)
  const { inventoryUpdates: rollbackUpdates, updatedPlan: planAfterRollback } =
    rollbackHarvest(editedRecord, plan, inventories, otherRecords)

  const updatedInventories = inventories.map(inv => {
    const update = rollbackUpdates.find(u => u.id === inv.id)
    return update ? { ...inv, quantity: update.quantity } : inv
  })

  const totalOtherYield = otherRecords.reduce((sum, r) => sum + r.yield, 0)

  const newData = {
    yield: editedRecord.yield,
    unit: editedRecord.unit,
    qualityGrade: editedRecord.qualityGrade,
    unitPrice: editedRecord.unitPrice,
    harvestDate: editedRecord.harvestDate,
    isLastHarvest: editedRecord.isLastHarvest,
    toolUsages: editedRecord.toolUsages,
    remark: editedRecord.remark
  }

  const result = createHarvestRecord(planAfterRollback, newData, updatedInventories, otherRecords)

  return {
    record: result.record,
    inventoryUpdates: result.inventoryUpdates,
    inventoryRecords: result.inventoryRecords,
    updatedPlan: result.updatedPlan
  }
}

export function generateCostReport(
  plans: PlantingPlan[],
  harvestRecords: HarvestRecord[]
): CostReportItem[] {
  return plans
    .filter(plan => plan.harvestCount > 0 || plan.actualYield > 0)
    .map(plan => {
      const planRecords = harvestRecords.filter(r => r.planId === plan.id)
      const yieldRatio = plan.expectedYield > 0 ? roundTo(plan.actualYield / plan.expectedYield, 4) : 0
      const totalRevenue = roundTo(planRecords.reduce((sum, r) => sum + r.yield * r.unitPrice, 0))

      const totalToolUsageMap = new Map<string, number>()
      for (const r of planRecords) {
        for (const tu of r.toolUsages) {
          totalToolUsageMap.set(tu.inventoryId, (totalToolUsageMap.get(tu.inventoryId) || 0) + tu.usageCount)
        }
      }

      return {
        planId: plan.id,
        crop: plan.crop,
        variety: plan.variety,
        plotName: plan.plotName || '',
        expectedYield: plan.expectedYield,
        actualYield: plan.actualYield,
        yieldRatio,
        harvestCount: plan.harvestCount,
        totalRevenue,
        materials: plan.materials
          .filter(m => isConsumableCategory(m.category as any))
          .map(m => ({
            inventoryId: m.inventoryId,
            inventoryName: m.inventoryName,
            category: m.category,
            expectedQuantity: m.expectedQuantity,
            actualUsedQuantity: m.actualUsedQuantity,
            unit: m.unit,
            overUsed: m.actualUsedQuantity > m.expectedQuantity
          })),
        tools: plan.materials
          .filter(m => isToolCategory(m.category as any))
          .map(m => ({
            inventoryId: m.inventoryId,
            inventoryName: m.inventoryName,
            expectedUsage: m.expectedQuantity,
            actualUsage: totalToolUsageMap.get(m.inventoryId) || 0
          })),
        isFullyHarvested: plan.isFullyHarvested,
        isOverProducing: plan.isOverProducing
      }
    })
}

export function getPlanHarvestProgress(plan: PlantingPlan): {
  harvestedYield: number
  remainingYield: number
  progressPercent: number
  harvestCount: number
} {
  const harvestedYield = plan.actualYield
  const remainingYield = Math.max(0, plan.expectedYield - harvestedYield)
  const progressPercent = plan.expectedYield > 0
    ? Math.min(100, roundTo((harvestedYield / plan.expectedYield) * 100))
    : 0

  return { harvestedYield, remainingYield, progressPercent, harvestCount: plan.harvestCount }
}

export function previewEditDeductions(
  oldRecord: HarvestRecord,
  plan: PlantingPlan,
  newHarvestYield: number,
  newIsLastHarvest: boolean,
  inventories: Inventory[],
  allRecords: HarvestRecord[]
): { deductions: HarvestDeduction[]; validationErrors: ValidationError[]; effectiveIsLastHarvest: boolean } {
  const otherRecords = allRecords.filter(r => r.id !== oldRecord.id)

  const rolledBackMaterials = plan.materials.map(m => {
    if (isConsumableCategory(m.category as any)) {
      const oldDeduction = oldRecord.deductions.find(d => d.inventoryId === m.inventoryId)
      return {
        ...m,
        actualUsedQuantity: roundTo(Math.max(0, m.actualUsedQuantity - (oldDeduction?.deductedQuantity || 0)))
      }
    }
    if (isToolCategory(m.category as any)) {
      const oldToolUsage = oldRecord.toolUsages.find(t => t.inventoryId === m.inventoryId)
      return {
        ...m,
        actualUsedQuantity: Math.max(0, m.actualUsedQuantity - (oldToolUsage?.usageCount || 0))
      }
    }
    return m
  })

  const rolledBackInventories = inventories.map(inv => {
    const oldDeduction = oldRecord.deductions.find(d => d.inventoryId === inv.id)
    if (oldDeduction) {
      return { ...inv, quantity: roundTo(inv.quantity + oldDeduction.deductedQuantity) }
    }
    return inv
  })

  const rolledBackPlan: PlantingPlan = {
    ...plan,
    materials: rolledBackMaterials
  }

  const existingTotalYield = otherRecords.reduce((sum, r) => sum + r.yield, 0)

  return calculateDeductions(rolledBackPlan, newHarvestYield, existingTotalYield, newIsLastHarvest, rolledBackInventories)
}
