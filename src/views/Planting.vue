<script setup lang="ts">
import { ref, reactive, onMounted, computed, h } from 'vue'
import type { PlantingPlan, PlantingStatus, PlanMaterialItem, Inventory } from '@/types'
import { plantingStatusMap, cropTypes } from '@/types/planting'
import { inventoryCategoryMap } from '@/types/inventory'
import { usePlantingStore } from '@/stores/planting'
import { usePlotsStore } from '@/stores/plots'
import { useInventoryStore } from '@/stores/inventory'
import { getGrowthProgress, formatDate } from '@/utils/format'
import {
  Button,
  Modal,
  Form,
  Input,
  Select,
  InputNumber,
  DatePicker,
  Message,
  Popconfirm,
  Tag,
  Space,
  Tabs,
  Progress,
  Card,
  Textarea
} from '@arco-design/web-vue'
import {
  IconEdit,
  IconDelete,
  IconPlus,
  IconCalendar,
  IconCheck
} from '@arco-design/web-vue/es/icon'

const plantingStore = usePlantingStore()
const plotsStore = usePlotsStore()
const inventoryStore = useInventoryStore()

const visible = ref(false)
const statusVisible = ref(false)
const editingPlan = ref<PlantingPlan | null>(null)
const currentStatusPlan = ref<PlantingPlan | null>(null)
const activeTab = ref<PlantingStatus | 'all'>('all')
const newStatus = ref<PlantingStatus>('planned')

interface MaterialForm {
  inventoryId: string
  plannedQty: number
  plannedUses: number
}

const formData = reactive({
  plotId: '',
  crop: '',
  variety: '',
  plantDate: '',
  expectedHarvestDate: '',
  status: 'planned' as PlantingStatus,
  expectedYield: 0,
  remark: '',
  materials: [] as MaterialForm[]
})

const formRef = ref()

// 库存物资下拉：区分可消耗品（种子/化肥/农药）与农具
const inventoryOptions = computed(() =>
  inventoryStore.items.map(inv => ({
    value: inv.id,
    label: `${inventoryCategoryMap[inv.category].icon} ${inv.name}（${inv.category === 'tool' ? '农具' : `库存 ${inv.quantity}${inv.unit}`}）`,
    category: inv.category
  }))
)

function inventoryOf(id: string): Inventory | undefined {
  return inventoryStore.items.find(i => i.id === id)
}

// 是否为农具（只登记使用次数，不扣减数量）
function isTool(id: string): boolean {
  return inventoryOf(id)?.category === 'tool'
}

function addMaterial() {
  formData.materials.push({ inventoryId: '', plannedQty: 0, plannedUses: 0 })
}

function removeMaterial(index: number) {
  formData.materials.splice(index, 1)
}

const statusOptions = [
  { value: 'all', label: '全部' },
  { value: 'planned', label: '待播种' },
  { value: 'planting', label: '播种中' },
  { value: 'growing', label: '生长中' },
  { value: 'harvested', label: '已收获' }
]

const filteredPlans = computed(() => {
  if (activeTab.value === 'all') {
    return plantingStore.plans
  }
  return plantingStore.plans.filter(p => p.status === activeTab.value)
})

const plotOptions = computed(() => {
  return plotsStore.plots.map(plot => ({
    value: plot.id,
    label: plot.name
  }))
})

function handleAdd() {
  editingPlan.value = null
  Object.assign(formData, {
    plotId: '',
    crop: '',
    variety: '',
    plantDate: formatDate(new Date()),
    expectedHarvestDate: '',
    status: 'planned',
    expectedYield: 0,
    remark: '',
    materials: []
  })
  visible.value = true
}

function handleEdit(plan: PlantingPlan) {
  editingPlan.value = plan
  Object.assign(formData, {
    plotId: plan.plotId,
    crop: plan.crop,
    variety: plan.variety,
    plantDate: plan.plantDate,
    expectedHarvestDate: plan.expectedHarvestDate,
    status: plan.status,
    expectedYield: plan.expectedYield,
    remark: plan.remark || '',
    materials: (plan.materials ?? []).map(m => ({
      inventoryId: m.inventoryId,
      plannedQty: m.plannedQty,
      plannedUses: m.plannedUses ?? 0
    }))
  })
  visible.value = true
}

function handleUpdateStatus(plan: PlantingPlan) {
  currentStatusPlan.value = plan
  newStatus.value = plan.status
  statusVisible.value = true
}

async function confirmUpdateStatus() {
  if (!currentStatusPlan.value) return
  try {
    await plantingStore.updatePlan(currentStatusPlan.value.id, {
      status: newStatus.value
    })
    Message.success('状态更新成功')
    statusVisible.value = false
  } catch (e: any) {
    Message.error(e.message || '更新失败')
  }
}

async function handleDelete(id: string) {
  try {
    await plantingStore.deletePlan(id)
    Message.success('删除成功')
  } catch (e: any) {
    Message.error(e.message || '删除失败')
  }
}

async function handleSubmit() {
  try {
    await formRef.value?.validate()
    const invalid = formData.materials.find(m => !m.inventoryId)
    if (invalid) {
      Message.error('请为每条农资用量选择物资')
      return
    }
    const plot = plotsStore.plots.find(p => p.id === formData.plotId)
    // 组装农资用量清单：农具只记 plannedUses，消耗品记 plannedQty；编辑时保留已扣量账本
    const prevMaterials = editingPlan.value?.materials ?? []
    const materials: PlanMaterialItem[] = formData.materials.map(m => {
      const inv = inventoryOf(m.inventoryId)
      const tool = inv?.category === 'tool'
      const prev = prevMaterials.find(p => p.inventoryId === m.inventoryId)
      return {
        inventoryId: m.inventoryId,
        inventoryName: inv?.name,
        category: inv?.category ?? 'other',
        plannedQty: tool ? 0 : m.plannedQty,
        deductedQty: prev?.deductedQty ?? 0,
        plannedUses: tool ? m.plannedUses : undefined
      }
    })
    const { materials: _omit, ...rest } = formData
    const data = {
      ...rest,
      plotName: plot?.name,
      materials
    }
    if (editingPlan.value) {
      await plantingStore.updatePlan(editingPlan.value.id, data)
      Message.success('更新成功')
    } else {
      await plantingStore.addPlan(data as Omit<PlantingPlan, 'id' | 'createdAt'>)
      Message.success('添加成功')
    }
    visible.value = false
  } catch (e: any) {
    if (e.message) {
      Message.error(e.message)
    }
  }
}

function getPlotName(plotId: string): string {
  const plot = plotsStore.plots.find(p => p.id === plotId)
  return plot?.name || '未知地块'
}

onMounted(async () => {
  await Promise.all([plotsStore.fetchPlots(), plantingStore.fetchPlans(), inventoryStore.fetchItems()])
})
</script>

<template>
  <div class="page-container">
    <div class="page-header">
      <h2>🌱 种植计划</h2>
      <Button type="primary" @click="handleAdd">
        <template #icon>
          <IconPlus />
        </template>
        新增计划
      </Button>
    </div>

    <Card class="filter-card">
      <Tabs v-model:active-key="activeTab" type="card">
        <Tabs.TabPane v-for="opt in statusOptions" :key="opt.value" :title="opt.label" />
      </Tabs>
    </Card>

    <div class="plans-grid">
      <div v-for="plan in filteredPlans" :key="plan.id" class="plan-card card">
        <div class="plan-header">
          <div class="plan-crop">
            <span class="crop-icon">🌾</span>
            <div>
              <h3>{{ plan.crop }}</h3>
              <p class="variety">{{ plan.variety }}</p>
            </div>
          </div>
          <Tag :color="plantingStatusMap[plan.status].color">
            {{ plantingStatusMap[plan.status].label }}
          </Tag>
        </div>

        <div class="plan-info">
          <div class="info-item">
            <span class="info-label">📍 地块</span>
            <span class="info-value">{{ getPlotName(plan.plotId) }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">📅 周期</span>
            <span class="info-value">
              {{ plan.plantDate }} ~ {{ plan.expectedHarvestDate }}
            </span>
          </div>
          <div class="info-item">
            <span class="info-label">🎯 预计产量</span>
            <span class="info-value">{{ plan.expectedYield }} 公斤</span>
          </div>
        </div>

        <div class="progress-section">
          <div class="progress-header">
            <span>生长进度</span>
            <span>{{ getGrowthProgress(plan.plantDate, plan.expectedHarvestDate) }}%</span>
          </div>
          <Progress
            :percent="getGrowthProgress(plan.plantDate, plan.expectedHarvestDate)"
            :color="'#2E7D32'"
            :stroke-width="8"
          />
        </div>

        <div class="plan-actions">
          <Space size="small">
            <Button size="small" type="outline" @click="handleEdit(plan)">
              <template #icon><IconEdit /></template>
              编辑
            </Button>
            <Button size="small" type="outline" @click="handleUpdateStatus(plan)">
              <template #icon><IconCheck /></template>
              更新状态
            </Button>
            <Popconfirm title="确定删除该计划吗？" @ok="handleDelete(plan.id)">
              <Button size="small" type="outline" status="danger">
                <template #icon><IconDelete /></template>
                删除
              </Button>
            </Popconfirm>
          </Space>
        </div>
      </div>

      <div v-if="filteredPlans.length === 0 && !plantingStore.loading" class="empty-state">
        <div class="empty-icon">🌱</div>
        <div class="empty-text">暂无种植计划</div>
      </div>
    </div>

    <Modal
      v-model:visible="visible"
      :title="editingPlan ? '编辑种植计划' : '新增种植计划'"
      @ok="handleSubmit"
      @cancel="visible = false"
    >
      <Form ref="formRef" :model="formData" layout="vertical">
        <div style="display: flex; gap: 16px">
          <Form.Item
            label="选择地块"
            field="plotId"
            style="flex: 1"
            :rules="[{ required: true, message: '请选择地块' }]"
          >
            <Select v-model="formData.plotId" placeholder="请选择地块">
              <Select.Option v-for="opt in plotOptions" :key="opt.value" :value="opt.value">
                {{ opt.label }}
              </Select.Option>
            </Select>
          </Form.Item>
          <Form.Item
            label="作物"
            field="crop"
            style="flex: 1"
            :rules="[{ required: true, message: '请选择作物' }]"
          >
            <Select v-model="formData.crop" placeholder="请选择作物">
              <Select.Option v-for="crop in cropTypes" :key="crop" :value="crop">
                {{ crop }}
              </Select.Option>
            </Select>
          </Form.Item>
        </div>
        <Form.Item label="品种" field="variety" :rules="[{ required: true, message: '请输入品种' }]">
          <Input v-model="formData.variety" placeholder="请输入品种" />
        </Form.Item>
        <div style="display: flex; gap: 16px">
          <Form.Item
            label="播种日期"
            field="plantDate"
            style="flex: 1"
            :rules="[{ required: true, message: '请选择播种日期' }]"
          >
            <DatePicker v-model="formData.plantDate" style="width: 100%" />
          </Form.Item>
          <Form.Item
            label="预计收获日期"
            field="expectedHarvestDate"
            style="flex: 1"
            :rules="[{ required: true, message: '请选择预计收获日期' }]"
          >
            <DatePicker v-model="formData.expectedHarvestDate" style="width: 100%" />
          </Form.Item>
        </div>
        <div style="display: flex; gap: 16px">
          <Form.Item
            label="状态"
            field="status"
            style="flex: 1"
            :rules="[{ required: true, message: '请选择状态' }]"
          >
            <Select v-model="formData.status">
              <Select.Option v-for="(info, key) in plantingStatusMap" :key="key" :value="key">
                {{ info.label }}
              </Select.Option>
            </Select>
          </Form.Item>
          <Form.Item
            label="预计产量（公斤）"
            field="expectedYield"
            style="flex: 1"
            :rules="[{ required: true, message: '请输入预计产量' }]"
          >
            <InputNumber v-model="formData.expectedYield" :min="0" style="width: 100%" />
          </Form.Item>
        </div>
        <Form.Item label="备注" field="remark">
          <Textarea v-model="formData.remark" :rows="3" placeholder="请输入备注" />
        </Form.Item>

        <Form.Item label="本季农资用量清单">
          <div class="materials-editor">
            <div v-if="formData.materials.length === 0" class="materials-empty">
              暂无农资，点击下方添加。采收时消耗品按实际产量比例自动扣减，农具仅登记使用次数。
            </div>
            <div v-for="(m, index) in formData.materials" :key="index" class="material-row">
              <Select
                v-model="m.inventoryId"
                placeholder="选择农资"
                style="flex: 2"
                allow-search
              >
                <Select.Option
                  v-for="opt in inventoryOptions"
                  :key="opt.value"
                  :value="opt.value"
                >
                  {{ opt.label }}
                </Select.Option>
              </Select>
              <InputNumber
                v-if="isTool(m.inventoryId)"
                v-model="m.plannedUses"
                :min="0"
                :precision="0"
                placeholder="使用次数"
                style="flex: 1"
              >
                <template #suffix>次</template>
              </InputNumber>
              <InputNumber
                v-else
                v-model="m.plannedQty"
                :min="0"
                placeholder="计划用量"
                style="flex: 1"
              >
                <template #suffix>{{ inventoryOf(m.inventoryId)?.unit || '' }}</template>
              </InputNumber>
              <Tag v-if="m.inventoryId" size="small" :color="isTool(m.inventoryId) ? '#8D6E63' : '#2E7D32'">
                {{ isTool(m.inventoryId) ? '农具·记次数' : '消耗品·按比例扣' }}
              </Tag>
              <Button size="mini" type="text" status="danger" @click="removeMaterial(index)">
                <template #icon><IconDelete /></template>
              </Button>
            </div>
            <Button size="small" type="dashed" long @click="addMaterial">
              <template #icon><IconPlus /></template>
              添加农资
            </Button>
          </div>
        </Form.Item>
      </Form>
    </Modal>

    <Modal
      v-model:visible="statusVisible"
      title="更新种植状态"
      @ok="confirmUpdateStatus"
      @cancel="statusVisible = false"
    >
      <Form :model="{}" layout="vertical">
        <Form.Item label="选择新状态">
          <Select v-model="newStatus">
            <Select.Option v-for="(info, key) in plantingStatusMap" :key="key" :value="key">
              {{ info.label }}
            </Select.Option>
          </Select>
        </Form.Item>
      </Form>
    </Modal>
  </div>
</template>

<script lang="ts">
export default { name: 'PlantingView' }
</script>

<style scoped lang="less">
@import '@/assets/styles/theme.less';

.filter-card {
  margin-bottom: 24px;
}

:deep(.arco-tabs-header-title) {
  padding: 8px 20px;
}

.plans-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
  gap: 20px;
}

.plan-card {
  padding: 20px;
  transition: all @transition-normal;

  &:hover {
    transform: translateY(-4px);
    box-shadow: @shadow-lg;
  }
}

.plan-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 16px;
  padding-bottom: 16px;
  border-bottom: 1px solid @border-color;
}

.plan-crop {
  display: flex;
  align-items: center;
  gap: 12px;

  .crop-icon {
    font-size: 36px;
  }

  h3 {
    margin: 0;
    font-size: 18px;
    font-weight: 600;
    color: @text-primary;
    font-family: @font-family-serif;
  }

  .variety {
    margin: 2px 0 0 0;
    font-size: 13px;
    color: @text-secondary;
  }
}

.plan-info {
  margin-bottom: 16px;
}

.info-item {
  display: flex;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 14px;

  .info-label {
    color: @text-secondary;
  }

  .info-value {
    color: @text-primary;
    font-weight: 500;
  }
}

.progress-section {
  margin-bottom: 16px;
  padding: 12px;
  background: rgba(46, 125, 50, 0.05);
  border-radius: @radius-md;

  .progress-header {
    display: flex;
    justify-content: space-between;
    font-size: 13px;
    color: @text-secondary;
    margin-bottom: 8px;
  }
}

.plan-actions {
  padding-top: 16px;
  border-top: 1px solid @border-color;
  display: flex;
  justify-content: center;
}

.materials-editor {
  width: 100%;
}

.materials-empty {
  font-size: 12px;
  color: @text-secondary;
  padding: 8px 0;
}

.material-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
</style>
