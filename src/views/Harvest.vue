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
  Checkbox,
  Alert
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
  Tooltip,
  Legend,
  Filler
} from 'chart.js'
import { useHarvestStore } from '@/stores/harvest'
import { usePlotsStore } from '@/stores/plots'
import { usePlantingStore } from '@/stores/planting'
import { useInventoryStore } from '@/stores/inventory'
import { qualityMap } from '@/types'
import type { HarvestRecord, QualityLevel, PlantingPlan } from '@/types'
import { computeHarvest } from '@/services/harvestFlow'
import { formatDate, formatNumber } from '@/utils/format'

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  ArcElement,
  Title,
  Tooltip,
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
const submitting = ref(false)

const formData = ref({
  planId: '',
  crop: '',
  plotId: '',
  yield: 0,
  unit: 'kg',
  quality: 'good' as QualityLevel,
  harvestDate: '',
  harvester: '',
  remark: '',
  isFinal: false
})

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

const plotOptions = computed(() =>
  plotsStore.plots.map(p => ({ label: p.name, value: p.id }))
)

// 可关联的种植计划：排除已收尾结算的
const planOptions = computed(() =>
  plantingStore.plans
    .filter(p => !p.materialsSettled)
    .map(p => ({
      label: `${p.crop} · ${p.plotName || p.plotId}（预计 ${p.expectedYield}kg）`,
      value: p.id
    }))
)

const selectedPlan = computed<PlantingPlan | undefined>(() =>
  plantingStore.plans.find(p => p.id === formData.value.planId)
)

// 扣减预览：与后端 computeHarvest 共用同一算法
const preview = computed(() => {
  const plan = selectedPlan.value
  return computeHarvest({
    materials: plan?.materials ?? [],
    inventories: inventoryStore.items,
    thisYield: formData.value.yield,
    expectedYield: plan?.expectedYield ?? 0,
    harvestDate: formData.value.harvestDate,
    isFinal: formData.value.isFinal
  })
})

const qualityOptions = Object.entries(qualityMap).map(([value, { label }]) => ({
  label,
  value
}))

const tableColumns = [
  { title: '采收日期', dataIndex: 'harvestDate', slotName: 'harvestDate' },
  { title: '作物', dataIndex: 'crop' },
  { title: '地块', dataIndex: 'plotName' },
  { title: '产量', dataIndex: 'yield', slotName: 'yield' },
  { title: '品质', dataIndex: 'quality', slotName: 'quality' },
  { title: '成本', dataIndex: 'costOverrun', slotName: 'cost' },
  { title: '采收人', dataIndex: 'harvester' },
  { title: '操作', slotName: 'actions', width: 180 }
]

const previewColumns = [
  { title: '农资', dataIndex: 'inventoryName' },
  { title: '计划用量', dataIndex: 'plannedQty', slotName: 'plannedQty' },
  { title: '已扣', dataIndex: 'alreadyDeducted', slotName: 'alreadyDeducted' },
  { title: '本次扣减', dataIndex: 'thisDeduct', slotName: 'thisDeduct' },
  { title: '当前库存', dataIndex: 'currentStock', slotName: 'currentStock' },
  { title: '扣后库存', dataIndex: 'afterStock', slotName: 'afterStock' }
]

// 当选择计划时自动带出作物、地块
function onPlanChange(planId: string | number | boolean | Record<string, any> | (string | number | boolean | Record<string, any>)[] | undefined) {
  const plan = plantingStore.plans.find(p => p.id === planId)
  if (plan) {
    formData.value.crop = plan.crop
    formData.value.plotId = plan.plotId
  }
}

function openAddModal() {
  editingRecord.value = null
  formData.value = {
    planId: '',
    crop: '',
    plotId: '',
    yield: 0,
    unit: 'kg',
    quality: 'good',
    harvestDate: formatDate(new Date()),
    harvester: '',
    remark: '',
    isFinal: false
  }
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
    remark: record.remark || '',
    isFinal: record.isFinal || false
  }
  modalVisible.value = true
}

async function handleSubmit() {
  if (!formData.value.crop || !formData.value.plotId || !formData.value.harvestDate || !formData.value.harvester) {
    Message.warning('请填写必填项')
    return
  }
  // 关联计划时先做本地整笔校验，库存不足/过期直接拦截，不发请求
  if (formData.value.planId && !preview.value.ok) {
    Message.error('库存不足或农资已过期，无法确认采收，请先处理下方标红项')
    return
  }
  const plot = plotsStore.plots.find(p => p.id === formData.value.plotId)
  const payload = { ...formData.value, plotName: plot?.name }
  submitting.value = true
  try {
    if (editingRecord.value) {
      const res = await harvestStore.updateRecord(editingRecord.value.id, payload)
      if (!res.ok) {
        showFailures(res.failures)
        return
      }
      Message.success('更新成功')
    } else {
      const res = await harvestStore.confirmHarvest(payload)
      if (!res.ok) {
        showFailures(res.failures)
        return
      }
      Message.success('采收确认成功')
    }
    modalVisible.value = false
    await harvestStore.fetchStatistics()
  } catch (e) {
    Message.error('操作失败')
  } finally {
    submitting.value = false
  }
}

function showFailures(failures?: { inventoryName: string; detail: string }[]) {
  const text = (failures ?? []).map(f => `${f.inventoryName}：${f.detail}`).join('；')
  Message.error(`无法确认采收 —— ${text || '库存不足或农资已过期'}`)
}

function handleDelete(record: HarvestRecord) {
  Modal.confirm({
    title: '确认删除',
    content: `删除后将回滚本次采收对库存与计划的所有联动扣减，确定继续吗？`,
    onOk: async () => {
      try {
        await harvestStore.deleteRecord(record.id)
        Message.success('删除成功，联动数据已回滚')
        await harvestStore.fetchStatistics()
      } catch (e) {
        Message.error('删除失败')
      }
    }
  })
}

onMounted(async () => {
  await Promise.all([
    harvestStore.fetchRecords(),
    harvestStore.fetchStatistics(),
    plotsStore.fetchPlots(),
    plantingStore.fetchPlans(),
    inventoryStore.fetchItems()
  ])
})
</script>

<template>
  <div class="page-container">
    <div class="page-header">
      <h2>采收记录</h2>
      <Button type="primary" @click="openAddModal">+ 新增记录</Button>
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
      <Table :data="filteredRecords" :columns="tableColumns" :loading="harvestStore.loading">
        <template #harvestDate="{ record }">
          {{ formatDate(record.harvestDate) }}
        </template>
        <template #yield="{ record }">
          {{ formatNumber(record.yield) }} {{ record.unit }}
        </template>
        <template #quality="{ record }">
          <Tag :color="qualityMap[record.quality].color">{{ qualityMap[record.quality].label }}</Tag>
        </template>
        <template #cost="{ record }">
          <Tag v-if="record.costOverrun" color="#E53935">成本偏高</Tag>
          <span v-else class="cost-normal">正常</span>
        </template>
        <template #actions="{ record }">
          <Button size="small" type="outline" style="margin-right: 8px" @click="openEditModal(record)">编辑</Button>
          <Button size="small" type="outline" status="danger" @click="handleDelete(record)">删除</Button>
        </template>
      </Table>
    </div>

    <Modal
      v-model:visible="modalVisible"
      :title="editingRecord ? '编辑记录' : '确认采收'"
      :ok-text="editingRecord ? '保存' : '确认采收'"
      :ok-loading="submitting"
      :ok-button-props="{ disabled: !!formData.planId && !preview.ok }"
      width="720px"
      @ok="handleSubmit"
    >
      <Form :model="formData" layout="vertical">
        <Form.Item label="关联种植计划">
          <Select
            v-model="formData.planId"
            :options="planOptions"
            placeholder="不关联计划则仅登记产量，不联动扣减库存"
            allow-clear
            @change="onPlanChange"
          />
        </Form.Item>
        <Form.Item label="作物" required>
          <Input v-model="formData.crop" placeholder="请输入作物名称" />
        </Form.Item>
        <Row :gutter="12">
          <Col :span="12">
            <Form.Item label="地块" required>
              <Select v-model="formData.plotId" :options="plotOptions" placeholder="请选择地块" />
            </Form.Item>
          </Col>
          <Col :span="12">
            <Form.Item label="品质" required>
              <Select v-model="formData.quality" :options="qualityOptions" />
            </Form.Item>
          </Col>
        </Row>
        <Row :gutter="12">
          <Col :span="12">
            <Form.Item label="产量">
              <InputNumber v-model="formData.yield" :min="0" style="width: 100%" />
            </Form.Item>
          </Col>
          <Col :span="12">
            <Form.Item label="单位">
              <Input v-model="formData.unit" placeholder="如: kg, 吨" />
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
              <Input v-model="formData.harvester" placeholder="请输入采收人" />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item label="备注">
          <Textarea v-model="formData.remark" :rows="2" />
        </Form.Item>

        <template v-if="formData.planId">
          <Form.Item>
            <Checkbox v-model="formData.isFinal">
              本次为最后一次收（勾选后将把清单剩余未扣量一次性扣完，并把计划置为已收获）
            </Checkbox>
          </Form.Item>

          <div v-if="selectedPlan" class="preview-section">
            <div class="preview-header">
              <span>农资扣减预览</span>
              <Tag v-if="preview.ratio" :color="preview.costOverrun ? '#E53935' : '#2E7D32'">
                产量比例 {{ (preview.ratio * 100).toFixed(1) }}%
              </Tag>
              <Tag v-if="preview.costOverrun" color="#E53935">成本偏高</Tag>
            </div>

            <Alert
              v-if="!preview.ok"
              type="error"
              style="margin-bottom: 12px"
            >
              以下农资库存不足或已过期，无法确认采收：
              <div v-for="f in preview.failures" :key="f.inventoryId">· {{ f.inventoryName }}：{{ f.detail }}</div>
            </Alert>

            <Table
              v-if="preview.items.length"
              :data="preview.items"
              :columns="previewColumns"
              :pagination="false"
              size="small"
              row-key="inventoryId"
            >
              <template #plannedQty="{ record }">{{ formatNumber(record.plannedQty) }}</template>
              <template #alreadyDeducted="{ record }">{{ formatNumber(record.alreadyDeducted) }}</template>
              <template #thisDeduct="{ record }">
                <span :class="{ 'text-danger': record.alreadyDeducted + record.thisDeduct > record.plannedQty }">
                  {{ formatNumber(record.thisDeduct) }}
                </span>
              </template>
              <template #currentStock="{ record }">{{ formatNumber(record.currentStock) }}</template>
              <template #afterStock="{ record }">
                <span :class="{ 'text-danger': record.insufficient || record.expired }">
                  {{ formatNumber(record.afterStock) }}
                  <Tag v-if="record.expired" size="small" color="#E53935">已过期</Tag>
                  <Tag v-else-if="record.insufficient" size="small" color="#E53935">库存不足</Tag>
                </span>
              </template>
            </Table>
            <div v-else class="preview-empty">该计划无可消耗农资，或未登记用量清单。</div>

            <div v-if="preview.toolUses.length" class="tool-uses">
              <span class="tool-uses-label">🔧 农具使用登记（仅记次数，不扣库存）：</span>
              <Tag v-for="t in preview.toolUses" :key="t.inventoryId" style="margin: 2px">
                {{ t.inventoryName }} × {{ t.uses }} 次
              </Tag>
            </div>
          </div>
        </template>
      </Form>
    </Modal>
  </div>
</template>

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
}

:deep(.arco-table-th) {
  background: @bg-color;
}

.cost-normal {
  color: @text-secondary;
}

.text-danger {
  color: #E53935;
  font-weight: 600;
}

.preview-section {
  margin-top: 8px;
  padding: 12px;
  background: @bg-color;
  border-radius: @radius-md;
}

.preview-header {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  color: @text-primary;
  margin-bottom: 12px;
}

.preview-empty {
  font-size: 13px;
  color: @text-secondary;
  padding: 8px 0;
}

.tool-uses {
  margin-top: 12px;
  font-size: 13px;
}

.tool-uses-label {
  color: @text-secondary;
  margin-right: 4px;
}

@media (max-width: 1024px) {
  .charts-row {
    grid-template-columns: 1fr;
  }
}
</style>
