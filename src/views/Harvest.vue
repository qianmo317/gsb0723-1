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
  Textarea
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
import { qualityMap } from '@/types'
import type { HarvestRecord, QualityLevel } from '@/types'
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

const modalVisible = ref(false)
const editingRecord = ref<HarvestRecord | null>(null)
const selectedCrop = ref('')
const dateRange = ref<string[]>([])

const formData = ref({
  planId: '',
  crop: '',
  plotId: '',
  yield: 0,
  unit: 'kg',
  quality: 'good' as QualityLevel,
  harvestDate: '',
  harvester: '',
  remark: ''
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
  { title: '采收人', dataIndex: 'harvester' },
  { title: '操作', slotName: 'actions', width: 180 }
]

function openAddModal() {
  editingRecord.value = null
  formData.value = {
    planId: '',
    crop: '',
    plotId: '',
    yield: 0,
    unit: 'kg',
    quality: 'good',
    harvestDate: '',
    harvester: '',
    remark: ''
  }
  modalVisible.value = true
}

function openEditModal(record: HarvestRecord) {
  editingRecord.value = record
  formData.value = { ...record, planId: record.planId || '', remark: record.remark || '' }
  modalVisible.value = true
}

async function handleSubmit() {
  if (!formData.value.crop || !formData.value.plotId || !formData.value.harvestDate || !formData.value.harvester) {
    Message.warning('请填写必填项')
    return
  }
  try {
    if (editingRecord.value) {
      await harvestStore.updateRecord(editingRecord.value.id, formData.value)
      Message.success('更新成功')
    } else {
      await harvestStore.addRecord(formData.value)
      Message.success('添加成功')
    }
    modalVisible.value = false
    await harvestStore.fetchStatistics()
  } catch (e) {
    Message.error('操作失败')
  }
}

function handleDelete(record: HarvestRecord) {
  Modal.confirm({
    title: '确认删除',
    content: `确定要删除该采收记录吗？`,
    onOk: async () => {
      try {
        await harvestStore.deleteRecord(record.id)
        Message.success('删除成功')
        await harvestStore.fetchStatistics()
      } catch (e) {
        Message.error('删除失败')
      }
    }
  })
}

onMounted(async () => {
  await harvestStore.fetchRecords()
  await harvestStore.fetchStatistics()
  await plotsStore.fetchPlots()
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
        <template #actions="{ record }">
          <Button size="small" type="outline" style="margin-right: 8px" @click="openEditModal(record)">编辑</Button>
          <Button size="small" type="outline" status="danger" @click="handleDelete(record)">删除</Button>
        </template>
      </Table>
    </div>

    <Modal
      v-model:visible="modalVisible"
      :title="editingRecord ? '编辑记录' : '新增记录'"
      @ok="handleSubmit"
    >
      <Form :model="formData" layout="vertical">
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
        <Form.Item label="关联种植计划">
          <Input v-model="formData.planId" placeholder="可选" />
        </Form.Item>
        <Form.Item label="备注">
          <Textarea v-model="formData.remark" :rows="2" />
        </Form.Item>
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

@media (max-width: 1024px) {
  .charts-row {
    grid-template-columns: 1fr;
  }
}
</style>
