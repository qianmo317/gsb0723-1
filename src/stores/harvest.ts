import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { getRecords, addRecord, updateRecord, deleteRecord, getStatistics, getRecordsByPlan } from '@/api/harvest'
import type { HarvestRecord, HarvestStatistics } from '@/types'

export const useHarvestStore = defineStore('harvest', () => {
  const records = ref<HarvestRecord[]>([])
  const statistics = ref<HarvestStatistics | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)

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

  async function fetchRecordsByPlan(planId: string): Promise<HarvestRecord[]> {
    try {
      return await getRecordsByPlan(planId)
    } catch (err: any) {
      error.value = err.message || '获取计划采收记录失败'
      throw err
    }
  }

  async function refreshRelatedStores(): Promise<void> {
    try {
      const { useInventoryStore } = await import('./inventory')
      const { usePlantingStore } = await import('./planting')
      const invStore = useInventoryStore()
      const plantStore = usePlantingStore()
      await Promise.all([
        invStore.fetchItems(),
        invStore.fetchRecords(),
        plantStore.fetchPlans(),
        fetchStatistics()
      ])
    } catch (e) {
      console.error('Failed to refresh related stores:', e)
    }
  }

  async function addRecordAction(data: Omit<HarvestRecord, 'id' | 'createdAt'>): Promise<HarvestRecord> {
    loading.value = true
    error.value = null
    try {
      const res = await addRecord(data)
      records.value.unshift(res)
      await refreshRelatedStores()
      return res
    } catch (err: any) {
      error.value = err.message || '添加采收记录失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function updateRecordAction(id: string, data: Partial<HarvestRecord>): Promise<HarvestRecord> {
    loading.value = true
    error.value = null
    try {
      const res = await updateRecord(id, data)
      const index = records.value.findIndex(item => item.id === id)
      if (index !== -1) {
        records.value[index] = res
      }
      await refreshRelatedStores()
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
      await refreshRelatedStores()
    } catch (err: any) {
      error.value = err.message || '删除采收记录失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function fetchStatistics(): Promise<void> {
    error.value = null
    try {
      const res = await getStatistics()
      statistics.value = res
    } catch (err: any) {
      error.value = err.message || '获取采收统计失败'
    }
  }

  function getRecordsByPlotId(plotId: string): HarvestRecord[] {
    return records.value.filter(r => r.plotId === plotId)
  }

  function getRecordsByPlanId(planId: string): HarvestRecord[] {
    return records.value.filter(r => r.planId === planId)
  }

  const costOverrunRecords = computed(() =>
    records.value.filter(r => r.costOverrun)
  )

  return {
    records,
    statistics,
    loading,
    error,
    costOverrunRecords,
    fetchRecords,
    fetchRecordsByPlan,
    addRecord: addRecordAction,
    updateRecord: updateRecordAction,
    deleteRecord: deleteRecordAction,
    fetchStatistics,
    getRecordsByPlotId,
    getRecordsByPlanId
  }
})