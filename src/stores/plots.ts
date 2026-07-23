import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getPlots, addPlot, updatePlot, deletePlot } from '@/api/plots'
import type { Plot } from '@/types'

export const usePlotsStore = defineStore('plots', () => {
  const plots = ref<Plot[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function fetchPlots(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      const res = await getPlots()
      plots.value = res
    } catch (err: any) {
      error.value = err.message || '获取地块列表失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function addPlotAction(data: Omit<Plot, 'id' | 'createdAt' | 'updatedAt'>): Promise<Plot> {
    loading.value = true
    error.value = null
    try {
      const res = await addPlot(data)
      plots.value.push(res)
      return res
    } catch (err: any) {
      error.value = err.message || '添加地块失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function updatePlotAction(id: string, data: Partial<Plot>): Promise<Plot> {
    loading.value = true
    error.value = null
    try {
      const res = await updatePlot(id, data)
      const index = plots.value.findIndex(item => item.id === id)
      if (index !== -1) {
        plots.value[index] = res
      }
      return res
    } catch (err: any) {
      error.value = err.message || '更新地块失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function deletePlotAction(id: string): Promise<void> {
    loading.value = true
    error.value = null
    try {
      await deletePlot(id)
      plots.value = plots.value.filter(item => item.id !== id)
    } catch (err: any) {
      error.value = err.message || '删除地块失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  return {
    plots,
    loading,
    error,
    fetchPlots,
    addPlot: addPlotAction,
    updatePlot: updatePlotAction,
    deletePlot: deletePlotAction
  }
})
