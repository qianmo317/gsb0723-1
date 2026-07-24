import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import Login from '@/views/Login.vue'
import MainLayout from '@/components/layout/MainLayout.vue'
import { storage } from '@/utils/storage'

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'Login',
    component: Login,
    meta: { title: '登录', requiresAuth: false }
  },
  {
    path: '/',
    component: MainLayout,
    meta: { requiresAuth: true },
    children: [
      {
        path: '',
        redirect: '/dashboard'
      },
      {
        path: 'dashboard',
        name: 'Dashboard',
        component: () => import('@/views/Dashboard.vue'),
        meta: { title: '仪表盘', icon: '📊' }
      },
      {
        path: 'plots',
        name: 'Plots',
        component: () => import('@/views/Plots.vue'),
        meta: { title: '地块管理', icon: '🗺️' }
      },
      {
        path: 'planting',
        name: 'Planting',
        component: () => import('@/views/Planting.vue'),
        meta: { title: '种植计划', icon: '🌱' }
      },
      {
        path: 'inventory',
        name: 'Inventory',
        component: () => import('@/views/Inventory.vue'),
        meta: { title: '农资库存', icon: '📦' }
      },
      {
        path: 'harvest',
        name: 'Harvest',
        component: () => import('@/views/Harvest.vue'),
        meta: { title: '采收记录', icon: '🌾' }
      },
      {
        path: 'cost-report',
        name: 'CostReport',
        component: () => import('@/views/CostReport.vue'),
        meta: { title: '成本报表', icon: '📊' }
      }
    ]
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach((to, _from, next) => {
  const token = storage.getToken()
  const requiresAuth = to.matched.some(record => record.meta.requiresAuth)

  if (requiresAuth && !token) {
    next('/login')
  } else if (to.path === '/login' && token) {
    next('/dashboard')
  } else {
    next()
  }
})

export default router
