import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { getPlans, addPlan, updatePlan, deletePlan } from '@/api/planting'
import type { PlantingPlan } from '@/types'

export const usePlantingStore = defineStore('planting', () => {
  const plans = ref<PlantingPlan[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function fetchPlans(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      const res = await getPlans()
      plans.value = res
    } catch (err: any) {
      error.value = err.message || '获取种植计划列表失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function addPlanAction(data: Omit<PlantingPlan, 'id' | 'createdAt'>): Promise<PlantingPlan> {
    loading.value = true
    error.value = null
    try {
      const res = await addPlan(data)
      plans.value.push(res)
      return res
    } catch (err: any) {
      error.value = err.message || '添加种植计划失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function updatePlanAction(id: string, data: Partial<PlantingPlan>): Promise<PlantingPlan> {
    loading.value = true
    error.value = null
    try {
      const res = await updatePlan(id, data)
      const index = plans.value.findIndex(item => item.id === id)
      if (index !== -1) {
        plans.value[index] = res
      }
      return res
    } catch (err: any) {
      error.value = err.message || '更新种植计划失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function deletePlanAction(id: string): Promise<void> {
    loading.value = true
    error.value = null
    try {
      await deletePlan(id)
      plans.value = plans.value.filter(item => item.id !== id)
    } catch (err: any) {
      error.value = err.message || '删除种植计划失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  function getPlanById(id: string): PlantingPlan | undefined {
    return plans.value.find(p => p.id === id)
  }

  function getPlansByPlotId(plotId: string): PlantingPlan[] {
    return plans.value.filter(p => p.plotId === plotId)
  }

  const activePlans = computed(() =>
    plans.value.filter(p => p.status !== 'harvested')
  )

  const harvestedPlans = computed(() =>
    plans.value.filter(p => p.status === 'harvested')
  )

  return {
    plans,
    loading,
    error,
    activePlans,
    harvestedPlans,
    fetchPlans,
    addPlan: addPlanAction,
    updatePlan: updatePlanAction,
    deletePlan: deletePlanAction,
    getPlanById,
    getPlansByPlotId
  }
})