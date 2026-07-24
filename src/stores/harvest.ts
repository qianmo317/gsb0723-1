import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getRecords, updateRecord, deleteRecord, getStatistics, confirmHarvest } from '@/api/harvest'
import type { HarvestRecord, HarvestStatistics, HarvestConfirmPayload, HarvestConfirmResult } from '@/types'
import { useInventoryStore } from '@/stores/inventory'
import { usePlantingStore } from '@/stores/planting'

export const useHarvestStore = defineStore('harvest', () => {
  const records = ref<HarvestRecord[]>([])
  const statistics = ref<HarvestStatistics | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)

  // 采收联动了库存与计划，成功后重拉这两个 store 保证跨页视图一致
  async function refreshLinked(): Promise<void> {
    const inventoryStore = useInventoryStore()
    const plantingStore = usePlantingStore()
    await Promise.all([
      inventoryStore.fetchItems(),
      inventoryStore.fetchRecords(),
      plantingStore.fetchPlans()
    ])
  }

  async function fetchRecords(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      const res = await getRecords()
      records.value = res
    } catch (err: any) {
      error.value = err.message || '获取采收记录失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  // 确认采收（含农资按比例扣减）。ok=false 时不改动本地列表，交由 UI 展示 failures
  async function confirmHarvestAction(data: HarvestConfirmPayload): Promise<HarvestConfirmResult> {
    loading.value = true
    error.value = null
    try {
      const res = await confirmHarvest(data)
      if (res.ok && res.record) {
        records.value.push(res.record)
        await refreshLinked()
      }
      return res
    } catch (err: any) {
      error.value = err.message || '确认采收失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function updateRecordAction(id: string, data: Partial<HarvestRecord> & { isFinal?: boolean }): Promise<HarvestConfirmResult> {
    loading.value = true
    error.value = null
    try {
      const res = await updateRecord(id, data)
      if (res.ok && res.record) {
        const index = records.value.findIndex(item => item.id === id)
        if (index !== -1) {
          records.value[index] = res.record
        }
        await refreshLinked()
      }
      return res
    } catch (err: any) {
      error.value = err.message || '更新采收记录失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function deleteRecordAction(id: string): Promise<void> {
    loading.value = true
    error.value = null
    try {
      await deleteRecord(id)
      records.value = records.value.filter(item => item.id !== id)
      await refreshLinked()
    } catch (err: any) {
      error.value = err.message || '删除采收记录失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function fetchStatistics(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      const res = await getStatistics()
      statistics.value = res
    } catch (err: any) {
      error.value = err.message || '获取采收统计失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  return {
    records,
    statistics,
    loading,
    error,
    fetchRecords,
    confirmHarvest: confirmHarvestAction,
    updateRecord: updateRecordAction,
    deleteRecord: deleteRecordAction,
    fetchStatistics
  }
})
