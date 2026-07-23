import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { login, logout, getUserInfo } from '@/api/auth'
import { storage } from '@/utils/storage'
import type { User, LoginRequest } from '@/types'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(storage.getUser<User>())
  const token = ref<string | null>(storage.getToken())
  const loading = ref(false)
  const error = ref<string | null>(null)

  const isLoggedIn = computed(() => !!token.value && !!user.value)

  async function loginAction(data: LoginRequest): Promise<void> {
    loading.value = true
    error.value = null
    try {
      const res = await login(data)
      token.value = res.token
      user.value = res.user
      storage.setToken(res.token)
      storage.setUser(res.user)
    } catch (err: any) {
      error.value = err.message || '登录失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function logoutAction(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      await logout()
    } catch (err: any) {
      console.error('登出接口调用失败:', err)
    } finally {
      token.value = null
      user.value = null
      storage.clear()
      loading.value = false
    }
  }

  async function checkAuth(): Promise<void> {
    if (!token.value) {
      throw new Error('未登录')
    }
    try {
      const res = await getUserInfo()
      user.value = res
      storage.setUser(res)
    } catch (err: any) {
      token.value = null
      user.value = null
      storage.clear()
      throw err
    }
  }

  return {
    user,
    token,
    loading,
    error,
    isLoggedIn,
    login: loginAction,
    logout: logoutAction,
    checkAuth
  }
})
