import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getRecords, addRecord, updateRecord, deleteRecord, getStatistics } from '@/api/harvest'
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

  async function addRecordAction(data: Omit<HarvestRecord, 'id' | 'createdAt'>): Promise<HarvestRecord> {
    loading.value = true
    error.value = null
    try {
      const res = await addRecord(data)
      records.value.push(res)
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

  return {
    records,
    statistics,
    loading,
    error,
    fetchRecords,
    addRecord: addRecordAction,
    updateRecord: updateRecordAction,
    deleteRecord: deleteRecordAction,
    fetchStatistics
  }
})
