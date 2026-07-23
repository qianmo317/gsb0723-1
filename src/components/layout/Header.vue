<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { Dropdown, Avatar, Space, Message } from '@arco-design/web-vue'
import { IconUser, IconExport, IconSettings } from '@arco-design/web-vue/es/icon'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const pageTitle = computed(() => {
  return route.meta?.title as string || '农场管理系统'
})

const currentTime = computed(() => {
  const now = new Date()
  return now.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long'
  })
})

async function handleLogout() {
  try {
    await authStore.logout()
    Message.success('已退出登录')
    router.replace('/login')
  } catch (e) {
    console.error('退出登录失败:', e)
  }
}
</script>

<template>
  <header class="app-header">
    <div class="header-left">
      <h1 class="page-title">{{ pageTitle }}</h1>
      <span class="current-time">{{ currentTime }}</span>
    </div>
    <div class="header-right">
      <Dropdown>
        <div class="user-info">
          <Avatar :size="36" :style="{ backgroundColor: '#2E7D32' }">
            <template #icon>
              <IconUser />
            </template>
          </Avatar>
          <div class="user-detail">
            <div class="user-name">{{ authStore.user?.name || authStore.user?.username }}</div>
            <div class="user-role">管理员</div>
          </div>
        </div>
        <template #content>
          <Dropdown.Option @click="handleLogout">
            <Space>
              <IconExport />
              退出登录
            </Space>
          </Dropdown.Option>
        </template>
      </Dropdown>
    </div>
  </header>
</template>

<style scoped lang="less">
@import '@/assets/styles/theme.less';

.app-header {
  height: 64px;
  background: #fff;
  border-bottom: 1px solid @border-color;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  position: sticky;
  top: 0;
  z-index: 50;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.04);
}

.header-left {
  display: flex;
  align-items: baseline;
  gap: 20px;

  .page-title {
    font-family: @font-family-serif;
    font-size: 20px;
    font-weight: 600;
    color: @text-primary;
    margin: 0;
  }

  .current-time {
    font-size: 14px;
    color: @text-secondary;
  }
}

.header-right {
  display: flex;
  align-items: center;
}

.user-info {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px 12px;
  border-radius: @radius-md;
  cursor: pointer;
  transition: background @transition-fast;

  &:hover {
    background: @bg-color;
  }

  .user-detail {
    .user-name {
      font-size: 14px;
      font-weight: 500;
      color: @text-primary;
      line-height: 1.3;
    }

    .user-role {
      font-size: 12px;
      color: @text-secondary;
      line-height: 1.3;
    }
  }
}
</style>
