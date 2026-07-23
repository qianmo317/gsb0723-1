import { useIndexedDB } from '@/composables/useIndexedDB'
import { setupAuthMock } from './auth'
import { setupPlotsMock } from './plots'
import { setupPlantingMock } from './planting'
import { setupInventoryMock } from './inventory'
import { setupHarvestMock } from './harvest'

const { openDB } = useIndexedDB()

export async function setupMock(): Promise<void> {
  await openDB()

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
