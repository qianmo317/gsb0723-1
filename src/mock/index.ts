import { useIndexedDB } from '@/composables/useIndexedDB'
import { patchMockAsync } from './asyncMockPatch'
import { setupAuthMock } from './auth'
import { setupPlotsMock } from './plots'
import { setupPlantingMock } from './planting'
import { setupInventoryMock } from './inventory'
import { setupHarvestMock } from './harvest'

const { openDB } = useIndexedDB()

export async function setupMock(): Promise<void> {
  await openDB()

  // 让 mockjs 支持返回 Promise 的异步处理函数（等待落盘完成再返回响应）
  patchMockAsync()

  setupAuthMock()
  setupPlotsMock()
  setupPlantingMock()
  setupInventoryMock()
  setupHarvestMock()
}

export {
  setupAuthMock,
  setupPlotsMock,
  setupPlantingMock,
  setupInventoryMock,
  setupHarvestMock
}
