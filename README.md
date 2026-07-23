# 🌾 智慧农场管理系统

一款面向中小型农场管理者的纯前端应用，帮助农场主高效管理地块、制定种植计划、追踪农资库存、记录采收数据，实现农场数字化运营。

## ✨ 功能特性

### 📊 仪表盘
- 核心数据概览（地块总数、种植面积、库存预警、采收总量）
- 多维度数据图表展示（月度采收趋势、作物分布、库存占比）
- 快捷功能入口

### 🗺️ 地块管理
- 地块信息增删改查
- Leaflet 地图可视化展示
- 地块状态管理（空闲/种植中/已收获/休耕）
- 土壤类型管理

### 🌱 种植计划
- 种植任务制定与管理
- 作物安排与生长周期追踪
- 生长进度可视化
- 状态流转管理

### 📦 农资库存
- 农资分类管理（种子、化肥、农药、农具、其他）
- 库存预警提醒
- 出入库记录追踪
- 供应商信息管理

### 🌾 采收记录
- 采收数据录入与管理
- 多维度产量统计分析
- Chart.js 图表可视化
- 品质等级评估

## 🛠 技术栈

| 技术 | 版本 | 说明 |
|------|------|------|
| Vue | 3.4.x | 渐进式 JavaScript 框架 |
| TypeScript | 5.4.x | 类型安全 |
| Vite | 5.2.x | 下一代前端构建工具 |
| Arco Design Vue | 2.56.x | 企业级 UI 组件库 |
| Pinia | 2.1.x | Vue 状态管理 |
| Vue Router | 4.3.x | 路由管理 |
| Chart.js | 4.4.x | 图表库 |
| vue-chartjs | 5.3.x | Chart.js Vue 封装 |
| Leaflet | 1.9.x | 开源地图库 |
| @vue-leaflet/vue-leaflet | 0.10.x | Leaflet Vue 封装 |
| Mock.js | 1.1.x | 数据模拟 |
| IndexedDB | - | 浏览器本地数据库 |
| Axios | 1.7.x | HTTP 客户端 |
| Less | 4.2.x | CSS 预处理器 |

## 🚀 快速开始

### 环境要求
- Node.js >= 16.0.0
- npm >= 8.0.0

### 安装依赖
```bash
npm install
```

### 启动开发服务器
```bash
npm run dev
```

访问 http://localhost:5173 查看应用

### 构建生产版本
```bash
npm run build
```

### 类型检查
```bash
npm run check
```

## 🔑 默认账号

| 账号 | 密码 | 角色 |
|------|------|------|
| admin | 123456 | 管理员 |

## 📁 项目结构

```
src/
├── api/                    # API 接口层
│   ├── auth.ts            # 认证接口
│   ├── plots.ts           # 地块接口
│   ├── planting.ts        # 种植计划接口
│   ├── inventory.ts       # 库存接口
│   └── harvest.ts         # 采收接口
├── assets/                 # 静态资源
│   └── styles/            # 全局样式
│       ├── theme.less     # 主题变量
│       └── global.less    # 全局样式
├── components/             # 公共组件
│   └── layout/            # 布局组件
│       ├── MainLayout.vue
│       ├── SideMenu.vue
│       └── Header.vue
├── composables/            # 组合式函数
│   └── useIndexedDB.ts    # IndexedDB 封装
├── mock/                   # Mock 数据
│   ├── index.ts           # Mock 入口
│   ├── auth.ts
│   ├── plots.ts
│   ├── planting.ts
│   ├── inventory.ts
│   └── harvest.ts
├── router/                 # 路由配置
│   └── index.ts
├── stores/                 # Pinia 状态
│   ├── auth.ts
│   ├── plots.ts
│   ├── planting.ts
│   ├── inventory.ts
│   └── harvest.ts
├── types/                  # TypeScript 类型
├── utils/                  # 工具函数
│   ├── request.ts         # Axios 封装
│   ├── storage.ts         # 本地存储
│   └── format.ts          # 格式化工具
├── views/                  # 页面组件
│   ├── Login.vue
│   ├── Dashboard.vue
│   ├── Plots.vue
│   ├── Planting.vue
│   ├── Inventory.vue
│   └── Harvest.vue
├── App.vue
└── main.ts
```

## 💾 数据存储

### IndexedDB 数据库
数据库名称：`farm_management_db`

| 表名 | 说明 |
|------|------|
| users | 用户信息 |
| plots | 地块信息 |
| planting_plans | 种植计划 |
| inventories | 农资库存 |
| inventory_records | 出入库记录 |
| harvest_records | 采收记录 |

### 数据持久化
- 所有数据通过 Mock.js 生成初始数据
- 数据自动保存到 IndexedDB
- 刷新页面数据不丢失
- 纯前端实现，无需后端服务

## 🎨 UI 设计

### 设计风格
**农场自然风格**：
- 主色调：农场绿 `#2E7D32`
- 辅助色：大地棕 `#8D6E63`、麦金黄 `#F9A825`、天空蓝 `#4FC3F7`
- 背景色：米白 `#F8F5F0`
- 强调色：番茄红 `#E53935`

### 字体
- 标题：Noto Serif SC（衬线字体）
- 正文：Noto Sans SC（无衬线字体）

## 📱 响应式设计

- **桌面端** (≥1440px)：最佳体验
- **平板端** (≥768px)：自适应布局
- **移动端** (≥375px)：菜单折叠，卡片垂直堆叠

## 🔒 安全特性

- 路由权限守卫
- 登录状态持久化
- Token 自动携带
- 表单验证

## 📄 开源协议

MIT License

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

---

**智慧农场管理系统** · 科学种植 · 智慧管理
