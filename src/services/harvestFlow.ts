import type { Inventory, InventoryCategory, PlanMaterialItem } from '@/types'

// 会被按比例扣减的可消耗品类别
const CONSUMABLE_CATEGORIES: InventoryCategory[] = ['seed', 'fertilizer', 'pesticide']

export function isConsumable(category: InventoryCategory): boolean {
  return CONSUMABLE_CATEGORIES.includes(category)
}

function round(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals)
  return Math.round(value * factor) / factor
}

export interface HarvestFlowInput {
  materials: PlanMaterialItem[]   // plan.materials ?? []
  inventories: Inventory[]        // 当前库存快照（mock 用权威缓存，UI 用 store.items）
  thisYield: number
  expectedYield: number
  harvestDate: string             // 'YYYY-MM-DD'
  isFinal: boolean
}

export interface DeductionPreviewItem {
  inventoryId: string
  inventoryName: string
  category: InventoryCategory
  plannedQty: number
  alreadyDeducted: number
  thisDeduct: number              // 本次应扣
  currentStock: number
  afterStock: number              // currentStock - thisDeduct
  insufficient: boolean           // thisDeduct > currentStock
  expired: boolean                // expiryDate && expiryDate < harvestDate
}

export interface HarvestToolUse {
  inventoryId: string
  inventoryName: string
  uses: number
}

export interface HarvestFailure {
  inventoryId: string
  inventoryName: string
  reason: 'insufficient' | 'expired'
  detail: string
}

export interface HarvestValidation {
  ok: boolean
  ratio: number
  costOverrun: boolean
  items: DeductionPreviewItem[]   // 仅消耗品(seed/fertilizer/pesticide)
  toolUses: HarvestToolUse[]
  failures: HarvestFailure[]
}

/**
 * 纯计算：给定计划清单 + 库存快照 + 本次采收信息，
 * 算出每项可消耗品本次应扣量、整笔校验结果、农具使用次数、成本偏高标记。
 * UI 预览与 mock 权威校验共用此函数。
 */
export function computeHarvest(input: HarvestFlowInput): HarvestValidation {
  const { materials, inventories, thisYield, expectedYield, harvestDate, isFinal } = input

  const ratio = expectedYield > 0 ? round(thisYield / expectedYield, 4) : 0

  const invMap = new Map(inventories.map(i => [i.id, i]))
  const items: DeductionPreviewItem[] = []
  const toolUses: HarvestToolUse[] = []
  const failures: HarvestFailure[] = []
  let costOverrun = ratio > 1

  for (const m of materials) {
    // 农具：只登记使用次数，绝不校验/扣减数量
    if (m.category === 'tool') {
      toolUses.push({
        inventoryId: m.inventoryId,
        inventoryName: m.inventoryName || m.inventoryId,
        uses: m.plannedUses || 0
      })
      continue
    }

    // 只有可消耗品参与扣减；other 不参与
    if (!isConsumable(m.category)) {
      continue
    }

    const plannedQty = m.plannedQty || 0
    const alreadyDeducted = m.deductedQty || 0

    // 收尾：把剩余未扣量一次性扣完；非收尾：按比例扣（比例可 >1 即超扣，允许）
    const thisDeduct = isFinal
      ? Math.max(round(plannedQty - alreadyDeducted, 2), 0)
      : Math.max(round(plannedQty * ratio, 2), 0)

    const inv = invMap.get(m.inventoryId)
    const currentStock = inv?.quantity ?? 0
    const expired = !!(inv?.expiryDate && inv.expiryDate < harvestDate)
    const insufficient = thisDeduct > currentStock
    const inventoryName = m.inventoryName || inv?.name || m.inventoryId

    items.push({
      inventoryId: m.inventoryId,
      inventoryName,
      category: m.category,
      plannedQty,
      alreadyDeducted,
      thisDeduct,
      currentStock,
      afterStock: round(currentStock - thisDeduct, 2),
      insufficient,
      expired
    })

    if (alreadyDeducted + thisDeduct > plannedQty) {
      costOverrun = true
    }

    // 整笔校验：过期或库存不足即拦截（过期优先提示）
    if (expired) {
      failures.push({
        inventoryId: m.inventoryId,
        inventoryName,
        reason: 'expired',
        detail: `已过期：到期日 ${inv?.expiryDate} 早于采收日 ${harvestDate}`
      })
    } else if (insufficient) {
      failures.push({
        inventoryId: m.inventoryId,
        inventoryName,
        reason: 'insufficient',
        detail: `库存不足：当前 ${currentStock}，需扣 ${thisDeduct}`
      })
    }
  }

  return {
    ok: failures.length === 0,
    ratio,
    costOverrun,
    items,
    toolUses,
    failures
  }
}
