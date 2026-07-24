import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  getRecords,
  addRecord,
  updateRecord,
  deleteRecord,
  getStatistics,
  validateHarvest as apiValidate,
  getCostReport,
  getRecordsByPlan,
  type CreateHarvestData
} from '@/api/harvest'
import type { HarvestRecord, HarvestStatistics, ValidationError, CostReportItem } from '@/types'

export const useHarvestStore = defineStore('harvest', () => {
  const records = ref<HarvestRecord[]>([])
  const statistics = ref<HarvestStatistics | null>(null)
  const costReport = ref<CostReportItem[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)
  const validationErrors = ref<ValidationError[]>([])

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

  async function addRecordAction(data: CreateHarvestData): Promise<HarvestRecord> {
    loading.value = true
    error.value = null
    validationErrors.value = []
    try {
      const res = await addRecord(data)
      records.value.unshift(res)
      return res
    } catch (err: any) {
      if (err.response?.data?.data) {
        validationErrors.value = err.response.data.data
      }
      error.value = err.message || '添加采收记录失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function updateRecordAction(id: string, data: Partial<CreateHarvestData>): Promise<HarvestRecord> {
    loading.value = true
    error.value = null
    validationErrors.value = []
    try {
      const res = await updateRecord(id, data)
      const index = records.value.findIndex(item => item.id === id)
      if (index !== -1) {
        records.value[index] = res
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

  async function validateHarvestAction(data: { planId: string; harvestDate: string; yield: number; isLastHarvest: boolean; toolUsages: { inventoryId: string; inventoryName: string; usageCount: number }[]; editRecordId?: string }): Promise<ValidationError[]> {
    try {
      const res = await apiValidate(data)
      validationErrors.value = res
      return res
    } catch (err: any) {
      error.value = err.message || '校验失败'
      throw err
    }
  }

  async function fetchCostReport(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      const res = await getCostReport()
      costReport.value = res
    } catch (err: any) {
      error.value = err.message || '获取成本报表失败'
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

  function getRecordsByPlanId(planId: string): HarvestRecord[] {
    return records.value.filter(r => r.planId === planId)
  }

  function getPlanTotalYield(planId: string): number {
    return records.value
      .filter(r => r.planId === planId)
      .reduce((sum, r) => sum + r.yield, 0)
  }

  return {
    records,
    statistics,
    costReport,
    loading,
    error,
    validationErrors,
    fetchRecords,
    addRecord: addRecordAction,
    updateRecord: updateRecordAction,
    deleteRecord: deleteRecordAction,
    fetchStatistics,
    validateHarvest: validateHarvestAction,
    fetchCostReport,
    fetchRecordsByPlan,
    getRecordsByPlanId,
    getPlanTotalYield
  }
})
