import { createApp } from 'vue'
import { createPinia } from 'pinia'
import ArcoVue from '@arco-design/web-vue'
import { Message } from '@arco-design/web-vue'
import '@arco-design/web-vue/dist/arco.less'
import './assets/styles/global.less'
import App from './App.vue'
import router from './router'
import { setupMock } from './mock'

async function bootstrap() {
  try {
    await setupMock()

    const app = createApp(App)
    const pinia = createPinia()

    app.use(pinia)
    app.use(router)
    app.use(ArcoVue)

    app.mount('#app')
  } catch (err) {
    console.error('应用初始化失败:', err)
    Message.error('应用初始化失败，请刷新页面重试')
  }
}

bootstrap()
