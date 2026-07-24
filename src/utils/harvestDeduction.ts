import type { PlantingPlan, PlannedInput } from '@/types/planting'
import type { HarvestRecord, InventoryDeduction, EquipmentUsage } from '@/types/harvest'
import type { Inventory } from '@/types/inventory'
import { isConsumable } from '@/types/inventory'

export interface ValidationError {
  code: 'INSUFFICIENT_STOCK' | 'EXPIRED' | 'NO_PLAN' | 'INVALID_YIELD'
  message: string
  inventoryId?: string
  inventoryName?: string
}

export interface ComputedHarvestDeductions {
  record: HarvestRecord
  deductions: InventoryDeduction[]
  equipmentUsage: EquipmentUsage[]
  costOverrun: boolean
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function sortHarvestsByDate(harvests: HarvestRecord[]): HarvestRecord[] {
  return [...harvests].sort((a, b) => {
    const da = new Date(a.harvestDate).getTime()
    const db = new Date(b.harvestDate).getTime()
    if (da !== db) return da - db
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  })
}

export function computeDeductionsForPlan(
  plan: PlantingPlan,
  harvests: HarvestRecord[]
): Map<string, InventoryDeduction[]> {
  const result = new Map<string, InventoryDeduction[]>()
  if (!plan.plannedInputs || plan.plannedInputs.length === 0 || plan.expectedYield <= 0) {
    harvests.forEach(h => result.set(h.id, []))
    return result
  }

  const sorted = sortHarvestsByDate(harvests)
  const totalActualYield = sorted.reduce((s, h) => s + h.yield, 0)
  const isOverHarvest = totalActualYield > plan.expectedYield
  const deductedSoFar = new Map<string, number>()

  plan.plannedInputs.forEach(input => {
    deductedSoFar.set(input.inventoryId, 0)
  })

  sorted.forEach(harvest => {
    const deductions: InventoryDeduction[] = []

    plan.plannedInputs.forEach(input => {
      if (!isConsumable(input.category)) return

      const alreadyDeducted = deductedSoFar.get(input.inventoryId) || 0
      const proportionalQty = input.plannedQuantity * (harvest.yield / plan.expectedYield)

      let deductQty: number
      if (harvest.isFinal) {
        const remaining = input.plannedQuantity - alreadyDeducted
        deductQty = Math.max(remaining, proportionalQty)
      } else {
        deductQty = proportionalQty
      }

      deductQty = round2(Math.max(0, deductQty))

      if (deductQty > 0) {
        deductions.push({
          inventoryId: input.inventoryId,
          inventoryName: input.inventoryName,
          category: input.category,
          quantity: deductQty,
          unit: input.unit
        })
        deductedSoFar.set(input.inventoryId, round2(alreadyDeducted + deductQty))
      }
    })

    result.set(harvest.id, deductions)
  })

  return result
}

export function validateHarvestDeductions(
  plan: PlantingPlan,
  harvests: HarvestRecord[],
  inventories: Inventory[],
  deductionMap: Map<string, InventoryDeduction[]>
): ValidationError[] {
  const errors: ValidationError[] = []
  const inventoryMap = new Map(inventories.map(i => [i.id, i]))

  const totalDeductionsByInventory = new Map<string, number>()
  const existingDeductionsByInventory = new Map<string, number>()

  harvests.forEach(h => {
    (h.deductions || []).forEach(d => {
      existingDeductionsByInventory.set(
        d.inventoryId,
        (existingDeductionsByInventory.get(d.inventoryId) || 0) + d.quantity
      )
    })
  })

  deductionMap.forEach(deductions => {
    deductions.forEach(d => {
      totalDeductionsByInventory.set(
        d.inventoryId,
        (totalDeductionsByInventory.get(d.inventoryId) || 0) + d.quantity
      )
    })
  })

  const harvestDateMap = new Map<string, string>()
  harvests.forEach(h => harvestDateMap.set(h.id, h.harvestDate))

  harvests.forEach(harvest => {
    const deductions = deductionMap.get(harvest.id) || []
    deductions.forEach(d => {
      const inv = inventoryMap.get(d.inventoryId)
      if (!inv) {
        errors.push({
          code: 'INSUFFICIENT_STOCK',
          message: `农资「${d.inventoryName || d.inventoryId}」不存在`,
          inventoryId: d.inventoryId,
          inventoryName: d.inventoryName
        })
        return
      }

      if (inv.expiryDate && harvest.harvestDate > inv.expiryDate) {
        errors.push({
          code: 'EXPIRED',
          message: `农资「${inv.name}」已过期（有效期至 ${inv.expiryDate}），不能用于采收`,
          inventoryId: inv.id,
          inventoryName: inv.name
        })
        return
      }

      const existingForThis = existingDeductionsByInventory.get(d.inventoryId) || 0
      const newTotal = totalDeductionsByInventory.get(d.inventoryId) || 0
      const effectiveAvailable = inv.quantity + existingForThis

      if (newTotal > effectiveAvailable) {
        errors.push({
          code: 'INSUFFICIENT_STOCK',
          message: `农资「${inv.name}」库存不足：需要 ${round2(newTotal - existingForThis)} ${inv.unit}，可用 ${round2(inv.quantity)} ${inv.unit}`,
          inventoryId: inv.id,
          inventoryName: inv.name
        })
      }
    })
  })

  return errors
}

export function applyDeductionsToInventory(
  inventories: Inventory[],
  harvests: HarvestRecord[],
  deductionMap: Map<string, InventoryDeduction[]>
): Inventory[] {
  const invMap = new Map(inventories.map(i => [i.id, { ...i }]))

  harvests.forEach(h => {
    (h.deductions || []).forEach(d => {
      const inv = invMap.get(d.inventoryId)
      if (inv) {
        inv.quantity = round2(inv.quantity + d.quantity)
      }
    })
    h.equipmentUsage?.forEach(eu => {
      const inv = invMap.get(eu.inventoryId)
      if (inv) {
        inv.usageCount = (inv.usageCount || 0) - eu.usageCount
      }
    })
  })

  deductionMap.forEach((deductions, harvestId) => {
    const harvest = harvests.find(h => h.id === harvestId)
    if (!harvest) return

    deductions.forEach(d => {
      const inv = invMap.get(d.inventoryId)
      if (inv) {
        inv.quantity = round2(inv.quantity - d.quantity)
        if (inv.quantity < 0) inv.quantity = 0
      }
    })

    harvest.equipmentUsage?.forEach(eu => {
      const inv = invMap.get(eu.inventoryId)
      if (inv) {
        inv.usageCount = (inv.usageCount || 0) + eu.usageCount
      }
    })
  })

  return Array.from(invMap.values())
}

export function recalculatePlanHarvests(
  plan: PlantingPlan,
  harvests: HarvestRecord[]
): HarvestRecord[] {
  const deductionMap = computeDeductionsForPlan(plan, harvests)
  const totalActualYield = harvests.reduce((s, h) => s + h.yield, 0)
  const isOverHarvest = totalActualYield > plan.expectedYield

  return harvests.map(h => ({
    ...h,
    deductions: deductionMap.get(h.id) || [],
    costOverrun: isOverHarvest
  }))
}

export function getPlanConsumableInputs(plan: PlantingPlan): PlannedInput[] {
  return (plan.plannedInputs || []).filter(i => isConsumable(i.category))
}

export function getPlanEquipmentInputs(plan: PlantingPlan): PlannedInput[] {
  return (plan.plannedInputs || []).filter(i => !isConsumable(i.category))
}

export function getHarvestProgress(plan: PlantingPlan, harvests: HarvestRecord[]): {
  harvestedYield: number
  remainingYield: number
  progress: number
  harvestCount: number
  isComplete: boolean
} {
  const harvestedYield = harvests.reduce((s, h) => s + h.yield, 0)
  const remainingYield = Math.max(0, plan.expectedYield - harvestedYield)
  const progress = plan.expectedYield > 0
    ? Math.min(100, Math.round((harvestedYield / plan.expectedYield) * 100))
    : 0
  const isComplete = harvests.some(h => h.isFinal)

  return {
    harvestedYield: round2(harvestedYield),
    remainingYield: round2(remainingYield),
    progress,
    harvestCount: harvests.length,
    isComplete
  }
}