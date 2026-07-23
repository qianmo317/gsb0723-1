<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, BarElement, ArcElement, Title, Tooltip, Legend, Filler } from 'chart.js'
import { Line, Bar, Pie } from 'vue-chartjs'
import { usePlotsStore, usePlantingStore, useInventoryStore, useHarvestStore } from '@/stores'
import type { Plot, PlantingPlan, Inventory, InventoryCategory } from '@/types'
import { inventoryCategoryMap } from '@/types'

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
  return inventoryStore.items.filter((item: Inventory) => item.quantity < item.warningThreshold).length
})

const totalHarvest = computed(() => {
  return harvestStore.statistics?.totalYield.toFixed(1) || '0'
})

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
    categoryMap.set(item.category, (categoryMap.get(item.category) || 0) + item.quantity)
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
      text: '农资库存占比'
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
        { icon: '⚠️', label: '库存预警', value: inventoryWarningCount + ' 项', color: '#F9A825' },
        { icon: '🌾', label: '采收总量', value: totalHarvest + ' 公斤', color: '#8D6E63' }
      ]" :key="index" :style="{ '--card-color': stat.color }">
        <div class="stat-icon">{{ stat.icon }}</div>
        <div class="stat-content">
          <div class="stat-label">{{ stat.label }}</div>
          <div class="stat-value">{{ stat.value }}</div>
        </div>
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
