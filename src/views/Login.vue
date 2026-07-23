<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Form, Input, Button, Message } from '@arco-design/web-vue'
import { IconUser, IconLock } from '@arco-design/web-vue/es/icon'
import { useAuthStore } from '@/stores'
import type { LoginRequest } from '@/types'

const router = useRouter()
const authStore = useAuthStore()

const formRef = ref<InstanceType<typeof Form> | null>(null)
const formModel = reactive<LoginRequest>({
  username: 'admin',
  password: '123456'
})

const rules = {
  username: [
    { required: true, message: '请输入账号' }
  ],
  password: [
    { required: true, message: '请输入密码' }
  ]
}

async function handleLogin() {
  try {
    await formRef.value?.validate()
    await authStore.login(formModel)
    Message.success('登录成功')
    router.push('/dashboard')
  } catch (err: any) {
    if (err.message) {
      Message.error(err.message)
    }
  }
}
</script>

<template>
  <div class="login-container">
    <div class="login-card">
      <div class="logo-section">
        <div class="logo-icon">🌾</div>
        <h1 class="title">智慧农场管理系统</h1>
        <p class="subtitle">Smart Farm Management System</p>
      </div>

      <Form
        ref="formRef"
        :model="formModel"
        :rules="rules"
        layout="vertical"
        class="login-form"
      >
        <Form.Item field="username" label="账号">
          <Input
            v-model="formModel.username"
            placeholder="请输入账号"
            size="large"
          >
            <template #prefix>
              <IconUser />
            </template>
          </Input>
        </Form.Item>

        <Form.Item field="password" label="密码">
          <Input.Password
            v-model="formModel.password"
            placeholder="请输入密码"
            size="large"
            @enter="handleLogin"
          >
            <template #prefix>
              <IconLock />
            </template>
          </Input.Password>
        </Form.Item>

        <Button
          type="primary"
          size="large"
          long
          :loading="authStore.loading"
          @click="handleLogin"
          class="login-btn"
        >
          {{ authStore.loading ? '登录中...' : '登 录' }}
        </Button>
      </Form>

      <div class="footer">
        <p>© 2024 智慧农场管理系统 | 科学种植 · 智慧管理</p>
      </div>
    </div>

    <div class="decoration">
      <div class="leaf leaf-1">🍃</div>
      <div class="leaf leaf-2">🌿</div>
      <div class="leaf leaf-3">🍀</div>
    </div>
  </div>
</template>

<style lang="less" scoped>
@import '@/assets/styles/theme.less';

.login-container {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, @primary-dark 0%, @primary-color 50%, @primary-light 100%);
  position: relative;
  overflow: hidden;
  padding: 20px;
}

.decoration {
  position: absolute;
  width: 100%;
  height: 100%;
  pointer-events: none;
  overflow: hidden;
}

.leaf {
  position: absolute;
  font-size: 48px;
  opacity: 0.15;
  animation: float 6s ease-in-out infinite;
}

.leaf-1 {
  top: 10%;
  left: 10%;
  animation-delay: 0s;
}

.leaf-2 {
  top: 60%;
  right: 15%;
  animation-delay: 2s;
}

.leaf-3 {
  bottom: 15%;
  left: 20%;
  animation-delay: 4s;
}

@keyframes float {
  0%, 100% {
    transform: translateY(0) rotate(0deg);
  }
  50% {
    transform: translateY(-20px) rotate(10deg);
  }
}

.login-card {
  background: @bg-card;
  border-radius: @radius-xl;
  padding: 48px 40px;
  width: 100%;
  max-width: 420px;
  box-shadow: @shadow-lg;
  position: relative;
  z-index: 10;
  animation: slideUp 0.5s ease-out;
}

@keyframes slideUp {
  from {
    opacity: 0;
    transform: translateY(30px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.logo-section {
  text-align: center;
  margin-bottom: 32px;
}

.logo-icon {
  width: 80px;
  height: 80px;
  margin: 0 auto 16px;
  background: linear-gradient(135deg, @primary-light, @primary-color);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 40px;
  box-shadow: 0 4px 20px rgba(46, 125, 50, 0.3);
}

.title {
  font-size: 24px;
  font-weight: 600;
  color: @text-primary;
  margin: 0 0 8px;
  font-family: @font-family-serif;
}

.subtitle {
  font-size: 13px;
  color: @text-secondary;
  margin: 0;
  letter-spacing: 1px;
}

.login-form {
  :deep(.arco-form-item-label) {
    font-weight: 500;
    color: @text-primary;
  }

  :deep(.arco-input-wrapper) {
    border-radius: @radius-md;
  }

  :deep(.arco-input),
  :deep(.arco-input-password) {
    height: 44px;
  }
}

.login-btn {
  margin-top: 8px;
  height: 46px;
  font-size: 16px;
  font-weight: 500;
  border-radius: @radius-md;
  background: linear-gradient(135deg, @primary-color, @primary-light);
  border: none;

  &:hover {
    background: linear-gradient(135deg, @primary-dark, @primary-color);
    transform: translateY(-1px);
    box-shadow: 0 4px 12px rgba(46, 125, 50, 0.3);
  }

  transition: all @transition-normal;
}

.footer {
  margin-top: 24px;
  text-align: center;

  p {
    font-size: 12px;
    color: @text-disabled;
    margin: 0;
  }
}
</style>
