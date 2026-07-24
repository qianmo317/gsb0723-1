<script setup lang="ts">
import { ref, reactive, onMounted, computed, watch } from 'vue'
import type { HarvestRecord, PlantingPlan, ValidationError, HarvestDeduction, ToolUsage } from '@/types'
import { useHarvestStore } from '@/stores/harvest'
import { usePlantingStore } from '@/stores/planting'
import { useInventoryStore } from '@/stores/inventory'
import { usePlotsStore } from '@/stores/plots'
import { inventoryCategoryMap, isToolCategory } from '@/types/inventory'
import { qualityGradeMap } from '@/types/harvest'
import { plantingStatusMap } from '@/types/planting'
import { formatDate } from '@/utils/format'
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
  Card,
  Textarea,
  Table,
  Alert,
  Divider,
  Badge,
  Progress,
  Statistic,
  Descriptions
} from '@arco-design/web-vue'
import {
  IconEdit,
  IconDelete,
  IconPlus,
  IconCheck,
  IconExclamationCircle,
  IconClose,
  IconInfoCircle
} from '@arco-design/web-vue/es/icon'

const harvestStore = useHarvestStore()
const plantingStore = usePlantingStore()
const inventoryStore = useInventoryStore()
const plotsStore = usePlotsStore()

const visible = ref(false)
const editingRecord = ref<HarvestRecord | null>(null)
const selectedPlan = ref<PlantingPlan | null>(null)
const validationErrors = ref<ValidationError[]>([])
const previewDeductions = ref<HarvestDeduction[]>([])
const autoLastHarvest = ref(false)
const isPreviewMode = ref(false)

const formData = reactive({
  plotId: '',
  planId: '',
  harvestDate: '',
  yield: 0,
  qualityGrade: '' as '' | 'A' | 'B' | 'C',
  unitPrice: 0,
  unit: '公斤',
  isLastHarvest: false,
  remark: '',
  toolUsages: [] as ToolUsage[]
})

const formRef = ref()

const harvestablePlans = computed(() =>
  plantingStore.plans.filter(p =>
    !p.isFullyHarvested &&
    (p.status === 'growing' || p.status === 'harvesting') &&
    p.materials.length > 0
  )
)

const planToolOptions = computed(() => {
  if (!selectedPlan.value) return []
  return selectedPlan.value.materials
    .filter(m => m.category === 'tool')
    .map(m => ({ value: m.inventoryId, label: `🔧 ${m.inventoryName}` }))
})

const recordColumns = [
  { title: '日期', dataIndex: 'harvestDate', width: 120 },
  { title: '作物', slotName: 'crop', width: 140 },
  { title: '地块', slotName: 'plot', width: 100 },
  { title: '产量', slotName: 'yield', width: 120 },
  { title: '品质', slotName: 'quality', width: 80 },
  { title: '扣减比例', slotName: 'ratio', width: 100 },
  { title: '农资扣减', slotName: 'deductions', width: 200 },
  { title: '农具使用', slotName: 'tools', width: 120 },
  { title: '状态', slotName: 'status', width: 100 },
  { title: '操作', slotName: 'actions', width: 140, fixed: 'right' as const }
]

const totalHarvest = computed(() =>
  harvestStore.records.reduce((sum, r) => sum + r.yield, 0)
)

const totalRevenue = computed(() =>
  harvestStore.records.reduce((sum, r) => sum + r.yield * r.unitPrice, 0)
)

const overProducingPlans = computed(() =>
  harvestStore.records.filter(r => r.isOverProducing).length
)

function handleAdd() {
  editingRecord.value = null
  selectedPlan.value = null
  validationErrors.value = []
  previewDeductions.value = []
  autoLastHarvest.value = false
  isPreviewMode.value = false
  Object.assign(formData, {
    plotId: '',
    planId: '',
    harvestDate: formatDate(new Date()),
    yield: 0,
    qualityGrade: 'A',
    unitPrice: 0,
    unit: '公斤',
    isLastHarvest: false,
    remark: '',
    toolUsages: []
  })
  visible.value = true
}

function handleEdit(record: HarvestRecord) {
  editingRecord.value = record
  const plan = plantingStore.plans.find(p => p.id === record.planId)
  selectedPlan.value = plan || null
  validationErrors.value = []
  previewDeductions.value = []
  autoLastHarvest.value = false
  isPreviewMode.value = false
  Object.assign(formData, {
    plotId: record.plotId,
    planId: record.planId,
    harvestDate: record.harvestDate,
    yield: record.yield,
    qualityGrade: record.qualityGrade,
    unitPrice: record.unitPrice,
    unit: record.unit,
    isLastHarvest: record.isLastHarvest,
    remark: record.remark || '',
    toolUsages: [...record.toolUsages]
  })
  visible.value = true
}

watch(() => formData.planId, (planId) => {
  if (planId) {
    const plan = plantingStore.plans.find(p => p.id === planId)
    selectedPlan.value = plan || null
    if (plan) {
      formData.plotId = plan.plotId
      formData.toolUsages = plan.materials
        .filter(m => m.category === 'tool')
        .map(m => ({ inventoryId: m.inventoryId, inventoryName: m.inventoryName, usageCount: 0 }))
    }
  } else {
    selectedPlan.value = null
  }
})

async function handlePreview() {
  if (!selectedPlan.value || formData.yield <= 0) {
    Message.warning('请选择种植计划并输入采收产量')
    return
  }
  try {
    autoLastHarvest.value = false
    validationErrors.value = await harvestStore.validateHarvest({
      planId: formData.planId,
      harvestDate: formData.harvestDate,
      yield: formData.yield,
      isLastHarvest: formData.isLastHarvest,
      toolUsages: formData.toolUsages.filter(t => t.usageCount > 0),
      editRecordId: editingRecord.value?.id
    })
    isPreviewMode.value = true

    if (validationErrors.value.length > 0) {
      Message.warning(`发现 ${validationErrors.value.length} 个问题，请先修正后再确认采收`)
    } else {
      const { calculateDeductions, previewEditDeductions } = await import('@/services/harvestService')
      let result
      if (editingRecord.value) {
        result = previewEditDeductions(
          editingRecord.value,
          selectedPlan.value,
          formData.yield,
          formData.isLastHarvest,
          inventoryStore.items,
          harvestStore.records
        )
      } else {
        const existingTotalYield = selectedPlan.value.actualYield
        result = calculateDeductions(
          selectedPlan.value,
          formData.yield,
          existingTotalYield,
          formData.isLastHarvest,
          inventoryStore.items
        )
      }
      previewDeductions.value = result.deductions
      autoLastHarvest.value = result.effectiveIsLastHarvest && !formData.isLastHarvest
    }
  } catch (e: any) {
    Message.error(e.message || '校验失败')
  }
}

async function handleSubmit() {
  if (validationErrors.value.length > 0) {
    Message.error('存在校验错误，无法确认采收')
    return
  }
  try {
    const data = {
      planId: formData.planId,
      plotId: formData.plotId,
      plotName: plotsStore.plots.find(p => p.id === formData.plotId)?.name || '',
      variety: selectedPlan.value?.variety || '',
      crop: selectedPlan.value?.crop || '',
      harvestDate: formData.harvestDate,
      yield: formData.yield,
      qualityGrade: formData.qualityGrade,
      unitPrice: formData.unitPrice,
      unit: formData.unit,
      isLastHarvest: formData.isLastHarvest,
      remark: formData.remark,
      toolUsages: formData.toolUsages.filter(t => t.usageCount > 0)
    }

    if (editingRecord.value) {
      await harvestStore.updateRecord(editingRecord.value.id, data as any)
      Message.success('更新成功')
    } else {
      await harvestStore.addRecord(data as any)
      Message.success('采收记录创建成功，库存已自动扣减')
    }
    visible.value = false
    await Promise.all([
      plantingStore.fetchPlans(),
      inventoryStore.fetchItems(),
      harvestStore.fetchRecords()
    ])
  } catch (e: any) {
    Message.error(e.message || '操作失败')
  }
}

async function handleDelete(id: string) {
  try {
    await harvestStore.deleteRecord(id)
    Message.success('删除成功，库存扣减已回滚')
    await Promise.all([
      plantingStore.fetchPlans(),
      inventoryStore.fetchItems(),
      harvestStore.fetchRecords()
    ])
  } catch (e: any) {
    Message.error(e.message || '删除失败')
  }
}

function getPlanCrop(record: HarvestRecord): string {
  const plan = plantingStore.plans.find(p => p.id === record.planId)
  return plan ? `${plan.crop} / ${plan.variety}` : record.crop || '未知'
}

function getPlotName(record: HarvestRecord): string {
  return plotsStore.plots.find(p => p.id === record.plotId)?.name || record.plotName || '未知'
}

function getErrorTypeIcon(type: string): string {
  switch (type) {
    case 'expired': return '⏰'
    case 'insufficient_stock': return '📦'
    case 'no_plan': return '❓'
    case 'already_completed': return '✅'
    default: return '⚠️'
  }
}

function getErrorTypeColor(type: string): string {
  switch (type) {
    case 'expired': return 'orange'
    case 'insufficient_stock': return 'red'
    case 'already_completed': return 'blue'
    default: return 'red'
  }
}

onMounted(async () => {
  await Promise.all([
    plotsStore.fetchPlots(),
    inventoryStore.fetchItems(),
    plantingStore.fetchPlans(),
    harvestStore.fetchRecords()
  ])
})
</script>

<template>
  <div class="page-container">
    <div class="page-header">
      <h2>🧺 采收管理</h2>
      <Button type="primary" @click="handleAdd">
        <template #icon><IconPlus /></template>
        采收登记
      </Button>
    </div>

    <div class="stats-row">
      <Card class="stat-card">
        <Statistic title="累计采收总量" :value="totalHarvest" suffix="公斤" />
      </Card>
      <Card class="stat-card">
        <Statistic title="累计收益" :value="totalRevenue" prefix="¥" :precision="2" />
      </Card>
      <Card class="stat-card">
        <Statistic title="采收记录" :value="harvestStore.records.length" suffix="次" />
      </Card>
      <Card class="stat-card">
        <Statistic title="超产记录" :value="overProducingPlans" suffix="次">
          <template #suffix>
            <span :style="{ color: overProducingPlans > 0 ? '#E53935' : undefined }">次</span>
          </template>
        </Statistic>
      </Card>
    </div>

    <Card>
      <Table
        :data="harvestStore.records"
        :columns="recordColumns"
        :pagination="{ pageSize: 10 }"
        :loading="harvestStore.loading"
        :bordered="{ cell: true }"
        :row-class-name="(record: HarvestRecord) => record.isOverProducing ? 'row-over-producing' : ''"
      >
        <template #crop="{ record }">
          <div>
            <div class="crop-name">{{ getPlanCrop(record) }}</div>
            <div class="record-id">#{{ record.id.slice(0, 8) }}</div>
          </div>
        </template>
        <template #plot="{ record }">{{ getPlotName(record) }}</template>
        <template #yield="{ record }">
          <div :class="{ 'text-danger': record.isOverProducing }">
            <strong>{{ record.yield }}</strong> {{ record.unit }}
          </div>
        </template>
        <template #quality="{ record }">
          <Tag :color="qualityGradeMap[record.qualityGrade].color" size="small">
            {{ qualityGradeMap[record.qualityGrade].label }}
          </Tag>
        </template>
        <template #ratio="{ record }">
          <span :class="{ 'text-danger': record.isOverProducing }">
            {{ (record.ratio * 100).toFixed(1) }}%
          </span>
        </template>
        <template #deductions="{ record }">
          <div class="deduction-cell">
            <div v-for="d in record.deductions" :key="d.inventoryId" class="deduction-item">
              <span>{{ inventoryCategoryMap[d.category]?.icon }} {{ d.inventoryName }}</span>
              <span :class="{ 'over-deduct': d.ratio > 1 }">-{{ d.deductedQuantity }}{{ d.unit }}</span>
            </div>
            <span v-if="record.deductions.length === 0" class="text-muted">无</span>
          </div>
        </template>
        <template #tools="{ record }">
          <div v-if="record.toolUsages.length > 0" class="tool-cell">
            <div v-for="t in record.toolUsages" :key="t.inventoryId" class="tool-item">
              🔧 {{ t.inventoryName }} × {{ t.usageCount }}
            </div>
          </div>
          <span v-else class="text-muted">-</span>
        </template>
        <template #status="{ record }">
          <Tag v-if="record.isOverProducing" color="red" size="small">⚠️ 超产</Tag>
          <Tag v-else-if="record.isLastHarvest" color="green" size="small">✅ 完结</Tag>
          <Tag v-else color="blue" size="small">分次采收</Tag>
        </template>
        <template #actions="{ record }">
          <Space size="mini">
            <Button size="mini" type="text" @click="handleEdit(record)">
              <IconEdit />
            </Button>
            <Popconfirm title="确定删除？库存扣减将回滚" @ok="handleDelete(record.id)">
              <Button size="mini" type="text" status="danger">
                <IconDelete />
              </Button>
            </Popconfirm>
          </Space>
        </template>
      </Table>
    </Card>

    <Modal
      v-model:visible="visible"
      :title="editingRecord ? '编辑采收记录' : '采收登记'"
      width="720px"
      :ok-text="isPreviewMode ? '确认采收' : '下一步：校验扣减'"
      :ok-button-props="{ status: isPreviewMode && validationErrors.length > 0 ? 'danger' : 'normal' }"
      @ok="isPreviewMode ? handleSubmit() : handlePreview()"
      @cancel="visible = false"
    >
      <Form ref="formRef" :model="formData" layout="vertical">
        <Form.Item label="选择种植计划" field="planId" :rules="[{ required: true, message: '请选择种植计划' }]">
          <Select v-model="formData.planId" placeholder="选择要采收的种植计划" :disabled="!!editingRecord">
            <Select.Option v-for="plan in harvestablePlans" :key="plan.id" :value="plan.id">
              {{ plan.crop }} / {{ plan.variety }} ({{ plotsStore.plots.find(p => p.id === plan.plotId)?.name }})
              - 已收{{ plan.actualYield }}/{{ plan.expectedYield }}公斤
              <span v-if="plan.isFullyHarvested">[已完结]</span>
            </Select.Option>
          </Select>
        </Form.Item>

        <div v-if="selectedPlan" class="plan-preview">
          <Alert type="info" :style="{ marginBottom: '12px' }">
            <template #icon><IconInfoCircle /></template>
            <div><strong>{{ selectedPlan.crop }} / {{ selectedPlan.variety }}</strong></div>
            <div>预计产量：{{ selectedPlan.expectedYield }} 公斤 | 已采收：{{ selectedPlan.actualYield }} 公斤 ({{ selectedPlan.harvestCount }}次)</div>
            <div>剩余预计：{{ Math.max(0, selectedPlan.expectedYield - selectedPlan.actualYield) }} 公斤</div>
          </Alert>
        </div>

        <div style="display: flex; gap: 16px">
          <Form.Item label="采收日期" field="harvestDate" style="flex: 1" :rules="[{ required: true, message: '请选择采收日期' }]">
            <DatePicker v-model="formData.harvestDate" style="width: 100%" />
          </Form.Item>
          <Form.Item label="本次产量（公斤）" field="yield" style="flex: 1" :rules="[{ required: true, message: '请输入产量' }, { type: 'number', min: 0.01, message: '产量必须大于0' }]">
            <InputNumber v-model="formData.yield" :min="0.01" :precision="2" style="width: 100%" />
          </Form.Item>
        </div>
        <div style="display: flex; gap: 16px">
          <Form.Item label="品质等级" field="qualityGrade" style="flex: 1" :rules="[{ required: true, message: '请选择品质' }]">
            <Select v-model="formData.qualityGrade">
              <Select.Option v-for="(info, key) in qualityGradeMap" :key="key" :value="key">{{ info.label }}</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item label="单价（元/公斤）" field="unitPrice" style="flex: 1" :rules="[{ required: true, message: '请输入单价' }]">
            <InputNumber v-model="formData.unitPrice" :min="0" :precision="2" style="width: 100%" />
          </Form.Item>
        </div>

        <Form.Item label="是否最后一次采收">
          <label style="display: flex; align-items: center; gap: 8px; cursor: pointer">
            <input type="checkbox" v-model="formData.isLastHarvest" />
            <span>勾选后将扣减所有剩余预算。若本次采收后累计产量已达预计产量，系统会自动按末次采收处理</span>
          </label>
        </Form.Item>

        <div v-if="selectedPlan && planToolOptions.length > 0" class="tools-section">
          <div class="tools-title">🔧 农具使用登记（仅计次数，不扣库存）</div>
          <div v-for="(tu, idx) in formData.toolUsages" :key="tu.inventoryId" class="tool-row">
            <span class="tool-name">🔧 {{ tu.inventoryName }}</span>
            <InputNumber v-model="tu.usageCount" :min="0" placeholder="使用次数" size="small" style="width: 120px" />
          </div>
        </div>

        <Form.Item label="备注" field="remark">
          <Textarea v-model="formData.remark" :rows="2" placeholder="采收备注信息" />
        </Form.Item>

        <div v-if="isPreviewMode" class="preview-section">
          <Divider>扣减预览</Divider>

          <div v-if="validationErrors.length > 0" class="validation-errors">
            <Alert type="error" :style="{ marginBottom: '12px' }">
              <template #icon><IconExclamationCircle /></template>
              <strong>无法确认采收，请修正以下问题：</strong>
            </Alert>
            <div v-for="(err, idx) in validationErrors" :key="idx" class="error-item">
              <Tag :color="getErrorTypeColor(err.type)" size="small">{{ getErrorTypeIcon(err.type) }}</Tag>
              <span>{{ err.message }}</span>
            </div>
          </div>

          <div v-else-if="previewDeductions.length > 0" class="deduction-preview">
            <Alert type="success" :style="{ marginBottom: '12px' }">
              <template #icon><IconCheck /></template>
              校验通过，以下消耗品将按比例自动扣减库存：
            </Alert>
            <Table
              :data="previewDeductions"
              :pagination="false"
              :bordered="{ cell: true }"
              size="small"
            >
              <template #columns>
                <Table.Column title="农资" data-index="inventoryName" />
                <Table.Column title="类型" data-index="category">
                  <template #cell="{ record }">
                    {{ inventoryCategoryMap[record.category]?.icon }} {{ inventoryCategoryMap[record.category]?.label }}
                  </template>
                </Table.Column>
                <Table.Column title="扣减数量" data-index="deductedQuantity">
                  <template #cell="{ record }">
                    <span :class="{ 'text-danger': record.ratio > 1 }">
                      -{{ record.deductedQuantity }} {{ record.unit }}
                    </span>
                  </template>
                </Table.Column>
                <Table.Column title="扣减比例" data-index="ratio">
                  <template #cell="{ record }">
                    {{ (record.ratio * 100).toFixed(1) }}%
                  </template>
                </Table.Column>
              </template>
            </Table>

            <div v-if="formData.toolUsages.filter(t => t.usageCount > 0).length > 0" style="margin-top: 12px">
              <Alert type="info">
                🔧 农具使用：{{ formData.toolUsages.filter(t => t.usageCount > 0).map(t => `${t.inventoryName}×${t.usageCount}次`).join('、') }}
              </Alert>
            </div>

            <div v-if="autoLastHarvest" style="margin-top: 8px">
              <Alert type="warning">
                ⚠️ 本次采收后累计产量将达到/超过预计产量，系统将自动按末次采收逻辑扣减所有剩余预算（超产部分按比例额外扣减）。
              </Alert>
            </div>

            <div v-if="formData.isLastHarvest && !autoLastHarvest" style="margin-top: 8px">
              <Alert type="warning">
                本次标记为最后一次采收，将扣减所有剩余预算。
              </Alert>
            </div>
          </div>

          <div v-else class="text-center text-muted">
            点击「校验扣减」预览扣减明细
          </div>
        </div>
      </Form>
    </Modal>
  </div>
</template>

<script lang="ts">
export default { name: 'HarvestView' }
</script>

<style scoped lang="less">
@import '@/assets/styles/theme.less';

.stats-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
  margin-bottom: 24px;
}

.stat-card { text-align: center; }

.crop-name { font-weight: 500; font-size: 14px; }
.record-id { font-size: 12px; color: @text-disabled; }

.deduction-cell {
  .deduction-item {
    display: flex;
    justify-content: space-between;
    font-size: 12px;
    padding: 2px 0;
    .over-deduct { color: @danger-color; font-weight: 600; }
  }
}

.tool-cell {
  .tool-item { font-size: 12px; padding: 2px 0; color: @text-secondary; }
}

.text-danger { color: @danger-color !important; font-weight: 600; }
.text-muted { color: @text-disabled; font-size: 13px; }

:deep(.row-over-producing) { background: rgba(229, 57, 53, 0.05); }

.plan-preview { margin-bottom: 16px; }

.tools-section {
  margin-bottom: 16px;
  padding: 12px;
  background: rgba(46, 125, 50, 0.03);
  border-radius: @radius-md;
  .tools-title { font-size: 14px; font-weight: 600; margin-bottom: 10px; }
  .tool-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 0;
    .tool-name { font-size: 13px; }
  }
}

.preview-section { margin-top: 8px; }

.validation-errors {
  .error-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 0;
    font-size: 13px;
    color: @danger-color;
  }
}

.deduction-preview {
  :deep(.arco-table) { font-size: 13px; }
}
</style>
