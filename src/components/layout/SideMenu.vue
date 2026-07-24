<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const route = useRoute()
const router = useRouter()

const menuItems = [
  { path: '/dashboard', title: '仪表盘', icon: '📊' },
  { path: '/plots', title: '地块管理', icon: '🗺️' },
  { path: '/planting', title: '种植计划', icon: '🌱' },
  { path: '/inventory', title: '农资库存', icon: '📦' },
  { path: '/harvest', title: '采收记录', icon: '🌾' },
  { path: '/cost-report', title: '成本报表', icon: '📊' }
]

const activeKey = computed(() => route.path)

function handleMenuClick(path: string) {
  router.push(path)
}
</script>

<template>
  <aside class="side-menu">
    <div class="logo-area">
      <span class="logo-icon">🌾</span>
      <span class="logo-text">农场管家</span>
    </div>
    <nav class="menu-nav">
      <div
        v-for="item in menuItems"
        :key="item.path"
        class="menu-item"
        :class="{ active: activeKey === item.path }"
        @click="handleMenuClick(item.path)"
      >
        <span class="menu-icon">{{ item.icon }}</span>
        <span class="menu-title">{{ item.title }}</span>
      </div>
    </nav>
    <div class="menu-footer">
      <div class="footer-text">智慧农业 · 科学管理</div>
    </div>
  </aside>
</template>

<style scoped lang="less">
@import '@/assets/styles/theme.less';

.side-menu {
  width: 240px;
  height: 100vh;
  background: linear-gradient(180deg, @primary-dark, @primary-color);
  display: flex;
  flex-direction: column;
  position: fixed;
  left: 0;
  top: 0;
  z-index: 100;
  box-shadow: 2px 0 12px rgba(0, 0, 0, 0.1);
}

.logo-area {
  display: flex;
  align-items: center;
  padding: 24px 20px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);

  .logo-icon {
    font-size: 32px;
    margin-right: 12px;
  }

  .logo-text {
    font-family: @font-family-serif;
    font-size: 20px;
    font-weight: 700;
    color: #fff;
    letter-spacing: 1px;
  }
}

.menu-nav {
  flex: 1;
  padding: 16px 12px;
  overflow-y: auto;
}

.menu-item {
  display: flex;
  align-items: center;
  padding: 12px 16px;
  margin-bottom: 4px;
  border-radius: @radius-md;
  cursor: pointer;
  transition: all @transition-fast;
  color: rgba(255, 255, 255, 0.75);

  &:hover {
    background: rgba(255, 255, 255, 0.1);
    color: #fff;
  }

  &.active {
    background: rgba(255, 255, 255, 0.2);
    color: #fff;
    font-weight: 500;
  }

  .menu-icon {
    font-size: 20px;
    margin-right: 12px;
    width: 24px;
    text-align: center;
  }

  .menu-title {
    font-size: 15px;
  }
}

.menu-footer {
  padding: 20px;
  border-top: 1px solid rgba(255, 255, 255, 0.1);

  .footer-text {
    text-align: center;
    font-size: 12px;
    color: rgba(255, 255, 255, 0.5);
  }
}
</style>
