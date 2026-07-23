<script setup lang="ts">
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { Message } from '@arco-design/web-vue'
import SideMenu from './SideMenu.vue'
import Header from './Header.vue'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()
const router = useRouter()

onMounted(async () => {
  try {
    await authStore.checkAuth()
  } catch (err: any) {
    Message.error(err.message || '登录已过期，请重新登录')
    router.push('/login')
  }
})
</script>

<template>
  <div class="main-layout">
    <SideMenu />
    <div class="content-wrapper">
      <Header />
      <main class="main-content">
        <router-view v-slot="{ Component }">
          <transition name="fade" mode="out-in">
            <component :is="Component" />
          </transition>
        </router-view>
      </main>
    </div>
  </div>
</template>

<style scoped lang="less">
@import '@/assets/styles/theme.less';

.main-layout {
  display: flex;
  min-height: 100vh;
  background: @bg-color;
}

.content-wrapper {
  flex: 1;
  margin-left: 240px;
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

.main-content {
  flex: 1;
}
</style>
