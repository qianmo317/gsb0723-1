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
  Drawer,
  Table,
  Row,
  Col,
  Textarea,
  Alert,
  Badge,
  Space
} from '@arco-design/web-vue'
import { useInventoryStore } from '@/stores/inventory'
import { inventoryCategoryMap, isToolCategory, isExpired, isExpiringSoon } from '@/types/inventory'
import type { Inventory, InventoryCategory, InventoryRecord, RecordType } from '@/types'

const store = useInventoryStore()

const activeCategory = ref<InventoryCategory | 'all' | 'consumables' | 'tools'>('all')
const modalVisible = ref(false)
const stockModalVisible = ref(false)
const recordDrawerVisible = ref(false)
const editingItem = ref<Inventory | null>(null)
const currentItem = ref<Inventory | null>(null)
const stockType = ref<RecordType>('in')

const formData = ref({
  name: '',
  category: 'seed' as InventoryCategory,
  quantity: 0,
  unit: 'kg',
  warningThreshold: 10,
  supplier: '',
  purchaseDate: '',
  expiryDate: '',
  remark: ''
})

const stockForm = ref({ quantity: 0, operator: '', remark: '' })

const categoryTabs = [
  { key: 'all', label: '全部', icon: '📦' },
  { key: 'consumables', label: '消耗品', icon: '🧪' },
  { key: 'tools', label: '农具', icon: '🔧' },
  { key: 'seed', label: '种子', icon: '🌱' },
  { key: 'fertilizer', label: '化肥', icon: '🧪' },
  { key: 'pesticide', label: '农药', icon: '💊' },
  { key: 'tool', label: '农具设备', icon: '🔧' }
]

const filteredItems = computed(() => {
  if (activeCategory.value === 'all') return store.items
  if (activeCategory.value === 'consumables') return store.consumables
  if (activeCategory.value === 'tools') return store.tools
  return store.items.filter(item => item.category === activeCategory.value)
})

const expiredCount = computed(() => store.expiredItems.length)
const expiringSoonCount = computed(() => store.expiringSoonItems.length)
const lowStockCount = computed(() => store.lowStockItems.length)

const itemRecords = computed(() =>
  currentItem.value
    ? store.records
        .filter(r => r.inventoryId === currentItem.value!.id)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    : []
)

const categoryOptions = Object.entries(inventoryCategoryMap).map(([value, { label }]) => ({
  label,
  value
}))

const recordColumns = [
  { title: '类型', dataIndex: 'type', slotName: 'type', width: 80 },
  { title: '来源', dataIndex: 'source', slotName: 'source', width: 100 },
  { title: '数量', dataIndex: 'quantity', width: 80 },
  { title: '操作人', dataIndex: 'operator', width: 100 },
  { title: '日期', dataIndex: 'date', width: 120 },
  { title: '备注', dataIndex: 'remark' }
]

function getItemStatus(item: Inventory): { label: string; color: string } | null {
  if (isExpired(item.expiryDate)) return { label: '已过期', color: 'red' }
  if (isExpiringSoon(item.expiryDate)) return { label: '即将过期', color: 'orange' }
  if (item.quantity <= 0 && !isToolCategory(item.category)) return { label: '缺货', color: 'red' }
  if (item.quantity <= item.warningThreshold && !isToolCategory(item.category)) return { label: '库存不足', color: 'orange' }
  return null
}

function openModal(item?: Inventory) {
  editingItem.value = item || null
  formData.value = item
    ? { ...item, expiryDate: item.expiryDate || '', remark: item.remark || '' }
    : {
        name: '', category: 'seed', quantity: 0, unit: 'kg',
        warningThreshold: 10, supplier: '', purchaseDate: '', expiryDate: '', remark: ''
      }
  modalVisible.value = true
}

async function handleSubmit() {
  if (!formData.value.name || !formData.value.purchaseDate) {
    Message.warning('请填写必填项')
    return
  }
  if (isToolCategory(formData.value.category)) {
    formData.value.unit = formData.value.unit || '件'
  }
  try {
    editingItem.value
      ? await store.updateItem(editingItem.value.id, formData.value)
      : await store.addItem(formData.value)
    Message.success('操作成功')
    modalVisible.value = false
  } catch (e) {
    Message.error('操作失败')
  }
}

function openStockModal(item: Inventory, type: RecordType) {
  if (isToolCategory(item.category)) {
    Message.info('农具不支持数量出入库，仅登记使用次数（在采收时登记）')
    return
  }
  currentItem.value = item
  stockType.value = type
  stockForm.value = { quantity: 0, operator: '', remark: '' }
  stockModalVisible.value = true
}

async function handleStockSubmit() {
  if (!currentItem.value || !stockForm.value.quantity || !stockForm.value.operator) {
    Message.warning('请填写必填项')
    return
  }
  if (stockType.value === 'out' && stockForm.value.quantity > currentItem.value.quantity) {
    Message.warning('出库数量不能大于库存数量')
    return
  }
  try {
    const data = {
      inventoryId: currentItem.value.id,
      inventoryName: currentItem.value.name,
      quantity: stockForm.value.quantity,
      operator: stockForm.value.operator,
      date: new Date().toISOString().split('T')[0],
      source: 'manual' as const,
      remark: stockForm.value.remark
    }
    stockType.value === 'in' ? await store.stockIn(data) : await store.stockOut(data)
    Message.success(`${stockType.value === 'in' ? '入库' : '出库'}成功`)
    stockModalVisible.value = false
  } catch (e: any) {
    Message.error(e.message || '操作失败')
  }
}

function handleDelete(item: Inventory) {
  Modal.confirm({
    title: '确认删除',
    content: `确定要删除农资「${item.name}」吗？`,
    onOk: async () => {
      try {
        await store.deleteItem(item.id)
        Message.success('删除成功')
      } catch (e) {
        Message.error('删除失败')
      }
    }
  })
}

function getRecordTypeLabel(record: InventoryRecord): string {
  if (record.source === 'harvest_deduction') return '采收扣减'
  return record.type === 'in' ? '入库' : '出库'
}

onMounted(async () => {
  await store.fetchItems()
  await store.fetchRecords()
})
</script>

<template>
  <div class="page-container">
    <div class="page-header">
      <h2>农资库存</h2>
      <Button type="primary" @click="openModal()">+ 新增农资</Button>
    </div>

    <div v-if="expiredCount > 0 || expiringSoonCount > 0 || lowStockCount > 0" class="alerts-row">
      <Alert v-if="expiredCount > 0" type="error" :style="{ flex: 1 }">
        ⏰ 有 <strong>{{ expiredCount }}</strong> 项农资已过期，将在采收时被拦截
      </Alert>
      <Alert v-if="expiringSoonCount > 0" type="warning" :style="{ flex: 1 }">
        ⚠️ 有 <strong>{{ expiringSoonCount }}</strong> 项农资即将过期
      </Alert>
      <Alert v-if="lowStockCount > 0" type="warning" :style="{ flex: 1 }">
        📦 有 <strong>{{ lowStockCount }}</strong> 项库存不足
      </Alert>
    </div>

    <div class="filter-tabs">
      <Tag
        v-for="tab in categoryTabs"
        :key="tab.key"
        :class="{ active: activeCategory === tab.key }"
        @click="activeCategory = tab.key as any"
      >
        {{ tab.icon }} {{ tab.label }}
      </Tag>
    </div>

    <div class="inventory-grid">
      <div v-for="item in filteredItems" :key="item.id" class="inventory-card" :class="{ 'card-expired': isExpired(item.expiryDate), 'card-tool': isToolCategory(item.category) }">
        <div class="card-header">
          <div class="category-tag" :style="{ backgroundColor: inventoryCategoryMap[item.category].color + '20', color: inventoryCategoryMap[item.category].color }">
            {{ inventoryCategoryMap[item.category].icon }} {{ inventoryCategoryMap[item.category].label }}
          </div>
          <div class="header-badges">
            <Tag v-if="getItemStatus(item)" :color="getItemStatus(item)!.color" size="small">
              {{ getItemStatus(item)!.label }}
            </Tag>
            <Tag v-if="isToolCategory(item.category)" color="blue" size="small">不计扣减</Tag>
          </div>
        </div>
        <div class="card-name">{{ item.name }}</div>
        <div class="quantity-display">
          <span class="quantity-number" :class="{ 'text-danger': !isToolCategory(item.category) && item.quantity <= item.warningThreshold }">
            {{ isToolCategory(item.category) ? '—' : item.quantity }}
          </span>
          <span class="quantity-unit">{{ isToolCategory(item.category) ? '件' : item.unit }}</span>
        </div>
        <div class="card-info">
          <div>供应商：{{ item.supplier || '-' }}</div>
          <div>采购日期：{{ item.purchaseDate }}</div>
          <div v-if="item.expiryDate" :class="{ 'text-danger': isExpired(item.expiryDate), 'text-warning': isExpiringSoon(item.expiryDate) }">
            有效期至：{{ item.expiryDate }}
            <span v-if="isExpired(item.expiryDate)">（已过期）</span>
            <span v-else-if="isExpiringSoon(item.expiryDate)">（即将过期）</span>
          </div>
        </div>
        <div class="card-actions">
          <template v-if="!isToolCategory(item.category)">
            <Button size="small" type="outline" status="success" @click="openStockModal(item, 'in')">入库</Button>
            <Button size="small" type="outline" status="warning" @click="openStockModal(item, 'out')">出库</Button>
          </template>
          <template v-else>
            <Button size="small" type="outline" disabled title="农具不支持手动出入库，在采收时登记使用次数">
              🔒 仅计次数
            </Button>
          </template>
          <Button size="small" type="outline" @click="openModal(item)">编辑</Button>
          <Button size="small" type="outline" status="danger" @click="handleDelete(item)">删除</Button>
          <Button size="small" type="text" @click="currentItem = item; recordDrawerVisible = true">记录</Button>
        </div>
      </div>

      <div v-if="filteredItems.length === 0 && !store.loading" class="empty-state">
        <div style="font-size: 48px; margin-bottom: 12px">📦</div>
        <div>暂无农资数据</div>
      </div>
    </div>

    <Modal v-model:visible="modalVisible" :title="editingItem ? '编辑农资' : '新增农资'" @ok="handleSubmit">
      <Form :model="formData" layout="vertical">
        <Form.Item label="名称" required><Input v-model="formData.name" /></Form.Item>
        <Form.Item label="分类"><Select v-model="formData.category" :options="categoryOptions" /></Form.Item>
        <Row :gutter="12">
          <Col :span="12"><Form.Item label="数量"><InputNumber v-model="formData.quantity" :min="0" style="width: 100%" /></Form.Item></Col>
          <Col :span="12"><Form.Item label="单位"><Input v-model="formData.unit" :placeholder="isToolCategory(formData.category) ? '件' : 'kg'" /></Form.Item></Col>
        </Row>
        <Form.Item label="预警阈值">
          <InputNumber v-model="formData.warningThreshold" :min="0" style="width: 100%" />
          <div style="font-size: 12px; color: #999; margin-top: 4px">农具不受库存预警影响</div>
        </Form.Item>
        <Form.Item label="供应商"><Input v-model="formData.supplier" /></Form.Item>
        <Row :gutter="12">
          <Col :span="12"><Form.Item label="采购日期" required><DatePicker v-model="formData.purchaseDate" style="width: 100%" /></Form.Item></Col>
          <Col :span="12"><Form.Item label="有效期"><DatePicker v-model="formData.expiryDate" style="width: 100%" /></Form.Item></Col>
        </Row>
        <Form.Item label="备注"><Textarea v-model="formData.remark" :rows="2" /></Form.Item>
      </Form>
    </Modal>

    <Modal v-model:visible="stockModalVisible" :title="stockType === 'in' ? '入库' : '出库'" @ok="handleStockSubmit">
      <Form :model="stockForm" layout="vertical">
        <Alert v-if="stockType === 'out'" type="info" style="margin-bottom: 16px">
          当前库存：<strong>{{ currentItem?.quantity }} {{ currentItem?.unit }}</strong>
        </Alert>
        <Form.Item label="数量" required>
          <InputNumber v-model="stockForm.quantity" :min="1" :max="stockType === 'out' ? currentItem?.quantity : undefined" style="width: 100%" />
        </Form.Item>
        <Form.Item label="操作人" required><Input v-model="stockForm.operator" /></Form.Item>
        <Form.Item label="备注"><Textarea v-model="stockForm.remark" :rows="2" /></Form.Item>
      </Form>
    </Modal>

    <Drawer v-model:visible="recordDrawerVisible" title="出入库记录" width="600px">
      <div v-if="currentItem" style="margin-bottom: 16px">
        <Alert type="info">
          <strong>{{ currentItem.name }}</strong> | 当前库存：{{ currentItem.quantity }} {{ currentItem.unit }}
          <span v-if="isToolCategory(currentItem.category)">（农具，数量仅供参考）</span>
        </Alert>
      </div>
      <Table :data="itemRecords" :columns="recordColumns" :pagination="false" size="small">
        <template #type="{ record }">
          <Tag v-if="record.source === 'harvest_deduction'" color="purple" size="small">扣减</Tag>
          <Tag v-else :color="record.type === 'in' ? 'green' : 'orange'" size="small">
            {{ record.type === 'in' ? '入库' : '出库' }}
          </Tag>
        </template>
        <template #source="{ record }">
          <span v-if="record.source === 'harvest_deduction'" style="color: #722ED1; font-size: 12px">🌾 采收扣减</span>
          <span v-else style="color: #999; font-size: 12px">手动</span>
        </template>
      </Table>
    </Drawer>
  </div>
</template>

<script lang="ts">
export default { name: 'InventoryView' }
</script>

<style scoped lang="less">
@import '@/assets/styles/theme.less';

.alerts-row {
  display: flex;
  gap: 12px;
  margin-bottom: 20px;
}

.filter-tabs {
  display: flex;
  gap: 12px;
  margin-bottom: 24px;
  flex-wrap: wrap;
  :deep(.arco-tag) {
    cursor: pointer;
    padding: 6px 16px;
    font-size: 14px;
    transition: all @transition-fast;
    &.active { background: @primary-color; color: #fff; border-color: @primary-color; }
    &:hover { transform: translateY(-1px); }
  }
}

.inventory-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 20px;
}

.inventory-card {
  background: @bg-card;
  border-radius: @radius-lg;
  padding: 20px;
  box-shadow: @shadow-sm;
  transition: all @transition-normal;
  border: 2px solid transparent;
  &:hover { box-shadow: @shadow-md; transform: translateY(-4px); }
  &.card-expired { border-color: @danger-color; background: rgba(229, 57, 53, 0.03); }
  &.card-tool { border-color: #165DFF; background: rgba(22, 93, 255, 0.03); }
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.header-badges { display: flex; gap: 4px; }

.category-tag {
  padding: 4px 12px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
}

.card-name {
  font-size: 16px;
  font-weight: 600;
  color: @text-primary;
  margin-bottom: 16px;
}

.quantity-display {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 16px;
}

.quantity-number {
  font-family: @font-family-serif;
  font-size: 36px;
  font-weight: 700;
  color: @primary-color;
  line-height: 1;
  &.text-danger { color: @danger-color; }
}

.quantity-unit {
  font-size: 14px;
  color: @text-secondary;
}

.card-info {
  border-top: 1px solid @border-color;
  padding-top: 12px;
  margin-bottom: 16px;
  font-size: 13px;
  color: @text-secondary;
  div { margin-bottom: 4px; }
  .text-danger { color: @danger-color; font-weight: 500; }
  .text-warning { color: @warning-color; font-weight: 500; }
}

.card-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.empty-state {
  grid-column: 1 / -1;
  text-align: center;
  padding: 60px 20px;
  color: @text-secondary;
}

@media (max-width: 1400px) {
  .inventory-grid { grid-template-columns: repeat(3, 1fr); }
}
@media (max-width: 1024px) {
  .inventory-grid { grid-template-columns: repeat(2, 1fr); }
}
@media (max-width: 640px) {
  .inventory-grid { grid-template-columns: 1fr; }
}
</style>
