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
  Space,
  Alert,
  Badge
} from '@arco-design/web-vue'
import { useInventoryStore } from '@/stores/inventory'
import { inventoryCategoryMap, natureMap, isEquipment } from '@/types/inventory'
import type { Inventory, InventoryCategory, InventoryRecord, RecordType, ItemNature } from '@/types'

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
  nature: 'consumable' as ItemNature,
  quantity: 0,
  unit: 'kg',
  warningThreshold: 10,
  supplier: '',
  purchaseDate: '',
  expiryDate: '',
  usageCount: 0,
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

const isItemExpired = (item: Inventory): boolean => {
  if (!item.expiryDate) return false
  return item.expiryDate < new Date().toISOString().split('T')[0]
}

const recordColumns = [
  { title: '类型', dataIndex: 'type', slotName: 'type', width: 80 },
  { title: '来源', dataIndex: 'source', slotName: 'source', width: 80 },
  { title: '数量', dataIndex: 'quantity', width: 100 },
  { title: '操作人', dataIndex: 'operator', width: 100 },
  { title: '日期', dataIndex: 'date', width: 120 },
  { title: '备注', dataIndex: 'remark' }
]

function openModal(item?: Inventory) {
  editingItem.value = item || null
  formData.value = item
    ? {
        name: item.name,
        category: item.category,
        nature: item.nature,
        quantity: item.quantity,
        unit: item.unit,
        warningThreshold: item.warningThreshold,
        supplier: item.supplier,
        purchaseDate: item.purchaseDate,
        expiryDate: item.expiryDate || '',
        usageCount: item.usageCount || 0,
        remark: item.remark || ''
      }
    : {
        name: '', category: 'seed', nature: 'consumable', quantity: 0, unit: 'kg',
        warningThreshold: 10, supplier: '', purchaseDate: '', expiryDate: '',
        usageCount: 0, remark: ''
      }
  modalVisible.value = true
}

function onCategoryChange(category: InventoryCategory) {
  formData.value.nature = (isEquipment(category) ? 'equipment' : 'consumable') as ItemNature
}

async function handleSubmit() {
  if (!formData.value.name || !formData.value.purchaseDate) {
    Message.warning('请填写必填项')
    return
  }
  try {
    const submitData = {
      ...formData.value,
      nature: (isEquipment(formData.value.category) ? 'equipment' : 'consumable') as ItemNature
    }
    if (editingItem.value) {
      await store.updateItem(editingItem.value.id, submitData)
    } else {
      await store.addItem(submitData)
    }
    Message.success('操作成功')
    modalVisible.value = false
  } catch (e: any) {
    Message.error(e?.message || '操作失败')
  }
}

function openStockModal(item: Inventory, type: RecordType) {
  if (isEquipment(item.category) && type === 'out') {
    Message.warning('农具不能出库扣减数量，只能登记使用次数')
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
      remark: stockForm.value.remark
    }
    stockType.value === 'in' ? await store.stockIn(data) : await store.stockOut(data)
    Message.success(`${stockType.value === 'in' ? '入库' : '出库'}成功`)
    stockModalVisible.value = false
  } catch (e: any) {
    Message.error(e?.message || '操作失败')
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
      } catch (e: any) {
        Message.error(e?.message || '删除失败')
      }
    }
  })
}

const warningCount = computed(() =>
  store.items.filter(i => !isEquipment(i.category) && i.quantity <= i.warningThreshold).length
)

const expiredCount = computed(() => store.expiredItems.length)

onMounted(async () => {
  await store.fetchItems()
  await store.fetchRecords()
})
</script>

<template>
  <div class="page-container">
    <div class="page-header">
      <h2>📦 农资库存</h2>
      <Space>
        <Badge v-if="warningCount > 0" :count="warningCount" :max-count="99">
          <Tag color="orange">⚠️ 库存预警 {{ warningCount }} 项</Tag>
        </Badge>
        <Badge v-if="expiredCount > 0" :count="expiredCount" :max-count="99">
          <Tag color="red">⏰ 已过期 {{ expiredCount }} 项</Tag>
        </Badge>
        <Button type="primary" @click="openModal()">+ 新增农资</Button>
      </Space>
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
      <div v-for="item in filteredItems" :key="item.id" class="inventory-card" :class="{ 'expired-card': isItemExpired(item) }">
        <div class="card-header">
          <div class="category-tag" :style="{ backgroundColor: inventoryCategoryMap[item.category].color + '20', color: inventoryCategoryMap[item.category].color }">
            {{ inventoryCategoryMap[item.category].icon }} {{ inventoryCategoryMap[item.category].label }}
          </div>
          <div class="header-tags">
            <Tag v-if="item.nature === 'equipment'" size="small" color="gray">🔧 农具</Tag>
            <Tag v-else size="small" color="green">消耗品</Tag>
            <Tag v-if="isItemExpired(item)" color="red" size="small">⏰ 已过期</Tag>
            <Tag v-else-if="!isEquipment(item.category) && item.quantity <= item.warningThreshold" color="red" size="small">⚠️ 预警</Tag>
          </div>
        </div>
        <div class="card-name">{{ item.name }}</div>
        <div class="quantity-display">
          <template v-if="isEquipment(item.category)">
            <span class="quantity-number">{{ item.quantity }}</span>
            <span class="quantity-unit">{{ item.unit }}</span>
          </template>
          <template v-else>
            <span class="quantity-number" :class="{ 'quantity-warning': item.quantity <= item.warningThreshold }">{{ item.quantity }}</span>
            <span class="quantity-unit">{{ item.unit }}</span>
          </template>
        </div>
        <div v-if="isEquipment(item.category)" class="usage-count">
          🔧 使用次数: <strong>{{ item.usageCount || 0 }}</strong> 次
        </div>
        <div class="card-info">
          <div>供应商：{{ item.supplier || '-' }}</div>
          <div>采购日期：{{ item.purchaseDate }}</div>
          <div v-if="item.expiryDate" :class="{ 'expiry-warn': isItemExpired(item) }">
            有效期：{{ item.expiryDate }}
          </div>
        </div>
        <div class="card-actions">
          <template v-if="isEquipment(item.category)">
            <Button size="small" type="outline" @click="openModal(item)">编辑</Button>
            <Button size="small" type="outline" status="danger" @click="handleDelete(item)">删除</Button>
            <Button size="small" type="text" @click="currentItem = item; recordDrawerVisible = true">记录</Button>
          </template>
          <template v-else>
            <Button size="small" type="outline" status="success" @click="openStockModal(item, 'in')">入库</Button>
            <Button size="small" type="outline" status="warning" @click="openStockModal(item, 'out')">出库</Button>
            <Button size="small" type="outline" @click="openModal(item)">编辑</Button>
            <Button size="small" type="outline" status="danger" @click="handleDelete(item)">删除</Button>
            <Button size="small" type="text" @click="currentItem = item; recordDrawerVisible = true">记录</Button>
          </template>
        </div>
      </div>
    </div>

    <Alert v-if="expiredCount > 0" type="error" style="margin-bottom: 16px">
      ⏰ 有 {{ expiredCount }} 项农资已过期，采收时过期农资将被阻止使用。
    </Alert>

    <Modal v-model:visible="modalVisible" :title="editingItem ? '编辑农资' : '新增农资'" @ok="handleSubmit">
      <Form :model="formData" layout="vertical">
        <Form.Item label="名称" required><Input v-model="formData.name" /></Form.Item>
        <Row :gutter="12">
          <Col :span="12">
            <Form.Item label="分类">
              <Select v-model="formData.category" :options="categoryOptions" @change="onCategoryChange" />
            </Form.Item>
          </Col>
          <Col :span="12">
            <Form.Item label="性质">
              <Tag :color="natureMap[formData.nature].color">{{ natureMap[formData.nature].label }}</Tag>
              <span style="font-size: 12px; color: #999; margin-left: 8px">
                {{ formData.nature === 'equipment' ? '仅登记使用次数，不扣数量' : '采收时按比例扣减库存' }}
              </span>
            </Form.Item>
          </Col>
        </Row>
        <Row :gutter="12">
          <Col :span="12">
            <Form.Item :label="isEquipment(formData.category) ? '数量（件/把/台）' : '数量'">
              <InputNumber v-model="formData.quantity" :min="0" style="width: 100%" />
            </Form.Item>
          </Col>
          <Col :span="12">
            <Form.Item label="单位"><Input v-model="formData.unit" /></Form.Item>
          </Col>
        </Row>
        <Row v-if="isEquipment(formData.category)" :gutter="12">
          <Col :span="12">
            <Form.Item label="已使用次数">
              <InputNumber v-model="formData.usageCount" :min="0" style="width: 100%" />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item v-else label="预警阈值"><InputNumber v-model="formData.warningThreshold" :min="0" style="width: 100%" /></Form.Item>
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
          <InputNumber
            v-model="stockForm.quantity"
            :min="1"
            :max="stockType === 'out' ? currentItem?.quantity : undefined"
            style="width: 100%"
          />
        </Form.Item>
        <Form.Item label="操作人" required><Input v-model="stockForm.operator" /></Form.Item>
        <Form.Item label="备注"><Textarea v-model="stockForm.remark" :rows="2" /></Form.Item>
      </Form>
    </Modal>

    <Drawer v-model:visible="recordDrawerVisible" title="出入库记录" width="640px">
      <Table :data="itemRecords" :columns="recordColumns" :pagination="false">
        <template #type="{ record }">
          <Tag :color="record.type === 'in' ? 'green' : 'orange'">{{ record.type === 'in' ? '入库' : '出库' }}</Tag>
        </template>
        <template #source="{ record }">
          <Tag v-if="record.source === 'harvest'" size="small" color="arcoblue">采收扣减</Tag>
          <Tag v-else size="small" color="gray">手动</Tag>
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
  border: 2px solid transparent;
  &:hover { box-shadow: @shadow-md; transform: translateY(-4px); }

  &.expired-card {
    border-color: rgba(229, 57, 53, 0.3);
    background: rgba(229, 57, 53, 0.03);
  }
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;

  .header-tags {
    display: flex;
    gap: 4px;
  }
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
  margin-bottom: 8px;
}

.quantity-number {
  font-family: @font-family-serif;
  font-size: 36px;
  font-weight: 700;
  color: @primary-color;
  line-height: 1;

  &.quantity-warning {
    color: @danger-color;
  }
}

.quantity-unit {
  font-size: 14px;
  color: @text-secondary;
}

.usage-count {
  font-size: 13px;
  color: @text-secondary;
  margin-bottom: 12px;
  padding: 6px 10px;
  background: rgba(141, 110, 99, 0.08);
  border-radius: @radius-sm;

  strong {
    color: #8D6E63;
    font-size: 16px;
  }
}

.card-info {
  border-top: 1px solid @border-color;
  padding-top: 12px;
  margin-bottom: 16px;
  font-size: 13px;
  color: @text-secondary;
  div { margin-bottom: 4px; }

  .expiry-warn {
    color: @danger-color;
    font-weight: 600;
  }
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