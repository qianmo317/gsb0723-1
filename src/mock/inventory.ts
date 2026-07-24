import Mock from 'mockjs'
import type { Inventory, InventoryRecord, ApiResponse } from '@/types'
import { useIndexedDB } from '@/composables/useIndexedDB'
import { generateId } from '@/utils/generateId'

const { getAll, add, put, remove, get, checkAndInitialize, bulkAdd, getByIndex } = useIndexedDB()

type InventoryCategory = 'seed' | 'fertilizer' | 'pesticide' | 'tool' | 'other'

interface InventoryTemplate {
  name: string
  category: InventoryCategory
  unit: string
  warningThreshold: number
}

const inventoryTemplates: InventoryTemplate[] = [
  { name: '水稻种子-籼稻', category: 'seed', unit: '公斤', warningThreshold: 50 },
  { name: '水稻种子-粳稻', category: 'seed', unit: '公斤', warningThreshold: 50 },
  { name: '小麦种子-冬小麦', category: 'seed', unit: '公斤', warningThreshold: 80 },
  { name: '玉米种子-甜玉米', category: 'seed', unit: '公斤', warningThreshold: 30 },
  { name: '大豆种子-黄豆', category: 'seed', unit: '公斤', warningThreshold: 60 },
  { name: '番茄种子-大红番茄', category: 'seed', unit: '袋', warningThreshold: 20 },
  { name: '黄瓜种子-刺黄瓜', category: 'seed', unit: '袋', warningThreshold: 20 },
  { name: '辣椒种子-尖椒', category: 'seed', unit: '袋', warningThreshold: 15 },
  { name: '尿素', category: 'fertilizer', unit: '袋', warningThreshold: 10 },
  { name: '复合肥', category: 'fertilizer', unit: '袋', warningThreshold: 15 },
  { name: '有机肥', category: 'fertilizer', unit: '吨', warningThreshold: 5 },
  { name: '磷肥', category: 'fertilizer', unit: '袋', warningThreshold: 10 },
  { name: '钾肥', category: 'fertilizer', unit: '袋', warningThreshold: 10 },
  { name: '除草剂-草甘膦', category: 'pesticide', unit: '瓶', warningThreshold: 10 },
  { name: '杀虫剂-敌敌畏', category: 'pesticide', unit: '瓶', warningThreshold: 8 },
  { name: '杀菌剂-多菌灵', category: 'pesticide', unit: '瓶', warningThreshold: 10 },
  { name: '叶面肥', category: 'pesticide', unit: '瓶', warningThreshold: 15 },
  { name: '锄头', category: 'tool', unit: '把', warningThreshold: 3 },
  { name: '铁锹', category: 'tool', unit: '把', warningThreshold: 3 },
  { name: '镰刀', category: 'tool', unit: '把', warningThreshold: 5 },
  { name: '喷雾器', category: 'tool', unit: '台', warningThreshold: 2 },
  { name: '手推车', category: 'tool', unit: '辆', warningThreshold: 1 },
  { name: '浇水壶', category: 'tool', unit: '个', warningThreshold: 5 },
  { name: '农膜', category: 'other', unit: '卷', warningThreshold: 5 },
  { name: '防虫网', category: 'other', unit: '平方米', warningThreshold: 100 },
  { name: '遮阳网', category: 'other', unit: '平方米', warningThreshold: 100 },
  { name: '绳索', category: 'other', unit: '米', warningThreshold: 500 },
  { name: '竹杆', category: 'other', unit: '根', warningThreshold: 100 }
]

const suppliers = [
  '中农集团', '中化化肥', '金正大', '史丹利', '新洋丰',
  '芭田股份', '司尔特', '云天化', '贵州茅台生态农业', '隆平高科',
  '登海种业', '敦煌种业', '丰乐种业', '荃银高科', '大北农'
]

const operators = ['张三', '李四', '王五', '赵六', '钱七', '孙八', '周九', '吴十']
const recordTypes: InventoryRecord['type'][] = ['in', 'out']
const recordRemarks = [
  '春季备耕采购',
  '秋季采购',
  '日常领用',
  '播种领用',
  '施肥领用',
  '病虫害防治领用',
  '退货',
  '盘点调整',
  '赠送',
  '报废处理'
]

function generateMockInventories(): Inventory[] {
  const inventories: Inventory[] = []
  const count = Mock.Random.integer(15, 20)
  const shuffledTemplates = [...inventoryTemplates].sort(() => Math.random() - 0.5).slice(0, count)

  shuffledTemplates.forEach((template) => {
    const now = new Date()
    const purchaseDate = new Date(now.getTime() - Mock.Random.integer(0, 180) * 24 * 60 * 60 * 1000)
    const expiryDate = template.category === 'pesticide' || template.category === 'seed'
      ? new Date(purchaseDate.getTime() + Mock.Random.integer(365, 1095) * 24 * 60 * 60 * 1000)
      : undefined

    inventories.push({
      id: generateId(),
      name: template.name,
      category: template.category,
      quantity: Mock.Random.float(10, 1000, 1, 2),
      unit: template.unit,
      warningThreshold: template.warningThreshold,
      supplier: suppliers[Mock.Random.integer(0, suppliers.length - 1)],
      purchaseDate: purchaseDate.toISOString().split('T')[0],
      expiryDate: expiryDate?.toISOString().split('T')[0],
      remark: Mock.Random.boolean() ? recordRemarks[Mock.Random.integer(0, recordRemarks.length - 1)] : undefined
    })
  })

  return inventories
}

function generateMockInventoryRecords(inventories: Inventory[]): InventoryRecord[] {
  const records: InventoryRecord[] = []

  inventories.forEach((inventory) => {
    const recordCount = Mock.Random.integer(2, 5)
    for (let i = 0; i < recordCount; i++) {
      const type = recordTypes[Mock.Random.integer(0, 1)]
      const quantity = Mock.Random.float(1, inventory.quantity * 0.3, 1, 2)
      const date = new Date(Date.now() - Mock.Random.integer(0, 180) * 24 * 60 * 60 * 1000)

      records.push({
        id: generateId(),
        inventoryId: inventory.id,
        inventoryName: inventory.name,
        type,
        quantity,
        operator: operators[Mock.Random.integer(0, operators.length - 1)],
        date: date.toISOString().split('T')[0],
        remark: recordRemarks[Mock.Random.integer(0, recordRemarks.length - 1)]
      })
    }
  })

  return records.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
}

let cachedInventories: Inventory[] = []
let cachedRecords: InventoryRecord[] = []

// —— 供采收事务端点跨模块访问「权威缓存」的操作（闭包指向本模块缓存）——
export function getInventoryCache(): Inventory[] {
  return cachedInventories
}

export function getInventoryRecordCache(): InventoryRecord[] {
  return cachedRecords
}

// 用同 id 的新对象替换缓存中的库存项（用于扣减与回滚还原）
export function setInventoryInCache(inv: Inventory): void {
  const idx = cachedInventories.findIndex(i => i.id === inv.id)
  if (idx !== -1) {
    cachedInventories[idx] = inv
  }
}

export function addInventoryRecordToCache(record: InventoryRecord): void {
  cachedRecords.push(record)
}

export function removeInventoryRecordFromCache(id: string): void {
  const idx = cachedRecords.findIndex(r => r.id === id)
  if (idx !== -1) {
    cachedRecords.splice(idx, 1)
  }
}

async function preloadData() {
  try {
    cachedInventories = await getAll<Inventory>('inventories')
    cachedRecords = normalizeRecords(await getAll<InventoryRecord>('inventory_records'))
  } catch (e) {
    console.error('preloadData error:', e)
  }
}

// 老数据惰性归一：无 source 视作 manual
function normalizeRecords(records: InventoryRecord[]): InventoryRecord[] {
  return records.map(r => ({ ...r, source: r.source ?? 'manual' }))
}

async function initializeMockData() {
  const inventories = await getAll<Inventory>('inventories')
  if (inventories.length === 0) {
    const mockInventories = generateMockInventories()
    await bulkAdd<Inventory>('inventories', mockInventories)
    cachedInventories = mockInventories

    const mockRecords = generateMockInventoryRecords(mockInventories)
    await bulkAdd<InventoryRecord>('inventory_records', mockRecords)
    cachedRecords = mockRecords
  } else {
    cachedInventories = inventories
    cachedRecords = await getAll<InventoryRecord>('inventory_records')
  }
}

function sortRecordsByDate(records: InventoryRecord[]): InventoryRecord[] {
  return [...records].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
}

export function setupInventoryMock() {
  checkAndInitialize(initializeMockData)
  preloadData()

  Mock.mock(RegExp('/api/inventory\\?.*'), 'get', function() {
    return {
      code: 200,
      message: '获取成功',
      data: cachedInventories
    } as ApiResponse<Inventory[]>
  })

  Mock.mock('/api/inventory', 'get', function() {
    return {
      code: 200,
      message: '获取成功',
      data: cachedInventories
    } as ApiResponse<Inventory[]>
  })

  Mock.mock(RegExp('/api/inventory/[^/]+$'), 'get', function(options: any) {
    const id = options.url.split('/').pop()
    const inventory = cachedInventories.find(i => i.id === id)

    if (!inventory) {
      return {
        code: 404,
        message: '库存不存在',
        data: null
      } as ApiResponse<null>
    }

    return {
      code: 200,
      message: '获取成功',
      data: inventory
    } as ApiResponse<Inventory>
  })

  Mock.mock('/api/inventory', 'post', function(options: any) {
    const body: Omit<Inventory, 'id'> = JSON.parse(options.body)

    const newInventory: Inventory = {
      ...body,
      id: generateId()
    }

    cachedInventories.push(newInventory)
    add<Inventory>('inventories', newInventory).catch(console.error)
    return {
      code: 200,
      message: '创建成功',
      data: newInventory
    } as ApiResponse<Inventory>
  })

  Mock.mock(RegExp('/api/inventory/[^/]+$'), 'put', function(options: any) {
    const id = options.url.split('/').pop()
    const body: Partial<Inventory> = JSON.parse(options.body)

    const index = cachedInventories.findIndex(i => i.id === id)
    if (index === -1) {
      return {
        code: 404,
        message: '库存不存在',
        data: null
      } as ApiResponse<null>
    }

    const updatedInventory: Inventory = {
      ...cachedInventories[index],
      ...body,
      id
    }

    cachedInventories[index] = updatedInventory
    put<Inventory>('inventories', updatedInventory).catch(console.error)
    return {
      code: 200,
      message: '更新成功',
      data: updatedInventory
    } as ApiResponse<Inventory>
  })

  Mock.mock(RegExp('/api/inventory/[^/]+$'), 'delete', function(options: any) {
    const id = options.url.split('/').pop()

    const index = cachedInventories.findIndex(i => i.id === id)
    if (index === -1) {
      return {
        code: 404,
        message: '库存不存在',
        data: null
      } as ApiResponse<null>
    }

    cachedInventories.splice(index, 1)
    remove('inventories', id).catch(console.error)
    return {
      code: 200,
      message: '删除成功',
      data: null
    } as ApiResponse<null>
  })

  Mock.mock(RegExp('/api/inventory/[^/]+/records'), 'get', function(options: any) {
    const inventoryId = options.url.split('/')[3]
    const records = cachedRecords.filter(r => r.inventoryId === inventoryId)
    return {
      code: 200,
      message: '获取成功',
      data: sortRecordsByDate(records)
    } as ApiResponse<InventoryRecord[]>
  })

  Mock.mock('/api/inventory/records', 'get', function() {
    return {
      code: 200,
      message: '获取成功',
      data: sortRecordsByDate(cachedRecords)
    } as ApiResponse<InventoryRecord[]>
  })

  Mock.mock('/api/inventory/records', 'post', function(options: any) {
    const body: Omit<InventoryRecord, 'id'> = JSON.parse(options.body)

    const newRecord: InventoryRecord = {
      ...body,
      id: generateId()
    }

    cachedRecords.push(newRecord)
    add<InventoryRecord>('inventory_records', newRecord).catch(console.error)

    const inventoryIndex = cachedInventories.findIndex(i => i.id === newRecord.inventoryId)
    if (inventoryIndex !== -1) {
      const inventory = cachedInventories[inventoryIndex]
      const updatedQuantity = newRecord.type === 'in'
        ? inventory.quantity + newRecord.quantity
        : inventory.quantity - newRecord.quantity

      const updatedInventory = {
        ...inventory,
        quantity: Math.max(0, updatedQuantity)
      }
      cachedInventories[inventoryIndex] = updatedInventory
      put<Inventory>('inventories', updatedInventory).catch(console.error)
    }

    return {
      code: 200,
      message: '记录成功',
      data: newRecord
    } as ApiResponse<InventoryRecord>
  })
}
