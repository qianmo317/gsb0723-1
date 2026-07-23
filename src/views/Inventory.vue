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
  Textarea
} from '@arco-design/web-vue'
import { useInventoryStore } from '@/stores/inventory'
import { inventoryCategoryMap } from '@/types'
import type { Inventory, InventoryCategory, InventoryRecord, RecordType } from '@/types'

const store = useInventoryStore()

const activeCategory = ref<InventoryCategory | 'all'>('all')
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

const filteredItems = computed(() =>
  activeCategory.value === 'all'
    ? store.items
    : store.items.filter(item => item.category === activeCategory.value)
)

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
  { title: '类型', dataIndex: 'type' },
  { title: '数量', dataIndex: 'quantity' },
  { title: '操作人', dataIndex: 'operator' },
  { title: '日期', dataIndex: 'date' },
  { title: '备注', dataIndex: 'remark' }
]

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
      remark: stockForm.value.remark
    }
    stockType.value === 'in' ? await store.stockIn(data) : await store.stockOut(data)
    Message.success(`${stockType.value === 'in' ? '入库' : '出库'}成功`)
    stockModalVisible.value = false
  } catch (e) {
    Message.error('操作失败')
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

    <div class="filter-tabs">
      <Tag :class="{ active: activeCategory === 'all' }" @click="activeCategory = 'all'">全部</Tag>
      <Tag
        v-for="(item, key) in inventoryCategoryMap"
        :key="key"
        :class="{ active: activeCategory === key }"
        @click="activeCategory = key as InventoryCategory"
      >
        {{ item.icon }} {{ item.label }}
      </Tag>
    </div>

    <div class="inventory-grid">
      <div v-for="item in filteredItems" :key="item.id" class="inventory-card">
        <div class="card-header">
          <div class="category-tag" :style="{ backgroundColor: inventoryCategoryMap[item.category].color + '20', color: inventoryCategoryMap[item.category].color }">
            {{ inventoryCategoryMap[item.category].icon }} {{ inventoryCategoryMap[item.category].label }}
          </div>
          <Tag v-if="item.quantity <= item.warningThreshold" color="red" size="small">⚠️ 预警</Tag>
        </div>
        <div class="card-name">{{ item.name }}</div>
        <div class="quantity-display">
          <span class="quantity-number">{{ item.quantity }}</span>
          <span class="quantity-unit">{{ item.unit }}</span>
        </div>
        <div class="card-info">
          <div>供应商：{{ item.supplier || '-' }}</div>
          <div>采购日期：{{ item.purchaseDate }}</div>
        </div>
        <div class="card-actions">
          <Button size="small" type="outline" status="success" @click="openStockModal(item, 'in')">入库</Button>
          <Button size="small" type="outline" status="warning" @click="openStockModal(item, 'out')">出库</Button>
          <Button size="small" type="outline" @click="openModal(item)">编辑</Button>
          <Button size="small" type="outline" status="danger" @click="handleDelete(item)">删除</Button>
          <Button size="small" type="text" @click="currentItem = item; recordDrawerVisible = true">记录</Button>
        </div>
      </div>
    </div>

    <Modal v-model:visible="modalVisible" :title="editingItem ? '编辑农资' : '新增农资'" @ok="handleSubmit">
      <Form :model="formData" layout="vertical">
        <Form.Item label="名称" required><Input v-model="formData.name" /></Form.Item>
        <Form.Item label="分类"><Select v-model="formData.category" :options="categoryOptions" /></Form.Item>
        <Row :gutter="12">
          <Col :span="12"><Form.Item label="数量"><InputNumber v-model="formData.quantity" :min="0" style="width: 100%" /></Form.Item></Col>
          <Col :span="12"><Form.Item label="单位"><Input v-model="formData.unit" /></Form.Item></Col>
        </Row>
        <Form.Item label="预警阈值"><InputNumber v-model="formData.warningThreshold" :min="0" style="width: 100%" /></Form.Item>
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
        <Form.Item label="数量" required>
          <InputNumber v-model="stockForm.quantity" :min="1" :max="stockType === 'out' ? currentItem?.quantity : undefined" style="width: 100%" />
        </Form.Item>
        <Form.Item label="操作人" required><Input v-model="stockForm.operator" /></Form.Item>
        <Form.Item label="备注"><Textarea v-model="stockForm.remark" :rows="2" /></Form.Item>
      </Form>
    </Modal>

    <Drawer v-model:visible="recordDrawerVisible" title="出入库记录" width="600px">
      <Table :data="itemRecords" :columns="recordColumns" :pagination="false">
        <template #type="{ record }">
          <Tag :color="record.type === 'in' ? 'green' : 'orange'">{{ record.type === 'in' ? '入库' : '出库' }}</Tag>
        </template>
      </Table>
    </Drawer>
  </div>
</template>

<style scoped lang="less">
@import '@/assets/styles/theme.less';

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
  &:hover { box-shadow: @shadow-md; transform: translateY(-4px); }
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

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
}

.card-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

@media (max-width: 1400px) {
  .inventory-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}

@media (max-width: 1024px) {
  .inventory-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 640px) {
  .inventory-grid {
    grid-template-columns: 1fr;
  }
}
</style>
