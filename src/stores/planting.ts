import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getPlans, addPlan, updatePlan, deletePlan, updatePlanMaterials } from '@/api/planting'
import type { PlantingPlan, PlanMaterial } from '@/types'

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

  async function addPlanAction(data: {
    plotId: string
    plotName?: string
    crop: string
    variety: string
    plantDate: string
    expectedHarvestDate: string
    status: PlantingPlan['status']
    expectedYield: number
    materials: PlanMaterial[]
    remark?: string
  }): Promise<PlantingPlan> {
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

  async function updatePlanMaterialsAction(id: string, materials: PlanMaterial[]): Promise<PlantingPlan> {
    loading.value = true
    error.value = null
    try {
      const res = await updatePlanMaterials(id, materials)
      const index = plans.value.findIndex(item => item.id === id)
      if (index !== -1) {
        plans.value[index] = res
      }
      return res
    } catch (err: any) {
      error.value = err.message || '更新农资预算失败'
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

  function getActivePlans(): PlantingPlan[] {
    return plans.value.filter(p => p.status === 'planting' || p.status === 'growing' || p.status === 'harvesting')
  }

  function getPlanConsumableMaterials(planId: string): PlanMaterial[] {
    const plan = plans.value.find(p => p.id === planId)
    if (!plan) return []
    return plan.materials.filter(m => m.category !== 'tool')
  }

  function getPlanToolMaterials(planId: string): PlanMaterial[] {
    const plan = plans.value.find(p => p.id === planId)
    if (!plan) return []
    return plan.materials.filter(m => m.category === 'tool')
  }

  return {
    plans,
    loading,
    error,
    fetchPlans,
    addPlan: addPlanAction,
    updatePlan: updatePlanAction,
    updatePlanMaterials: updatePlanMaterialsAction,
    deletePlan: deletePlanAction,
    getPlanById,
    getActivePlans,
    getPlanConsumableMaterials,
    getPlanToolMaterials
  }
})
