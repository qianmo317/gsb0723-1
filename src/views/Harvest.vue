<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import {
  Message,
  Modal,
  Button,
  Tag,
  Input,
  Select,
  InputNumber,
  DatePicker,
  Form,
  Table,
  Row,
  Col,
  RangePicker,
  Textarea,
  Switch,
  Space,
  Divider,
  Alert,
  Descriptions,
  Badge,
  Tooltip
} from '@arco-design/web-vue'
import { Line, Pie } from 'vue-chartjs'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  ArcElement,
  Title,
  Tooltip as ChartTooltip,
  Legend,
  Filler
} from 'chart.js'
import { useHarvestStore } from '@/stores/harvest'
import { usePlotsStore } from '@/stores/plots'
import { usePlantingStore } from '@/stores/planting'
import { useInventoryStore } from '@/stores/inventory'
import { qualityMap } from '@/types'
import { inventoryCategoryMap, isEquipment } from '@/types/inventory'
import type { HarvestRecord, QualityLevel, EquipmentUsage } from '@/types'
import type { PlantingPlan } from '@/types/planting'
import { formatDate, formatNumber } from '@/utils/format'
import {
  computeDeductionsForPlan
} from '@/utils/harvestDeduction'

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  ArcElement,
  Title,
  ChartTooltip,
  Legend,
  Filler
)

const harvestStore = useHarvestStore()
const plotsStore = usePlotsStore()
const plantingStore = usePlantingStore()
const inventoryStore = useInventoryStore()

const modalVisible = ref(false)
const editingRecord = ref<HarvestRecord | null>(null)
const selectedCrop = ref('')
const dateRange = ref<string[]>([])
const deductionPreviewVisible = ref(false)
const previewDeductions = ref<{ name: string; category: string; quantity: number; unit: string }[]>([])

const formData = ref({
  planId: '',
  crop: '',
  plotId: '',
  yield: 0,
  unit: '公斤',
  quality: 'good' as QualityLevel,
  harvestDate: '',
  harvester: '',
  isFinal: false,
  equipmentUsage: [] as EquipmentUsage[],
  remark: ''
})

const formRef = ref()

const chartColors = ['#2E7D32', '#4FC3F7', '#F9A825', '#E53935', '#8D6E63', '#9E9E9E']

const lineChartData = computed(() => ({
  labels: harvestStore.statistics?.monthlyData.map(d => d.month) || [],
  datasets: [{
    label: '产量 (kg)',
    data: harvestStore.statistics?.monthlyData.map(d => d.yield) || [],
    borderColor: '#2E7D32',
    backgroundColor: 'rgba(46, 125, 50, 0.1)',
    fill: true,
    tension: 0.4
  }]
}))

const pieChartData = computed(() => ({
  labels: harvestStore.statistics?.cropDistribution.map(d => d.crop) || [],
  datasets: [{
    data: harvestStore.statistics?.cropDistribution.map(d => d.yield) || [],
    backgroundColor: chartColors
  }]
}))

const chartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { position: 'bottom' as const }
  }
}

const filteredRecords = computed(() => {
  let records = harvestStore.records
  if (selectedCrop.value) {
    records = records.filter(r => r.crop === selectedCrop.value)
  }
  if (dateRange.value.length === 2) {
    const [start, end] = dateRange.value
    records = records.filter(r => r.harvestDate >= start && r.harvestDate <= end)
  }
  return records.sort((a, b) => new Date(b.harvestDate).getTime() - new Date(a.harvestDate).getTime())
})

const cropOptions = computed(() => {
  const crops = [...new Set(harvestStore.records.map(r => r.crop))]
  return crops.map(crop => ({ label: crop, value: crop }))
})

const planOptions = computed(() => {
  return plantingStore.plans
    .filter(p => p.status !== 'planned')
    .map(p => ({
      value: p.id,
      label: `${p.crop} - ${getPlotName(p.plotId)} (${p.status === 'harvested' ? '已收获' : '进行中'})`
    }))
})

const selectedPlan = computed<PlantingPlan | null>(() => {
  if (!formData.value.planId) return null
  return plantingStore.getPlanById(formData.value.planId) || null
})

const qualityOptions = Object.entries(qualityMap).map(([value, { label }]) => ({
  label,
  value
}))

const tableColumns = [
  { title: '采收日期', dataIndex: 'harvestDate', slotName: 'harvestDate', width: 110 },
  { title: '作物', dataIndex: 'crop', width: 90 },
  { title: '地块', dataIndex: 'plotName', width: 100 },
  { title: '关联计划', slotName: 'planInfo', width: 120 },
  { title: '产量', dataIndex: 'yield', slotName: 'yield', width: 110 },
  { title: '品质', dataIndex: 'quality', slotName: 'quality', width: 70 },
  { title: '成本预警', slotName: 'costOverrun', width: 100 },
  { title: '农资扣减', slotName: 'deductions', width: 200 },
  { title: '采收人', dataIndex: 'harvester', width: 80 },
  { title: '操作', slotName: 'actions', width: 140 }
]

function getPlotName(plotId: string): string {
  const plot = plotsStore.plots.find(p => p.id === plotId)
  return plot?.name || '未知地块'
}

function onPlanChange(planId: string) {
  const plan = plantingStore.getPlanById(planId)
  if (plan) {
    formData.value.crop = plan.crop
    formData.value.plotId = plan.plotId
    formData.value.unit = '公斤'
    formData.value.equipmentUsage = []
  }
}

const equipmentOptions = computed(() => {
  return inventoryStore.equipmentItems.map(item => ({
    value: item.id,
    label: `${item.name} (已使用 ${item.usageCount || 0} 次)`
  }))
})

function addEquipmentUsage() {
  const firstEquip = inventoryStore.equipmentItems[0]
  if (firstEquip) {
    formData.value.equipmentUsage.push({
      inventoryId: firstEquip.id,
      inventoryName: firstEquip.name,
      usageCount: 1
    })
  } else {
    Message.warning('暂无农具，请先在库存中添加')
  }
}

function removeEquipmentUsage(index: number) {
  formData.value.equipmentUsage.splice(index, 1)
}

function onEquipmentSelect(index: number, inventoryId: string) {
  const item = inventoryStore.getItemById(inventoryId)
  if (item) {
    formData.value.equipmentUsage[index] = {
      inventoryId: item.id,
      inventoryName: item.name,
      usageCount: formData.value.equipmentUsage[index]?.usageCount || 1
    }
  }
}

const previewDeductionColumns = [
  { title: '农资名称', slotName: 'name' },
  { title: '类型', slotName: 'category', width: 80 },
  { title: '本次扣减', slotName: 'quantity', width: 120 }
]

function computePreview() {
  if (!selectedPlan.value || !formData.value.yield || formData.value.yield <= 0) {
    previewDeductions.value = []
    return
  }

  const existingHarvests = editingRecord.value
    ? harvestStore.records.filter(h => h.planId === formData.value.planId && h.id !== editingRecord.value!.id)
    : harvestStore.records.filter(h => h.planId === formData.value.planId)

  const tempRecord: HarvestRecord = {
    id: '__temp__',
    planId: formData.value.planId,
    crop: formData.value.crop,
    plotId: formData.value.plotId,
    yield: formData.value.yield,
    unit: formData.value.unit,
    quality: formData.value.quality,
    harvestDate: formData.value.harvestDate,
    harvester: formData.value.harvester,
    isFinal: formData.value.isFinal,
    deductions: [],
    equipmentUsage: formData.value.equipmentUsage,
    costOverrun: false,
    createdAt: new Date().toISOString()
  }

  const allHarvests = [...existingHarvests, tempRecord]
  const deductionMap = computeDeductionsForPlan(selectedPlan.value, allHarvests)
  const deductions = deductionMap.get('__temp__') || []

  previewDeductions.value = deductions.map(d => ({
    name: d.inventoryName || d.inventoryId,
    category: inventoryCategoryMap[d.category]?.label || d.category,
    quantity: d.quantity,
    unit: d.unit
  }))

  const totalYield = allHarvests.reduce((s, h) => s + h.yield, 0)
  if (totalYield > selectedPlan.value.expectedYield) {
    Message.warning(`注意：本次采收后总产量将超出预计产量（${totalYield}/${selectedPlan.value.expectedYield}公斤），农资消耗将按比例放大，成本偏高`)
  }

  deductionPreviewVisible.value = true
}

function openAddModal() {
  editingRecord.value = null
  formData.value = {
    planId: '',
    crop: '',
    plotId: '',
    yield: 0,
    unit: '公斤',
    quality: 'good',
    harvestDate: formatDate(new Date()),
    harvester: '',
    isFinal: false,
    equipmentUsage: [],
    remark: ''
  }
  previewDeductions.value = []
  modalVisible.value = true
}

function openEditModal(record: HarvestRecord) {
  editingRecord.value = record
  formData.value = {
    planId: record.planId || '',
    crop: record.crop,
    plotId: record.plotId,
    yield: record.yield,
    unit: record.unit,
    quality: record.quality,
    harvestDate: record.harvestDate,
    harvester: record.harvester,
    isFinal: record.isFinal || false,
    equipmentUsage: (record.equipmentUsage || []).map(eu => ({ ...eu })),
    remark: record.remark || ''
  }
  previewDeductions.value = (record.deductions || []).map(d => ({
    name: d.inventoryName || d.inventoryId,
    category: inventoryCategoryMap[d.category]?.label || d.category,
    quantity: d.quantity,
    unit: d.unit
  }))
  modalVisible.value = true
}

async function handleSubmit() {
  if (!formData.value.harvestDate || !formData.value.harvester || !formData.value.yield) {
    Message.warning('请填写采收日期、采收人和产量')
    return
  }
  if (formData.value.yield <= 0) {
    Message.warning('产量必须大于0')
    return
  }

  try {
    const submitData = {
      planId: formData.value.planId,
      crop: formData.value.crop,
      plotId: formData.value.plotId,
      plotName: getPlotName(formData.value.plotId),
      yield: formData.value.yield,
      unit: formData.value.unit,
      quality: formData.value.quality,
      harvestDate: formData.value.harvestDate,
      harvester: formData.value.harvester,
      isFinal: formData.value.isFinal,
      equipmentUsage: formData.value.equipmentUsage,
      remark: formData.value.remark
    }

    if (editingRecord.value) {
      const res = await harvestStore.updateRecord(editingRecord.value.id, submitData)
      Message.success(res.costOverrun ? '更新成功，但成本偏高，请注意控制' : '更新成功')
    } else {
      const res = await harvestStore.addRecord(submitData as Omit<HarvestRecord, 'id' | 'createdAt'>)
      if (res.costOverrun) {
        Message.warning('添加成功，但实际产量超出预计，农资消耗偏高，请注意成本控制')
      } else {
        Message.success('添加成功')
      }
    }
    modalVisible.value = false
  } catch (e: any) {
    Message.error(e?.message || '操作失败，库存可能不足或农资已过期')
  }
}

function handleDelete(record: HarvestRecord) {
  Modal.confirm({
    title: '确认删除',
    content: '删除该采收记录后，相关农资扣减将自动回滚，确定吗？',
    onOk: async () => {
      try {
        await harvestStore.deleteRecord(record.id)
        Message.success('删除成功，库存已回滚')
      } catch (e: any) {
        Message.error(e?.message || '删除失败')
      }
    }
  })
}

const costOverrunCount = computed(() => harvestStore.statistics?.costOverrunCount || 0)

onMounted(async () => {
  await Promise.all([
    plotsStore.fetchPlots(),
    plantingStore.fetchPlans(),
    inventoryStore.fetchItems(),
    harvestStore.fetchRecords(),
    harvestStore.fetchStatistics()
  ])
})
</script>

<template>
  <div class="page-container">
    <div class="page-header">
      <h2>🌾 采收记录</h2>
      <Space>
        <Badge v-if="costOverrunCount > 0" :count="costOverrunCount" :max-count="99">
          <Tag color="red" size="large">⚠️ 成本偏高 {{ costOverrunCount }} 条</Tag>
        </Badge>
        <Button type="primary" @click="openAddModal">+ 新增采收</Button>
      </Space>
    </div>

    <div class="charts-row">
      <div class="chart-card">
        <div class="chart-title">月度采收趋势</div>
        <div class="chart-container">
          <Line v-if="harvestStore.statistics" :data="lineChartData" :options="chartOptions" />
        </div>
      </div>
      <div class="chart-card">
        <div class="chart-title">作物产量分布</div>
        <div class="chart-container">
          <Pie v-if="harvestStore.statistics" :data="pieChartData" :options="chartOptions" />
        </div>
      </div>
    </div>

    <div class="filter-row">
      <Select
        v-model="selectedCrop"
        placeholder="按作物筛选"
        :options="cropOptions"
        allow-clear
        style="width: 200px"
      />
      <RangePicker v-model="dateRange" :placeholder="['开始日期', '结束日期']" />
      <Button @click="selectedCrop = ''; dateRange = []">重置</Button>
    </div>

    <div class="table-container">
      <Table :data="filteredRecords" :columns="tableColumns" :loading="harvestStore.loading" :pagination="{ pageSize: 15 }">
        <template #harvestDate="{ record }">
          {{ formatDate(record.harvestDate) }}
        </template>
        <template #planInfo="{ record }">
          <Tooltip v-if="record.planId" content="关联种植计划">
            <Tag size="small" color="arcoblue">
              {{ record.isFinal ? '末次采收' : '分次采收' }}
            </Tag>
          </Tooltip>
          <span v-else style="color: #999; font-size: 12px">未关联</span>
        </template>
        <template #yield="{ record }">
          <span :class="{ 'cost-overrun-yield': record.costOverrun }">
            {{ formatNumber(record.yield) }} {{ record.unit }}
          </span>
        </template>
        <template #quality="{ record }">
          <Tag :color="qualityMap[record.quality].color">{{ qualityMap[record.quality].label }}</Tag>
        </template>
        <template #costOverrun="{ record }">
          <Tag v-if="record.costOverrun" color="red">🔴 成本偏高</Tag>
          <Tag v-else-if="record.isFinal" color="green">✓ 完成</Tag>
          <span v-else style="color: #999; font-size: 12px">-</span>
        </template>
        <template #deductions="{ record }">
          <div v-if="record.deductions && record.deductions.length > 0" class="deduction-list">
            <Tooltip>
              <div v-for="d in record.deductions.slice(0, 3)" :key="d.inventoryId" class="deduction-item">
                {{ d.inventoryName }}: -{{ d.quantity }}{{ d.unit }}
              </div>
              <div v-if="record.deductions.length > 3" class="deduction-more">
                +{{ record.deductions.length - 3 }} 项...
              </div>
              <template #content>
                <div v-for="d in record.deductions" :key="d.inventoryId">
                  {{ d.inventoryName }}: -{{ d.quantity }}{{ d.unit }}
                </div>
                <div v-for="eu in (record.equipmentUsage || [])" :key="eu.inventoryId">
                  🔧 {{ eu.inventoryName }}: 使用{{ eu.usageCount }}次
                </div>
              </template>
            </Tooltip>
          </div>
          <span v-else style="color: #999; font-size: 12px">无扣减</span>
        </template>
        <template #actions="{ record }">
          <Space size="mini">
            <Button size="mini" type="outline" @click="openEditModal(record)">编辑</Button>
            <Button size="mini" type="outline" status="danger" @click="handleDelete(record)">删除</Button>
          </Space>
        </template>
      </Table>
    </div>

    <Modal
      v-model:visible="modalVisible"
      :title="editingRecord ? '编辑采收记录' : '新增采收记录'"
      :style="{ width: '680px' }"
      @ok="handleSubmit"
      @cancel="modalVisible = false"
    >
      <Form ref="formRef" :model="formData" layout="vertical">
        <Alert v-if="editingRecord" type="warning" style="margin-bottom: 16px">
          编辑采收记录将自动重新计算所有农资扣减，库存不足或农资过期时无法保存。
        </Alert>

        <Form.Item label="关联种植计划" required>
          <Select
            v-model="formData.planId"
            placeholder="选择种植计划（选择后自动填充作物和地块，按计划比例扣减农资）"
            :options="planOptions"
            @change="onPlanChange"
            allow-search
          />
        </Form.Item>

        <div v-if="selectedPlan" class="plan-preview">
          <Descriptions :column="2" size="small" bordered>
            <Descriptions.Item label="作物">{{ selectedPlan.crop }}</Descriptions.Item>
            <Descriptions.Item label="地块">{{ getPlotName(selectedPlan.plotId) }}</Descriptions.Item>
            <Descriptions.Item label="预计产量">{{ selectedPlan.expectedYield }} 公斤</Descriptions.Item>
            <Descriptions.Item label="计划农资">
              <span v-for="(input, idx) in selectedPlan.plannedInputs" :key="input.inventoryId">
                {{ input.inventoryName }}({{ input.plannedQuantity }}{{ input.unit }}){{ idx < selectedPlan.plannedInputs.length - 1 ? '、' : '' }}
              </span>
              <span v-if="!selectedPlan.plannedInputs || selectedPlan.plannedInputs.length === 0">未登记</span>
            </Descriptions.Item>
          </Descriptions>
        </div>

        <Row :gutter="12" style="margin-top: 16px">
          <Col :span="12">
            <Form.Item label="作物" required>
              <Input v-model="formData.crop" placeholder="作物名称" />
            </Form.Item>
          </Col>
          <Col :span="12">
            <Form.Item label="地块" required>
              <Select v-model="formData.plotId" :options="plotsStore.plots.map(p => ({ value: p.id, label: p.name }))" />
            </Form.Item>
          </Col>
        </Row>

        <Row :gutter="12">
          <Col :span="8">
            <Form.Item label="采收产量" required>
              <InputNumber v-model="formData.yield" :min="0" :precision="2" style="width: 100%" placeholder="产量" />
            </Form.Item>
          </Col>
          <Col :span="8">
            <Form.Item label="单位">
              <Input v-model="formData.unit" />
            </Form.Item>
          </Col>
          <Col :span="8">
            <Form.Item label="品质" required>
              <Select v-model="formData.quality" :options="qualityOptions" style="width: 100%" />
            </Form.Item>
          </Col>
        </Row>

        <Row :gutter="12">
          <Col :span="12">
            <Form.Item label="采收日期" required>
              <DatePicker v-model="formData.harvestDate" style="width: 100%" />
            </Form.Item>
          </Col>
          <Col :span="12">
            <Form.Item label="采收人" required>
              <Input v-model="formData.harvester" placeholder="采收人" />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item>
          <Space>
            <Switch v-model="formData.isFinal" />
            <span>末次采收（收完后将剩余计划农资全部扣完）</span>
          </Space>
        </Form.Item>

        <Divider orientation="left">🔧 农具使用登记</Divider>
        <div class="equipment-help">农具只登记使用次数，不扣减数量。</div>
        <div style="margin-bottom: 8px">
          <Button size="small" type="outline" @click="addEquipmentUsage">+ 添加农具使用</Button>
        </div>
        <div v-if="formData.equipmentUsage.length > 0" class="equipment-list">
          <div v-for="(eu, idx) in formData.equipmentUsage" :key="idx" class="equipment-row">
            <Select
              :model-value="eu.inventoryId"
              size="small"
              style="width: 240px"
              :options="equipmentOptions"
              @change="(val: string) => onEquipmentSelect(idx, val)"
            />
            <InputNumber
              v-model="formData.equipmentUsage[idx].usageCount"
              :min="1"
              size="small"
              style="width: 120px"
              placeholder="使用次数"
            />
            <Button size="mini" type="text" status="danger" @click="removeEquipmentUsage(idx)">删除</Button>
          </div>
        </div>

        <Divider orientation="left">📊 农资扣减预览</Divider>
        <div style="margin-bottom: 8px">
          <Button size="small" type="outline" @click="computePreview">
            计算扣减预览
          </Button>
        </div>
        <div v-if="previewDeductions.length > 0" class="preview-table-wrap">
          <Table
            :data="previewDeductions"
            :columns="previewDeductionColumns"
            :pagination="false"
            size="small"
          >
            <template #name="{ rowIndex }">
              {{ previewDeductions[rowIndex].name }}
            </template>
            <template #category="{ rowIndex }">
              <Tag size="small">{{ previewDeductions[rowIndex].category }}</Tag>
            </template>
            <template #quantity="{ rowIndex }">
              <span style="color: #E53935; font-weight: 600">
                -{{ previewDeductions[rowIndex].quantity }} {{ previewDeductions[rowIndex].unit }}
              </span>
            </template>
          </Table>
        </div>
        <Alert v-else type="info" style="margin-bottom: 8px">
          填写产量后点击「计算扣减预览」查看本次将扣减的农资数量
        </Alert>

        <Form.Item label="备注" style="margin-top: 16px">
          <Textarea v-model="formData.remark" :rows="2" placeholder="备注" />
        </Form.Item>
      </Form>
    </Modal>
  </div>
</template>

<script lang="ts">
export default { name: 'HarvestView' }
</script>

<style scoped lang="less">
@import '@/assets/styles/theme.less';

.charts-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
  margin-bottom: 24px;
}

.chart-card {
  background: @bg-card;
  border-radius: @radius-lg;
  padding: 20px;
  box-shadow: @shadow-sm;
}

.chart-title {
  font-size: 16px;
  font-weight: 600;
  color: @text-primary;
  margin-bottom: 16px;
}

.chart-container {
  height: 280px;
}

.filter-row {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
  flex-wrap: wrap;
  align-items: center;
}

:deep(.arco-table-th) {
  background: @bg-color;
}

.cost-overrun-yield {
  color: #E53935;
  font-weight: 600;
}

.deduction-list {
  font-size: 12px;
  line-height: 1.6;

  .deduction-item {
    color: @text-secondary;
  }

  .deduction-more {
    color: @primary-color;
    cursor: pointer;
  }
}

.plan-preview {
  margin-bottom: 8px;
  padding: 12px;
  background: rgba(46, 125, 50, 0.05);
  border-radius: @radius-md;
}

.equipment-help {
  font-size: 12px;
  color: @text-secondary;
  margin-bottom: 8px;
}

.equipment-list {
  .equipment-row {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-bottom: 8px;
  }
}

.preview-table-wrap {
  margin-bottom: 8px;
  border: 1px solid @border-color;
  border-radius: @radius-md;
  overflow: hidden;
}

@media (max-width: 1024px) {
  .charts-row {
    grid-template-columns: 1fr;
  }
}
</style>