<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useHarvestStore } from '@/stores/harvest'
import { usePlantingStore } from '@/stores/planting'
import { usePlotsStore } from '@/stores/plots'
import { inventoryCategoryMap, isToolCategory } from '@/types/inventory'
import type { CostReportItem } from '@/types/harvest'
import {
  Card,
  Table,
  Tag,
  Button,
  Space,
  Alert,
  Statistic,
  Progress,
  Badge,
  Empty
} from '@arco-design/web-vue'
import { IconRefresh, IconExclamationCircle } from '@arco-design/web-vue/es/icon'

const harvestStore = useHarvestStore()
const plantingStore = usePlantingStore()
const plotsStore = usePlotsStore()

const loading = ref(false)

async function fetchReport() {
  loading.value = true
  try {
    await Promise.all([
      harvestStore.fetchCostReport(),
      plantingStore.fetchPlans(),
      plotsStore.fetchPlots()
    ])
  } finally {
    loading.value = false
  }
}

const reportItems = computed(() => harvestStore.costReport)

const summary = computed(() => {
  const items = reportItems.value
  const totalPlans = items.length
  const completedPlans = items.filter(i => i.isFullyHarvested).length
  const overProducingPlans = items.filter(i => i.isOverProducing).length
  const totalExpectedYield = items.reduce((s, i) => s + i.expectedYield, 0)
  const totalActualYield = items.reduce((s, i) => s + i.actualYield, 0)
  const totalRevenue = items.reduce((s, i) => s + i.totalRevenue, 0)
  return {
    totalPlans,
    completedPlans,
    overProducingPlans,
    totalExpectedYield,
    totalActualYield,
    totalRevenue,
    completionRate: totalPlans > 0 ? Math.round((completedPlans / totalPlans) * 100) : 0,
    yieldRate: totalExpectedYield > 0 ? Math.round((totalActualYield / totalExpectedYield) * 100) : 0
  }
})

const reportColumns = [
  { title: '作物/品种', slotName: 'crop', width: 160 },
  { title: '地块', dataIndex: 'plotName', width: 100 },
  { title: '预计产量', slotName: 'expectedYield', width: 100 },
  { title: '实际产量', slotName: 'actualYield', width: 100 },
  { title: '完成率', slotName: 'yieldRatio', width: 120 },
  { title: '采收次数', dataIndex: 'harvestCount', width: 80 },
  { title: '农资消耗', slotName: 'materials', width: 280 },
  { title: '农具使用', slotName: 'tools', width: 140 },
  { title: '收入', slotName: 'revenue', width: 100 },
  { title: '状态', slotName: 'status', width: 100 }
]

function getCropName(item: CostReportItem): string {
  const plan = plantingStore.plans.find(p => p.id === item.planId)
  return plan ? `${plan.crop} / ${plan.variety}` : item.variety
}

function getMaterialInfo(m: CostReportItem['materials'][0]) {
  const ratio = m.expectedQuantity > 0 ? m.actualUsedQuantity / m.expectedQuantity : 0
  return {
    ratio,
    isOverUsed: ratio > 1
  }
}

onMounted(() => fetchReport())
</script>

<template>
  <div class="page-container">
    <div class="page-header">
      <h2>📊 成本与产量分析</h2>
      <Button type="outline" @click="fetchReport" :loading="loading">
        <template #icon><IconRefresh /></template>
        刷新
      </Button>
    </div>

    <div class="summary-row">
      <Card class="summary-card">
        <Statistic title="种植计划总数" :value="summary.totalPlans" suffix="个" />
      </Card>
      <Card class="summary-card">
        <Statistic title="已完成采收" :value="summary.completedPlans" suffix="个" />
      </Card>
      <Card class="summary-card">
        <Statistic title="预计总产量" :value="summary.totalExpectedYield" suffix="公斤" :precision="1" />
      </Card>
      <Card class="summary-card">
        <Statistic title="实际总产量" :value="summary.totalActualYield" suffix="公斤" :precision="1" />
      </Card>
      <Card class="summary-card">
        <Statistic
          title="超产计划"
          :value="summary.overProducingPlans"
          suffix="个"
          :value-style="{ color: summary.overProducingPlans > 0 ? '#E53935' : undefined }"
        />
      </Card>
      <Card class="summary-card">
        <Statistic title="累计收入" :value="summary.totalRevenue" prefix="¥" :precision="2" />
      </Card>
    </div>

    <div v-if="summary.overProducingPlans > 0" style="margin-bottom: 20px">
      <Alert type="error">
        <template #icon><IconExclamationCircle /></template>
        有 <strong>{{ summary.overProducingPlans }}</strong> 个计划实际产量超出预计产量，农资消耗可能偏高（<span style="color: #E53935; font-weight: 600">已标红</span>）。
        请检查种植管理流程，优化农资投入比例。
      </Alert>
    </div>

    <Card>
      <Table
        :data="reportItems"
        :columns="reportColumns"
        :loading="loading"
        :pagination="{ pageSize: 10 }"
        :bordered="{ cell: true }"
        :row-class-name="(record: CostReportItem) => record.isOverProducing ? 'row-over-producing' : ''"
      >
        <template #crop="{ record }">
          <div>
            <div class="crop-name" :class="{ 'over-producing': record.isOverProducing }">
              {{ getCropName(record) }}
            </div>
            <div class="plan-id">#{{ record.planId.slice(0, 8) }}</div>
          </div>
        </template>
        <template #expectedYield="{ record }">
          <span>{{ record.expectedYield }} 公斤</span>
        </template>
        <template #actualYield="{ record }">
          <span :class="{ 'over-producing': record.isOverProducing, 'fw-600': true }">
            {{ record.actualYield }} 公斤
          </span>
        </template>
        <template #yieldRatio="{ record }">
          <div class="ratio-cell">
            <Progress
              :percent="Math.min(200, Math.round(record.yieldRatio * 100))"
              :color="record.isOverProducing ? '#E53935' : record.yieldRatio >= 0.9 ? '#2E7D32' : '#FF7D00'"
              :stroke-width="10"
              :show-text="false"
              style="width: 80px"
            />
            <span :class="{ 'over-producing': record.isOverProducing }">
              {{ (record.yieldRatio * 100).toFixed(0) }}%
            </span>
          </div>
        </template>
        <template #materials="{ record }">
          <div class="materials-cell">
            <div v-for="m in record.materials" :key="m.inventoryId" class="material-row">
              <span class="mat-name">{{ inventoryCategoryMap[m.category as any]?.icon }} {{ m.inventoryName }}</span>
              <span class="mat-values">
                <span :class="{ 'over-producing': getMaterialInfo(m).isOverUsed }">
                  {{ m.actualUsedQuantity }}
                </span>
                / {{ m.expectedQuantity }} {{ m.unit }}
              </span>
            </div>
            <span v-if="record.materials.length === 0" class="text-muted">无预算</span>
          </div>
        </template>
        <template #tools="{ record }">
          <div class="tools-cell">
            <div v-for="t in record.tools" :key="t.inventoryId" class="tool-row">
              🔧 {{ t.inventoryName }} × {{ t.actualUsage }}次
              <span v-if="t.expectedUsage > 0" class="tool-expected">(计划{{ t.expectedUsage }}次)</span>
            </div>
            <span v-if="record.tools.length === 0" class="text-muted">-</span>
          </div>
        </template>
        <template #revenue="{ record }">
          <span class="fw-600">¥{{ record.totalRevenue.toFixed(2) }}</span>
        </template>
        <template #status="{ record }">
          <Tag v-if="record.isOverProducing" color="red">⚠️ 超产/成本偏高</Tag>
          <Tag v-else-if="record.isFullyHarvested" color="green">✅ 已完成</Tag>
          <Tag v-else color="blue">采收中</Tag>
        </template>
        <template #empty>
          <Empty description="暂无采收记录，请先在「采收管理」中登记采收数据" />
        </template>
      </Table>
    </Card>
  </div>
</template>

<script lang="ts">
export default { name: 'CostReportView' }
</script>

<style scoped lang="less">
@import '@/assets/styles/theme.less';

.summary-row {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 16px;
  margin-bottom: 24px;
}

.summary-card { text-align: center; }

.crop-name {
  font-weight: 600;
  font-size: 14px;
  &.over-producing { color: @danger-color; }
}

.plan-id {
  font-size: 12px;
  color: @text-disabled;
}

.ratio-cell {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}

.materials-cell {
  .material-row {
    display: flex;
    justify-content: space-between;
    font-size: 12px;
    padding: 2px 0;
    .mat-name { color: @text-primary; }
    .mat-values { color: @text-secondary; }
    .over-producing { color: @danger-color; font-weight: 600; }
  }
}

.tools-cell {
  .tool-row {
    font-size: 12px;
    color: @text-secondary;
    padding: 2px 0;
    .tool-expected { color: @text-disabled; font-size: 11px; margin-left: 4px; }
  }
}

.text-muted { color: @text-disabled; font-size: 12px; }
.fw-600 { font-weight: 600; }
.over-producing { color: @danger-color !important; }

:deep(.row-over-producing) {
  background: rgba(229, 57, 53, 0.05);
}
</style>
