<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, BarElement, ArcElement, Title, Tooltip, Legend, Filler } from 'chart.js'
import { Line, Bar, Pie } from 'vue-chartjs'
import { usePlotsStore, usePlantingStore, useInventoryStore, useHarvestStore } from '@/stores'
import type { Plot, PlantingPlan, Inventory, InventoryCategory } from '@/types'
import { inventoryCategoryMap, isEquipment } from '@/types'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, ArcElement, Title, Tooltip, Legend, Filler)

const router = useRouter()
const plotsStore = usePlotsStore()
const plantingStore = usePlantingStore()
const inventoryStore = useInventoryStore()
const harvestStore = useHarvestStore()

onMounted(() => {
  fetchAllData()
})

async function fetchAllData() {
  await Promise.all([
    plotsStore.fetchPlots(),
    plantingStore.fetchPlans(),
    inventoryStore.fetchItems(),
    inventoryStore.fetchRecords(),
    harvestStore.fetchRecords(),
    harvestStore.fetchStatistics()
  ])
}

const totalPlots = computed(() => plotsStore.plots.length)

const totalArea = computed(() => {
  return plotsStore.plots.reduce((sum: number, plot: Plot) => {
    const areaInMu = plot.unit === 'hectare' ? plot.area * 15 : plot.area
    return sum + areaInMu
  }, 0).toFixed(1)
})

const inventoryWarningCount = computed(() => {
  return inventoryStore.items.filter((item: Inventory) => !isEquipment(item.category) && item.quantity < item.warningThreshold).length
})

const expiredCount = computed(() => inventoryStore.expiredItems.length)

const totalHarvest = computed(() => {
  return harvestStore.statistics?.totalYield.toFixed(1) || '0'
})

const costOverrunCount = computed(() => harvestStore.statistics?.costOverrunCount || 0)

const activePlansCount = computed(() =>
  plantingStore.plans.filter(p => p.status === 'growing' || p.status === 'planting').length
)

const lineChartData = computed(() => {
  const monthlyData = harvestStore.statistics?.monthlyData || []
  return {
    labels: monthlyData.map(d => d.month),
    datasets: [
      {
        label: '采收量',
        data: monthlyData.map(d => d.yield),
        borderColor: '#2E7D32',
        backgroundColor: 'rgba(46, 125, 50, 0.1)',
        fill: true,
        tension: 0.4,
        pointBackgroundColor: '#2E7D32',
        pointBorderColor: '#fff',
        pointBorderWidth: 2,
        pointRadius: 4
      }
    ]
  }
})

const barChartData = computed(() => {
  const cropMap = new Map<string, number>()
  plantingStore.plans.forEach((plan: PlantingPlan) => {
    cropMap.set(plan.crop, (cropMap.get(plan.crop) || 0) + 1)
  })
  const crops = Array.from(cropMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8)
  return {
    labels: crops.map(c => c[0]),
    datasets: [
      {
        label: '种植数量',
        data: crops.map(c => c[1]),
        backgroundColor: [
          '#2E7D32', '#4CAF50', '#66BB6A', '#81C784',
          '#A5D6A7', '#C8E6C9', '#E8F5E9', '#F1F8E9'
        ],
        borderRadius: 4
      }
    ]
  }
})

const pieChartData = computed(() => {
  const categoryMap = new Map<InventoryCategory, number>()
  inventoryStore.items.forEach((item: Inventory) => {
    if (!isEquipment(item.category)) {
      categoryMap.set(item.category, (categoryMap.get(item.category) || 0) + item.quantity)
    }
  })
  const categories = Array.from(categoryMap.entries())
  return {
    labels: categories.map(c => inventoryCategoryMap[c[0]].label),
    datasets: [
      {
        data: categories.map(c => c[1]),
        backgroundColor: categories.map(c => inventoryCategoryMap[c[0]].color),
        borderColor: '#fff',
        borderWidth: 2
      }
    ]
  }
})

const chartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      display: true,
      position: 'top' as const
    }
  }
}

const lineOptions = {
  ...chartOptions,
  plugins: {
    ...chartOptions.plugins,
    title: {
      display: true,
      text: '月度采收趋势'
    }
  }
}

const barOptions = {
  ...chartOptions,
  plugins: {
    ...chartOptions.plugins,
    title: {
      display: true,
      text: '作物种植分布'
    }
  }
}

const pieOptions = {
  ...chartOptions,
  plugins: {
    ...chartOptions.plugins,
    title: {
      display: true,
      text: '农资库存占比（不含农具）'
    }
  }
}

const quickLinks = [
  { icon: '🗺️', title: '地块管理', desc: '查看和管理农场地块', path: '/plots', color: '#2E7D32' },
  { icon: '🌱', title: '种植计划', desc: '制定和跟踪种植计划', path: '/planting', color: '#4CAF50' },
  { icon: '📦', title: '农资库存', desc: '管理种子、化肥等库存', path: '/inventory', color: '#F9A825' },
  { icon: '🌾', title: '采收记录', desc: '记录和查看采收情况', path: '/harvest', color: '#8D6E63' }
]

function navigateTo(path: string) {
  router.push(path)
}
</script>

<template>
  <div class="page-container">
    <div class="stats-row">
      <div class="stat-card" v-for="(stat, index) in [
        { icon: '📍', label: '地块总数', value: totalPlots + ' 块', color: '#2E7D32' },
        { icon: '📐', label: '总种植面积', value: totalArea + ' 亩', color: '#4CAF50' },
        { icon: '🌱', label: '进行中计划', value: activePlansCount + ' 个', color: '#4FC3F7' },
        { icon: '🌾', label: '采收总量', value: totalHarvest + ' 公斤', color: '#8D6E63' }
      ]" :key="index" :style="{ '--card-color': stat.color }">
        <div class="stat-icon">{{ stat.icon }}</div>
        <div class="stat-content">
          <div class="stat-label">{{ stat.label }}</div>
          <div class="stat-value">{{ stat.value }}</div>
        </div>
      </div>
    </div>

    <div v-if="costOverrunCount > 0 || inventoryWarningCount > 0 || expiredCount > 0" class="alerts-row">
      <div v-if="costOverrunCount > 0" class="alert-card alert-danger" @click="navigateTo('/harvest')">
        <div class="alert-icon">🔴</div>
        <div class="alert-content">
          <div class="alert-title">成本偏高预警</div>
          <div class="alert-desc">{{ costOverrunCount }} 条采收记录实际产量超出预计，农资消耗按比例放大，成本偏高</div>
        </div>
        <div class="alert-arrow">→</div>
      </div>
      <div v-if="inventoryWarningCount > 0" class="alert-card alert-warning" @click="navigateTo('/inventory')">
        <div class="alert-icon">⚠️</div>
        <div class="alert-content">
          <div class="alert-title">库存预警</div>
          <div class="alert-desc">{{ inventoryWarningCount }} 项消耗品库存低于预警阈值，请及时补充</div>
        </div>
        <div class="alert-arrow">→</div>
      </div>
      <div v-if="expiredCount > 0" class="alert-card alert-expired" @click="navigateTo('/inventory')">
        <div class="alert-icon">⏰</div>
        <div class="alert-content">
          <div class="alert-title">农资过期</div>
          <div class="alert-desc">{{ expiredCount }} 项农资已过期，采收时将被阻止使用</div>
        </div>
        <div class="alert-arrow">→</div>
      </div>
    </div>

    <div class="charts-row">
      <div class="chart-card">
        <Line :data="lineChartData" :options="lineOptions" />
      </div>
      <div class="chart-card">
        <Bar :data="barChartData" :options="barOptions" />
      </div>
      <div class="chart-card">
        <Pie :data="pieChartData" :options="pieOptions" />
      </div>
    </div>

    <div class="quick-links-title">快捷入口</div>
    <div class="quick-links-row">
      <div
        class="quick-card"
        v-for="(link, index) in quickLinks"
        :key="index"
        @click="navigateTo(link.path)"
        :style="{ '--link-color': link.color }"
      >
        <div class="quick-icon">{{ link.icon }}</div>
        <div class="quick-title">{{ link.title }}</div>
        <div class="quick-desc">{{ link.desc }}</div>
        <div class="quick-arrow">→</div>
      </div>
    </div>
  </div>
</template>

<style lang="less" scoped>
@import '@/assets/styles/theme.less';

.page-container {
  padding: 24px;
  background: @bg-color;
  min-height: calc(100vh - 64px);
}

.stats-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 20px;
  margin-bottom: 24px;
}

.stat-card {
  background: @bg-card;
  border-radius: @radius-lg;
  padding: 24px;
  display: flex;
  align-items: center;
  gap: 16px;
  box-shadow: @shadow-sm;
  transition: all @transition-normal;
  position: relative;
  overflow: hidden;
  animation: fadeInUp 0.5s ease-out both;

  &:nth-child(1) { animation-delay: 0.1s; }
  &:nth-child(2) { animation-delay: 0.2s; }
  &:nth-child(3) { animation-delay: 0.3s; }
  &:nth-child(4) { animation-delay: 0.4s; }

  &::before {
    content: '';
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 4px;
    background: var(--card-color);
  }

  &:hover {
    transform: translateY(-4px);
    box-shadow: @shadow-md;
  }
}

.stat-icon {
  width: 56px;
  height: 56px;
  border-radius: @radius-md;
  background: color-mix(in srgb, var(--card-color) 15%, transparent);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28px;
  flex-shrink: 0;
}

.stat-content {
  flex: 1;
}

.stat-label {
  font-size: 14px;
  color: @text-secondary;
  margin-bottom: 4px;
}

.stat-value {
  font-size: 26px;
  font-weight: 600;
  color: @text-primary;
  font-family: @font-family-serif;
}

.alerts-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 16px;
  margin-bottom: 24px;
}

.alert-card {
  background: @bg-card;
  border-radius: @radius-lg;
  padding: 16px 20px;
  display: flex;
  align-items: center;
  gap: 12px;
  box-shadow: @shadow-sm;
  cursor: pointer;
  transition: all @transition-normal;
  border-left: 4px solid;
  animation: fadeInUp 0.5s ease-out both;

  &:hover {
    transform: translateY(-2px);
    box-shadow: @shadow-md;
  }

  &.alert-danger {
    border-left-color: #E53935;
    background: rgba(229, 57, 53, 0.05);
  }

  &.alert-warning {
    border-left-color: #F9A825;
    background: rgba(249, 168, 37, 0.05);
  }

  &.alert-expired {
    border-left-color: #FF6F00;
    background: rgba(255, 111, 0, 0.05);
  }
}

.alert-icon {
  font-size: 28px;
  flex-shrink: 0;
}

.alert-content {
  flex: 1;

  .alert-title {
    font-size: 14px;
    font-weight: 600;
    color: @text-primary;
    margin-bottom: 2px;
  }

  .alert-desc {
    font-size: 12px;
    color: @text-secondary;
    line-height: 1.4;
  }
}

.alert-arrow {
  font-size: 18px;
  color: @text-secondary;
  transition: transform @transition-normal;
}

.alert-card:hover .alert-arrow {
  transform: translateX(4px);
}

.charts-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 20px;
  margin-bottom: 24px;
}

.chart-card {
  background: @bg-card;
  border-radius: @radius-lg;
  padding: 24px;
  box-shadow: @shadow-sm;
  height: 320px;
  transition: all @transition-normal;
  animation: fadeInUp 0.5s ease-out both;

  &:nth-child(1) { animation-delay: 0.5s; }
  &:nth-child(2) { animation-delay: 0.6s; }
  &:nth-child(3) { animation-delay: 0.7s; }

  &:hover {
    transform: translateY(-2px);
    box-shadow: @shadow-md;
  }
}

.quick-links-title {
  font-size: 18px;
  font-weight: 600;
  color: @text-primary;
  margin-bottom: 16px;
  font-family: @font-family-serif;
}

.quick-links-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 20px;
}

.quick-card {
  background: @bg-card;
  border-radius: @radius-lg;
  padding: 28px 24px;
  box-shadow: @shadow-sm;
  cursor: pointer;
  transition: all @transition-normal;
  position: relative;
  overflow: hidden;
  animation: fadeInUp 0.5s ease-out both;

  &:nth-child(1) { animation-delay: 0.8s; }
  &:nth-child(2) { animation-delay: 0.9s; }
  &:nth-child(3) { animation-delay: 1s; }
  &:nth-child(4) { animation-delay: 1.1s; }

  &::after {
    content: '';
    position: absolute;
    top: -50%;
    right: -50%;
    width: 100px;
    height: 100px;
    background: color-mix(in srgb, var(--link-color) 10%, transparent);
    border-radius: 50%;
    transition: all @transition-normal;
  }

  &:hover {
    transform: translateY(-4px);
    box-shadow: @shadow-md;

    &::after {
      transform: scale(3);
    }

    .quick-arrow {
      transform: translateX(4px);
    }
  }
}

.quick-icon {
  font-size: 40px;
  margin-bottom: 16px;
}

.quick-title {
  font-size: 18px;
  font-weight: 600;
  color: @text-primary;
  margin-bottom: 8px;
  font-family: @font-family-serif;
}

.quick-desc {
  font-size: 13px;
  color: @text-secondary;
  margin-bottom: 16px;
  line-height: 1.5;
}

.quick-arrow {
  font-size: 20px;
  color: var(--link-color);
  transition: transform @transition-normal;
}

@keyframes fadeInUp {
  from {
    opacity: 0;
    transform: translateY(20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (max-width: 1200px) {
  .stats-row,
  .quick-links-row {
    grid-template-columns: repeat(2, 1fr);
  }

  .charts-row {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .page-container {
    padding: 16px;
  }

  .stats-row,
  .quick-links-row {
    grid-template-columns: 1fr;
  }

  .stat-value {
    font-size: 22px;
  }
}
</style>