<script setup lang="ts">
import { ref, reactive, onMounted, computed, h } from 'vue'
import type { PlantingPlan, PlantingStatus, PlanMaterial } from '@/types'
import { plantingStatusMap, cropTypes } from '@/types/planting'
import { inventoryCategoryMap, isToolCategory } from '@/types/inventory'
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
  Textarea,
  Table,
  Divider,
  Alert,
  Tooltip
} from '@arco-design/web-vue'
import {
  IconEdit,
  IconDelete,
  IconPlus,
  IconCheck,
  IconSettings,
  IconExclamationCircle
} from '@arco-design/web-vue/es/icon'

const plantingStore = usePlantingStore()
const plotsStore = usePlotsStore()
const inventoryStore = useInventoryStore()

const visible = ref(false)
const materialsVisible = ref(false)
const statusVisible = ref(false)
const editingPlan = ref<PlantingPlan | null>(null)
const materialsPlan = ref<PlantingPlan | null>(null)
const currentStatusPlan = ref<PlantingPlan | null>(null)
const activeTab = ref<PlantingStatus | 'all'>('all')
const newStatus = ref<PlantingStatus>('planned')

const formData = reactive({
  plotId: '',
  crop: '',
  variety: '',
  plantDate: '',
  expectedHarvestDate: '',
  status: 'planned' as PlantingStatus,
  expectedYield: 0,
  remark: ''
})

const materialsForm = reactive<{
  consumables: { inventoryId: string; expectedQuantity: number }[]
  tools: { inventoryId: string; expectedUsage: number }[]
}>({
  consumables: [],
  tools: []
})

const formRef = ref()

const statusOptions = [
  { value: 'all', label: '全部' },
  { value: 'planned', label: '待播种' },
  { value: 'planting', label: '播种中' },
  { value: 'growing', label: '生长中' },
  { value: 'harvesting', label: '采收中' },
  { value: 'harvested', label: '已收获' }
]

const filteredPlans = computed(() => {
  if (activeTab.value === 'all') return plantingStore.plans
  return plantingStore.plans.filter(p => p.status === activeTab.value)
})

const plotOptions = computed(() =>
  plotsStore.plots.map(plot => ({ value: plot.id, label: plot.name }))
)

const consumableOptions = computed(() =>
  inventoryStore.consumables.map(item => ({
    value: item.id,
    label: `${inventoryCategoryMap[item.category].icon} ${item.name} (${item.unit})`,
    unit: item.unit,
    category: item.category,
    name: item.name
  }))
)

const toolOptions = computed(() =>
  inventoryStore.tools.map(item => ({
    value: item.id,
    label: `🔧 ${item.name}`,
    name: item.name
  }))
)

const consumableColumns = [
  { title: '农资名称', dataIndex: 'inventoryName', slotName: 'name' },
  { title: '类型', dataIndex: 'category', slotName: 'category' },
  { title: '预计用量', dataIndex: 'expectedQuantity', slotName: 'expected' },
  { title: '已用', dataIndex: 'actualUsedQuantity', slotName: 'used' },
  { title: '剩余预算', slotName: 'remaining' },
  { title: '单位', dataIndex: 'unit' }
]

const toolColumns = [
  { title: '农具名称', dataIndex: 'inventoryName' },
  { title: '预计使用次数', dataIndex: 'expectedQuantity' },
  { title: '已用次数', dataIndex: 'actualUsedQuantity' },
  { title: '剩余', slotName: 'remaining' }
]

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
    remark: ''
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
    remark: plan.remark || ''
  })
  visible.value = true
}

function handleEditMaterials(plan: PlantingPlan) {
  materialsPlan.value = plan
  materialsForm.consumables = plan.materials
    .filter(m => !isToolCategory(m.category as any))
    .map(m => ({ inventoryId: m.inventoryId, expectedQuantity: m.expectedQuantity }))
  materialsForm.tools = plan.materials
    .filter(m => isToolCategory(m.category as any))
    .map(m => ({ inventoryId: m.inventoryId, expectedUsage: m.expectedQuantity }))
  materialsVisible.value = true
}

function addConsumableRow() {
  materialsForm.consumables.push({ inventoryId: '', expectedQuantity: 0 })
}

function removeConsumableRow(index: number) {
  materialsForm.consumables.splice(index, 1)
}

function addToolRow() {
  materialsForm.tools.push({ inventoryId: '', expectedUsage: 0 })
}

function removeToolRow(index: number) {
  materialsForm.tools.splice(index, 1)
}

async function handleSaveMaterials() {
  if (!materialsPlan.value) return

  const materials: PlanMaterial[] = []

  for (const c of materialsForm.consumables) {
    if (!c.inventoryId || c.expectedQuantity <= 0) continue
    const item = inventoryStore.getItemById(c.inventoryId)
    if (item) {
      materials.push({
        inventoryId: c.inventoryId,
        inventoryName: item.name,
        category: item.category as PlanMaterial['category'],
        expectedQuantity: c.expectedQuantity,
        actualUsedQuantity: 0,
        unit: item.unit
      })
    }
  }

  for (const t of materialsForm.tools) {
    if (!t.inventoryId || t.expectedUsage <= 0) continue
    const item = inventoryStore.getItemById(t.inventoryId)
    if (item) {
      materials.push({
        inventoryId: t.inventoryId,
        inventoryName: item.name,
        category: 'tool',
        expectedQuantity: t.expectedUsage,
        actualUsedQuantity: 0,
        unit: '次'
      })
    }
  }

  try {
    await plantingStore.updatePlanMaterials(materialsPlan.value.id, materials)
    Message.success('农资预算更新成功')
    materialsVisible.value = false
  } catch (e: any) {
    Message.error(e.message || '更新失败')
  }
}

function handleUpdateStatus(plan: PlantingPlan) {
  currentStatusPlan.value = plan
  newStatus.value = plan.status
  statusVisible.value = true
}

async function confirmUpdateStatus() {
  if (!currentStatusPlan.value) return
  try {
    await plantingStore.updatePlan(currentStatusPlan.value.id, { status: newStatus.value })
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
    const plot = plotsStore.plots.find(p => p.id === formData.plotId)
    const data = {
      ...formData,
      plotName: plot?.name,
      materials: []
    }
    if (editingPlan.value) {
      await plantingStore.updatePlan(editingPlan.value.id, data)
      Message.success('更新成功')
    } else {
      await plantingStore.addPlan(data as any)
      Message.success('添加成功')
    }
    visible.value = false
  } catch (e: any) {
    if (e.message) Message.error(e.message)
  }
}

function getPlotName(plotId: string): string {
  return plotsStore.plots.find(p => p.id === plotId)?.name || '未知地块'
}

function getConsumableMaterials(plan: PlantingPlan) {
  return plan.materials.filter(m => !isToolCategory(m.category as any))
}

function getToolMaterials(plan: PlantingPlan) {
  return plan.materials.filter(m => isToolCategory(m.category as any))
}

onMounted(async () => {
  await Promise.all([
    plotsStore.fetchPlots(),
    inventoryStore.fetchItems(),
    plantingStore.fetchPlans()
  ])
})
</script>

<template>
  <div class="page-container">
    <div class="page-header">
      <h2>🌱 种植计划</h2>
      <Button type="primary" @click="handleAdd">
        <template #icon><IconPlus /></template>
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
          <div class="header-tags">
            <Tag v-if="plan.isOverProducing" color="red" size="small">
              ⚠️ 超产
            </Tag>
            <Tag :color="plantingStatusMap[plan.status].color">
              {{ plantingStatusMap[plan.status].label }}
            </Tag>
          </div>
        </div>

        <div class="plan-info">
          <div class="info-item">
            <span class="info-label">📍 地块</span>
            <span class="info-value">{{ getPlotName(plan.plotId) }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">📅 周期</span>
            <span class="info-value">{{ plan.plantDate }} ~ {{ plan.expectedHarvestDate }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">🎯 预计产量</span>
            <span class="info-value">{{ plan.expectedYield }} 公斤</span>
          </div>
          <div v-if="plan.actualYield > 0" class="info-item">
            <span class="info-label">🌾 已采收</span>
            <span class="info-value" :class="{ 'over-yield': plan.isOverProducing }">
              {{ plan.actualYield }} 公斤 ({{ plan.harvestCount }}次)
            </span>
          </div>
        </div>

        <div v-if="getConsumableMaterials(plan).length > 0" class="materials-section">
          <div class="section-title">🧪 农资预算（消耗品）</div>
          <div class="materials-list">
            <div v-for="m in getConsumableMaterials(plan)" :key="m.inventoryId" class="material-item">
              <span class="mat-name">{{ inventoryCategoryMap[m.category as any]?.icon }} {{ m.inventoryName }}</span>
              <span class="mat-usage">
                <span :class="{ 'over-used': m.actualUsedQuantity > m.expectedQuantity }">
                  {{ m.actualUsedQuantity }}/{{ m.expectedQuantity }}
                </span>
                {{ m.unit }}
              </span>
            </div>
          </div>
        </div>

        <div v-if="getToolMaterials(plan).length > 0" class="materials-section">
          <div class="section-title">🔧 农具使用计划</div>
          <div class="materials-list">
            <div v-for="m in getToolMaterials(plan)" :key="m.inventoryId" class="material-item">
              <span class="mat-name">🔧 {{ m.inventoryName }}</span>
              <span class="mat-usage">{{ m.actualUsedQuantity }}/{{ m.expectedQuantity }} 次</span>
            </div>
          </div>
        </div>

        <div class="progress-section">
          <div class="progress-header">
            <span>采收进度</span>
            <span>{{ Math.min(100, Math.round((plan.actualYield / plan.expectedYield) * 100)) }}%</span>
          </div>
          <Progress
            :percent="Math.min(100, Math.round((plan.actualYield / plan.expectedYield) * 100))"
            :color="plan.isOverProducing ? '#E53935' : '#2E7D32'"
            :stroke-width="8"
          />
        </div>

        <div class="plan-actions">
          <Space size="small" wrap>
            <Button size="small" type="outline" @click="handleEdit(plan)">
              <template #icon><IconEdit /></template>
              编辑
            </Button>
            <Button size="small" type="outline" @click="handleEditMaterials(plan)">
              <template #icon><IconSettings /></template>
              农资预算
            </Button>
            <Button size="small" type="outline" @click="handleUpdateStatus(plan)">
              <template #icon><IconCheck /></template>
              状态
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
      width="640px"
    >
      <Form ref="formRef" :model="formData" layout="vertical">
        <div style="display: flex; gap: 16px">
          <Form.Item label="选择地块" field="plotId" style="flex: 1" :rules="[{ required: true, message: '请选择地块' }]">
            <Select v-model="formData.plotId" placeholder="请选择地块">
              <Select.Option v-for="opt in plotOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item label="作物" field="crop" style="flex: 1" :rules="[{ required: true, message: '请选择作物' }]">
            <Select v-model="formData.crop" placeholder="请选择作物">
              <Select.Option v-for="crop in cropTypes" :key="crop" :value="crop">{{ crop }}</Select.Option>
            </Select>
          </Form.Item>
        </div>
        <Form.Item label="品种" field="variety" :rules="[{ required: true, message: '请输入品种' }]">
          <Input v-model="formData.variety" placeholder="请输入品种" />
        </Form.Item>
        <div style="display: flex; gap: 16px">
          <Form.Item label="播种日期" field="plantDate" style="flex: 1" :rules="[{ required: true, message: '请选择播种日期' }]">
            <DatePicker v-model="formData.plantDate" style="width: 100%" />
          </Form.Item>
          <Form.Item label="预计收获日期" field="expectedHarvestDate" style="flex: 1" :rules="[{ required: true, message: '请选择预计收获日期' }]">
            <DatePicker v-model="formData.expectedHarvestDate" style="width: 100%" />
          </Form.Item>
        </div>
        <div style="display: flex; gap: 16px">
          <Form.Item label="状态" field="status" style="flex: 1" :rules="[{ required: true, message: '请选择状态' }]">
            <Select v-model="formData.status">
              <Select.Option v-for="(info, key) in plantingStatusMap" :key="key" :value="key">{{ info.label }}</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item label="预计产量（公斤）" field="expectedYield" style="flex: 1" :rules="[{ required: true, message: '请输入预计产量' }]">
            <InputNumber v-model="formData.expectedYield" :min="0" style="width: 100%" />
          </Form.Item>
        </div>
        <Alert type="info" style="margin-bottom: 16px">
          创建计划后，点击「农资预算」按钮登记本季预计使用的种子、化肥、农药数量和农具使用次数。
        </Alert>
        <Form.Item label="备注" field="remark">
          <Textarea v-model="formData.remark" :rows="3" placeholder="请输入备注" />
        </Form.Item>
      </Form>
    </Modal>

    <Modal
      v-model:visible="materialsVisible"
      title="农资预算登记"
      @ok="handleSaveMaterials"
      @cancel="materialsVisible = false"
      width="720px"
    >
      <div v-if="materialsPlan" class="materials-form">
        <Alert type="info" style="margin-bottom: 16px">
          登记本季预计使用的种子、化肥、农药数量和农具使用计划。采收时将按实际产量比例自动扣减消耗品库存，农具仅登记使用次数。
        </Alert>

        <div class="form-section">
          <div class="section-header">
            <span class="section-label">🧪 消耗品（种子/化肥/农药）</span>
            <Button size="mini" type="outline" @click="addConsumableRow">+ 添加</Button>
          </div>
          <div v-for="(item, index) in materialsForm.consumables" :key="index" class="form-row">
            <Select
              v-model="item.inventoryId"
              placeholder="选择农资"
              style="flex: 2"
              :options="consumableOptions"
            />
            <InputNumber
              v-model="item.expectedQuantity"
              :min="0"
              placeholder="预计用量"
              style="flex: 1"
            />
            <Button size="mini" type="text" status="danger" @click="removeConsumableRow(index)">删除</Button>
          </div>
          <div v-if="materialsForm.consumables.length === 0" class="empty-hint">
            暂无消耗品预算，点击上方「+ 添加」登记
          </div>
        </div>

        <Divider />

        <div class="form-section">
          <div class="section-header">
            <span class="section-label">🔧 农具（仅登记使用次数，不扣库存）</span>
            <Button size="mini" type="outline" @click="addToolRow">+ 添加</Button>
          </div>
          <div v-for="(item, index) in materialsForm.tools" :key="index" class="form-row">
            <Select
              v-model="item.inventoryId"
              placeholder="选择农具"
              style="flex: 2"
              :options="toolOptions"
            />
            <InputNumber
              v-model="item.expectedUsage"
              :min="0"
              placeholder="预计使用次数"
              style="flex: 1"
            />
            <Button size="mini" type="text" status="danger" @click="removeToolRow(index)">删除</Button>
          </div>
          <div v-if="materialsForm.tools.length === 0" class="empty-hint">
            暂无农具计划，点击上方「+ 添加」登记
          </div>
        </div>
      </div>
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
            <Select.Option v-for="(info, key) in plantingStatusMap" :key="key" :value="key">{{ info.label }}</Select.Option>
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

.filter-card { margin-bottom: 24px; }
:deep(.arco-tabs-header-title) { padding: 8px 20px; }

.plans-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(380px, 1fr));
  gap: 20px;
}

.plan-card {
  padding: 20px;
  transition: all @transition-normal;
  &:hover { transform: translateY(-4px); box-shadow: @shadow-lg; }
}

.plan-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 16px;
  padding-bottom: 16px;
  border-bottom: 1px solid @border-color;
}

.header-tags { display: flex; gap: 6px; align-items: center; }

.plan-crop {
  display: flex;
  align-items: center;
  gap: 12px;
  .crop-icon { font-size: 36px; }
  h3 { margin: 0; font-size: 18px; font-weight: 600; color: @text-primary; font-family: @font-family-serif; }
  .variety { margin: 2px 0 0 0; font-size: 13px; color: @text-secondary; }
}

.plan-info { margin-bottom: 12px; }

.info-item {
  display: flex;
  justify-content: space-between;
  margin-bottom: 6px;
  font-size: 14px;
  .info-label { color: @text-secondary; }
  .info-value { color: @text-primary; font-weight: 500; }
  .info-value.over-yield { color: @danger-color; font-weight: 600; }
}

.materials-section {
  margin-bottom: 12px;
  padding: 10px 12px;
  background: rgba(46, 125, 50, 0.03);
  border-radius: @radius-md;
}

.section-title {
  font-size: 13px;
  font-weight: 600;
  color: @text-secondary;
  margin-bottom: 8px;
}

.materials-list { display: flex; flex-direction: column; gap: 4px; }

.material-item {
  display: flex;
  justify-content: space-between;
  font-size: 13px;
  .mat-name { color: @text-primary; }
  .mat-usage {
    color: @text-secondary;
    .over-used { color: @danger-color; font-weight: 600; }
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

.materials-form {
  .form-section { margin-bottom: 8px; }
  .section-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
  }
  .section-label { font-size: 14px; font-weight: 600; color: @text-primary; }
  .form-row {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-bottom: 8px;
  }
  .empty-hint {
    padding: 16px;
    text-align: center;
    color: @text-disabled;
    font-size: 13px;
    background: @bg-color;
    border-radius: @radius-md;
  }
}

.empty-state {
  grid-column: 1 / -1;
  text-align: center;
  padding: 60px 20px;
  .empty-icon { font-size: 48px; margin-bottom: 12px; }
  .empty-text { color: @text-secondary; font-size: 16px; }
}
</style>
