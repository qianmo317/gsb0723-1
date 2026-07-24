<script setup lang="ts">
import { ref, reactive, onMounted, computed } from 'vue'
import type { PlantingPlan, PlantingStatus, PlannedInput, Inventory, InventoryCategory } from '@/types'
import { plantingStatusMap, cropTypes } from '@/types/planting'
import { inventoryCategoryMap, isEquipment } from '@/types/inventory'
import { usePlantingStore } from '@/stores/planting'
import { usePlotsStore } from '@/stores/plots'
import { useInventoryStore } from '@/stores/inventory'
import { useHarvestStore } from '@/stores/harvest'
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
  Switch,
  Divider,
  Empty
} from '@arco-design/web-vue'
import {
  IconEdit,
  IconDelete,
  IconPlus,
  IconCheck,
  IconTool
} from '@arco-design/web-vue/es/icon'

const plantingStore = usePlantingStore()
const plotsStore = usePlotsStore()
const inventoryStore = useInventoryStore()
const harvestStore = useHarvestStore()

const visible = ref(false)
const statusVisible = ref(false)
const editingPlan = ref<PlantingPlan | null>(null)
const currentStatusPlan = ref<PlantingPlan | null>(null)
const activeTab = ref<PlantingStatus | 'all'>('all')
const newStatus = ref<PlantingStatus>('planned')

const plannedInputs = ref<PlannedInput[]>([])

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

const formRef = ref()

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

const consumableInventoryOptions = computed(() => {
  return inventoryStore.consumableItems.map(item => ({
    value: item.id,
    label: `${item.name} (${inventoryCategoryMap[item.category].label} · 库存 ${item.quantity}${item.unit})`
  }))
})

const equipmentInventoryOptions = computed(() => {
  return inventoryStore.equipmentItems.map(item => ({
    value: item.id,
    label: `${item.name} (${inventoryCategoryMap[item.category].label} · ${item.quantity}${item.unit})`
  }))
})

function getInventoryItem(id: string): Inventory | undefined {
  return inventoryStore.items.find(i => i.id === id)
}

function addPlannedInput() {
  const firstConsumable = inventoryStore.consumableItems[0]
  if (firstConsumable) {
    plannedInputs.value.push({
      inventoryId: firstConsumable.id,
      inventoryName: firstConsumable.name,
      category: firstConsumable.category,
      plannedQuantity: 0,
      unit: firstConsumable.unit
    })
  } else {
    Message.warning('暂无可用农资，请先在库存中添加')
  }
}

function addEquipmentInput() {
  const firstEquip = inventoryStore.equipmentItems[0]
  if (firstEquip) {
    plannedInputs.value.push({
      inventoryId: firstEquip.id,
      inventoryName: firstEquip.name,
      category: firstEquip.category,
      plannedQuantity: 0,
      unit: firstEquip.unit
    })
  } else {
    Message.warning('暂无农具，请先在库存中添加')
  }
}

function removePlannedInput(index: number) {
  plannedInputs.value.splice(index, 1)
}

function onInventorySelect(index: number, inventoryId: string) {
  const item = getInventoryItem(inventoryId)
  if (item) {
    plannedInputs.value[index] = {
      ...plannedInputs.value[index],
      inventoryId: item.id,
      inventoryName: item.name,
      category: item.category,
      unit: item.unit
    }
  }
}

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
  plannedInputs.value = []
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
  plannedInputs.value = (plan.plannedInputs || []).map(pi => ({ ...pi }))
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
    const plot = plotsStore.plots.find(p => p.id === formData.plotId)
    const validInputs = plannedInputs.value.filter(pi => pi.inventoryId && pi.plannedQuantity > 0)
    const data = {
      ...formData,
      plotName: plot?.name,
      plannedInputs: validInputs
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
    if (e?.message) {
      Message.error(e.message)
    }
  }
}

function getPlotName(plotId: string): string {
  const plot = plotsStore.plots.find(p => p.id === plotId)
  return plot?.name || '未知地块'
}

function getPlanHarvestCount(planId: string): number {
  return harvestStore.getRecordsByPlanId(planId).length
}

function getPlanActualYield(planId: string): number {
  return harvestStore.getRecordsByPlanId(planId).reduce((s, h) => s + h.yield, 0)
}

function getCategoryLabel(category: InventoryCategory): string {
  return inventoryCategoryMap[category]?.label || category
}

function getCategoryIcon(category: InventoryCategory): string {
  return inventoryCategoryMap[category]?.icon || '📦'
}

const inputTableColumns = [
  { title: '类型', slotName: 'category', width: 90 },
  { title: '农资/农具', slotName: 'item', width: 240 },
  { title: '预计用量', slotName: 'quantity', width: 150 },
  { title: '', slotName: 'actions', width: 60 }
]

onMounted(async () => {
  await Promise.all([
    plotsStore.fetchPlots(),
    plantingStore.fetchPlans(),
    inventoryStore.fetchItems(),
    harvestStore.fetchRecords()
  ])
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
          <div v-if="plan.actualYield !== undefined" class="info-item">
            <span class="info-label">🌾 实际产量</span>
            <span class="info-value" :class="{ 'over-yield': plan.actualYield > plan.expectedYield }">
              {{ plan.actualYield }} 公斤
              <Tag v-if="plan.actualYield > plan.expectedYield" color="red" size="small">超产</Tag>
            </span>
          </div>
        </div>

        <div v-if="plan.plannedInputs && plan.plannedInputs.length > 0" class="planned-inputs">
          <div class="inputs-title">📋 本季投入计划</div>
          <div class="inputs-list">
            <div v-for="input in plan.plannedInputs" :key="input.inventoryId" class="input-tag-item">
              <span class="input-cat-icon">{{ getCategoryIcon(input.category) }}</span>
              <span class="input-name">{{ input.inventoryName }}</span>
              <span class="input-qty">{{ input.plannedQuantity }} {{ input.unit }}</span>
              <Tag v-if="isEquipment(input.category)" size="small" color="gray">
                <IconTool style="margin-right: 2px" />农具
              </Tag>
            </div>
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

        <div v-if="getPlanHarvestCount(plan.id) > 0" class="harvest-summary">
          <span>🌾 已采收 {{ getPlanHarvestCount(plan.id) }} 次</span>
          <span>共 {{ getPlanActualYield(plan.id) }} 公斤</span>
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
        <Empty description="暂无种植计划" />
      </div>
    </div>

    <Modal
      v-model:visible="visible"
      :title="editingPlan ? '编辑种植计划' : '新增种植计划'"
      :style="{ width: '720px' }"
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

        <Divider orientation="left">📦 本季农资投入计划</Divider>
        <div class="inputs-help-text">
          登记本地块本季预计使用的种子、化肥、农药等消耗品（采收时按产量比例自动扣减库存）和农具（仅登记使用次数）。
        </div>
        <div style="margin-bottom: 12px">
          <Space>
            <Button size="small" type="outline" @click="addPlannedInput">
              <template #icon><IconPlus /></template>
              添加消耗品
            </Button>
            <Button size="small" type="outline" @click="addEquipmentInput">
              <template #icon><IconTool /></template>
              添加农具
            </Button>
          </Space>
        </div>
        <Table
          v-if="plannedInputs.length > 0"
          :data="plannedInputs"
          :columns="inputTableColumns"
          :pagination="false"
          size="small"
        >
          <template #category="{ rowIndex }">
            <Tag size="small" :color="inventoryCategoryMap[plannedInputs[rowIndex].category]?.color">
              {{ getCategoryIcon(plannedInputs[rowIndex].category) }}
              {{ getCategoryLabel(plannedInputs[rowIndex].category) }}
            </Tag>
          </template>
          <template #item="{ rowIndex }">
            <Select
              :model-value="plannedInputs[rowIndex].inventoryId"
              placeholder="选择农资/农具"
              size="small"
              style="width: 100%"
              @change="(val: string) => onInventorySelect(rowIndex, val)"
            >
              <Select.OptGroup v-if="!isEquipment(plannedInputs[rowIndex].category)" label="消耗品">
                <Select.Option v-for="opt in consumableInventoryOptions" :key="opt.value" :value="opt.value">
                  {{ opt.label }}
                </Select.Option>
              </Select.OptGroup>
              <Select.OptGroup v-else label="农具">
                <Select.Option v-for="opt in equipmentInventoryOptions" :key="opt.value" :value="opt.value">
                  {{ opt.label }}
                </Select.Option>
              </Select.OptGroup>
            </Select>
          </template>
          <template #quantity="{ rowIndex }">
            <InputNumber
              v-model="plannedInputs[rowIndex].plannedQuantity"
              :min="0"
              size="small"
              style="width: 100%"
              :placeholder="isEquipment(plannedInputs[rowIndex].category) ? '预计使用次数' : '预计用量'"
            />
          </template>
          <template #actions="{ rowIndex }">
            <Button size="mini" type="text" status="danger" @click="removePlannedInput(rowIndex)">
              <IconDelete />
            </Button>
          </template>
        </Table>
        <div v-else class="no-inputs-hint">
          暂未登记投入计划，点击上方按钮添加
        </div>

        <Form.Item label="备注" field="remark" style="margin-top: 16px">
          <Textarea v-model="formData.remark" :rows="3" placeholder="请输入备注" />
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

    &.over-yield {
      color: @danger-color;
      font-weight: 600;
    }
  }
}

.planned-inputs {
  margin-bottom: 16px;
  padding: 12px;
  background: rgba(46, 125, 50, 0.05);
  border-radius: @radius-md;

  .inputs-title {
    font-size: 13px;
    font-weight: 600;
    color: @text-primary;
    margin-bottom: 8px;
  }

  .inputs-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .input-tag-item {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;

    .input-cat-icon {
      font-size: 14px;
    }

    .input-name {
      color: @text-primary;
      flex: 1;
    }

    .input-qty {
      color: @primary-color;
      font-weight: 600;
    }
  }
}

.progress-section {
  margin-bottom: 12px;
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

.harvest-summary {
  display: flex;
  justify-content: space-between;
  padding: 8px 12px;
  background: rgba(249, 168, 37, 0.08);
  border-radius: @radius-md;
  font-size: 13px;
  color: @text-secondary;
  margin-bottom: 12px;
}

.inputs-help-text {
  font-size: 12px;
  color: @text-secondary;
  margin-bottom: 12px;
  line-height: 1.5;
}

.no-inputs-hint {
  padding: 16px;
  text-align: center;
  color: @text-secondary;
  font-size: 13px;
  background: @bg-color;
  border-radius: @radius-md;
}

.plan-actions {
  padding-top: 16px;
  border-top: 1px solid @border-color;
  display: flex;
  justify-content: center;
}

.empty-state {
  grid-column: 1 / -1;
  padding: 40px;
}
</style>