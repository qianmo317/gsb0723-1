<script setup lang="ts">
import { ref, reactive, onMounted, computed, h } from 'vue'
import { LMap, LTileLayer, LMarker, LPopup } from '@vue-leaflet/vue-leaflet'
import * as L from 'leaflet'
import type { Plot } from '@/types'
import { plotStatusMap, soilTypes } from '@/types/plots'
import { usePlotsStore } from '@/stores/plots'
import {
  Table,
  Button,
  Modal,
  Form,
  Input,
  Select,
  InputNumber,
  Message,
  Popconfirm,
  Tag,
  Space,
  Textarea
} from '@arco-design/web-vue'
import { IconEdit, IconDelete, IconPlus } from '@arco-design/web-vue/es/icon'
import 'leaflet/dist/leaflet.css'

const plotsStore = usePlotsStore()

const visible = ref(false)
const editingPlot = ref<Plot | null>(null)
const selectedPlot = ref<Plot | null>(null)

const formData = reactive({
  name: '',
  area: 0,
  unit: 'mu' as 'mu' | 'hectare',
  soilType: '',
  status: 'idle' as Plot['status'],
  lat: 35,
  lng: 110,
  description: ''
})

const formRef = ref()

const mapZoom = ref(5)
const mapCenter = ref([35, 110] as [number, number])

const tableColumns: any[] = [
  { title: '地块名称', dataIndex: 'name', width: 140 },
  {
    title: '面积',
    dataIndex: 'area',
    width: 120,
    render: (data: any) => `${data.record.area} ${data.record.unit === 'mu' ? '亩' : '公顷'}`
  },
  { title: '土壤类型', dataIndex: 'soilType', width: 100 },
  {
    title: '状态',
    dataIndex: 'status',
    width: 100,
    render: (data: any) => {
      const record = data.record as Plot
      const status = plotStatusMap[record.status]
      return h(Tag, { color: status.color }, () => status.label)
    }
  },
  {
    title: '操作',
    width: 140,
    render: (data: any) => {
      const record = data.record as Plot
      return h(Space, { size: 'small' }, () => [
        h(
          Button,
          { size: 'small', type: 'outline', onClick: () => handleEdit(record) },
          () => [h(IconEdit), ' 编辑']
        ),
        h(
          Popconfirm,
          {
            title: '确定删除该地块吗？',
            onOk: () => handleDelete(record.id)
          },
          () =>
            h(Button, { size: 'small', type: 'outline', status: 'danger' }, () => [
              h(IconDelete),
              ' 删除'
            ])
        )
      ])
    }
  }
]

const markerIcon = computed(() => {
  return L.divIcon({
    className: 'custom-marker',
    html: '<div style="background:#2E7D32;width:24px;height:24px;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3)"></div>',
    iconSize: [24, 24],
    iconAnchor: [12, 12]
  }) as any
})

function handleAdd() {
  editingPlot.value = null
  Object.assign(formData, {
    name: '',
    area: 0,
    unit: 'mu',
    soilType: '',
    status: 'idle',
    lat: 35,
    lng: 110,
    description: ''
  })
  visible.value = true
}

function handleEdit(plot: Plot) {
  editingPlot.value = plot
  Object.assign(formData, {
    name: plot.name,
    area: plot.area,
    unit: plot.unit,
    soilType: plot.soilType,
    status: plot.status,
    lat: plot.lat,
    lng: plot.lng,
    description: plot.description
  })
  visible.value = true
}

async function handleDelete(id: string) {
  try {
    await plotsStore.deletePlot(id)
    Message.success('删除成功')
  } catch (e: any) {
    Message.error(e.message || '删除失败')
  }
}

async function handleSubmit() {
  try {
    await formRef.value?.validate()
    if (editingPlot.value) {
      await plotsStore.updatePlot(editingPlot.value.id, formData)
      Message.success('更新成功')
    } else {
      await plotsStore.addPlot(formData as Omit<Plot, 'id' | 'createdAt' | 'updatedAt'>)
      Message.success('添加成功')
    }
    visible.value = false
  } catch (e: any) {
    if (e.message) {
      Message.error(e.message)
    }
  }
}

function handleRowClick(record: Plot) {
  selectedPlot.value = record
  mapCenter.value = [record.lat, record.lng]
  mapZoom.value = 12
}

onMounted(() => {
  plotsStore.fetchPlots()
})
</script>

<template>
  <div class="page-container">
    <div class="page-header">
      <h2>🗺️ 地块管理</h2>
      <Button type="primary" @click="handleAdd">
        <template #icon>
          <IconPlus />
        </template>
        新增地块
      </Button>
    </div>

    <div class="plots-container">
      <div class="map-section">
        <div class="card map-card">
          <LMap
            :zoom="mapZoom"
            :center="mapCenter"
            style="width: 100%; height: 500px; border-radius: 12px; overflow: hidden"
          >
            <LTileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              layer-type="base"
              name="OpenStreetMap"
            />
            <LMarker
              v-for="plot in plotsStore.plots"
              :key="plot.id"
              :lat-lng="[plot.lat, plot.lng]"
              :icon="markerIcon"
              @click="handleRowClick(plot)"
            >
              <LPopup>
                <div class="popup-content">
                  <h4>{{ plot.name }}</h4>
                  <p>面积: {{ plot.area }} {{ plot.unit === 'mu' ? '亩' : '公顷' }}</p>
                  <p>土壤: {{ plot.soilType }}</p>
                  <p>
                    状态:
                    <Tag :color="plotStatusMap[plot.status].color">
                      {{ plotStatusMap[plot.status].label }}
                    </Tag>
                  </p>
                </div>
              </LPopup>
            </LMarker>
          </LMap>
        </div>
      </div>

      <div class="list-section">
        <div class="table-container">
          <Table
            :data="plotsStore.plots"
            :columns="tableColumns"
            :loading="plotsStore.loading"
            :pagination="false"
            :scroll="{ y: 440 }"
            @row-click="handleRowClick"
            row-key="id"
          />
        </div>
      </div>
    </div>

    <Modal
      v-model:visible="visible"
      :title="editingPlot ? '编辑地块' : '新增地块'"
      @ok="handleSubmit"
      @cancel="visible = false"
    >
      <Form ref="formRef" :model="formData" layout="vertical">
        <Form.Item label="地块名称" field="name" :rules="[{ required: true, message: '请输入地块名称' }]">
          <Input v-model="formData.name" placeholder="请输入地块名称" />
        </Form.Item>
        <div style="display: flex; gap: 16px">
          <Form.Item
            label="面积"
            field="area"
            style="flex: 1"
            :rules="[{ required: true, message: '请输入面积' }]"
          >
            <InputNumber v-model="formData.area" :min="0" :precision="2" style="width: 100%" />
          </Form.Item>
          <Form.Item label="单位" field="unit" style="width: 120px">
            <Select v-model="formData.unit">
              <Select.Option value="mu">亩</Select.Option>
              <Select.Option value="hectare">公顷</Select.Option>
            </Select>
          </Form.Item>
        </div>
        <div style="display: flex; gap: 16px">
          <Form.Item
            label="土壤类型"
            field="soilType"
            style="flex: 1"
            :rules="[{ required: true, message: '请选择土壤类型' }]"
          >
            <Select v-model="formData.soilType" placeholder="请选择土壤类型">
              <Select.Option v-for="type in soilTypes" :key="type" :value="type">
                {{ type }}
              </Select.Option>
            </Select>
          </Form.Item>
          <Form.Item
            label="状态"
            field="status"
            style="flex: 1"
            :rules="[{ required: true, message: '请选择状态' }]"
          >
            <Select v-model="formData.status">
              <Select.Option v-for="(info, key) in plotStatusMap" :key="key" :value="key">
                {{ info.label }}
              </Select.Option>
            </Select>
          </Form.Item>
        </div>
        <div style="display: flex; gap: 16px">
          <Form.Item
            label="纬度"
            field="lat"
            style="flex: 1"
            :rules="[{ required: true, message: '请输入纬度' }]"
          >
            <InputNumber v-model="formData.lat" :min="-90" :max="90" :precision="6" style="width: 100%" />
          </Form.Item>
          <Form.Item
            label="经度"
            field="lng"
            style="flex: 1"
            :rules="[{ required: true, message: '请输入经度' }]"
          >
            <InputNumber v-model="formData.lng" :min="-180" :max="180" :precision="6" style="width: 100%" />
          </Form.Item>
        </div>
        <Form.Item label="描述" field="description">
          <Textarea v-model="formData.description" :rows="3" placeholder="请输入描述" />
        </Form.Item>
      </Form>
    </Modal>
  </div>
</template>

<script lang="ts">
export default { name: 'PlotsView' }
</script>

<style scoped lang="less">
@import '@/assets/styles/theme.less';

.plots-container {
  display: flex;
  gap: 24px;
  height: calc(100vh - 200px);
}

.map-section {
  flex: 3;
}

.list-section {
  flex: 2;
}

.map-card {
  padding: 0;
  overflow: hidden;
  height: 100%;
}

:deep(.arco-table-row:hover) {
  background-color: rgba(46, 125, 50, 0.05);
  cursor: pointer;
}

:deep(.arco-table-cell) {
  padding: 12px 16px;
}

.popup-content {
  h4 {
    margin: 0 0 8px 0;
    font-size: 16px;
    color: @text-primary;
  }
  p {
    margin: 4px 0;
    font-size: 13px;
    color: @text-secondary;
  }
}

@media (max-width: 1200px) {
  .plots-container {
    flex-direction: column;
    height: auto;
  }
  .map-section,
  .list-section {
    flex: none;
  }
}
</style>
