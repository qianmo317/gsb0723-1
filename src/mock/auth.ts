import Mock from 'mockjs'
import type { User, LoginRequest, LoginResponse, ApiResponse } from '@/types'
import { useIndexedDB } from '@/composables/useIndexedDB'
import { generateId } from '@/utils/generateId'

const { add, getByIndex, getAll, checkAndInitialize } = useIndexedDB()

const defaultAdmin: User = {
  id: generateId(),
  username: 'admin',
  password: '123456',
  role: 'admin',
  name: '农场管理员',
  avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=admin',
  createdAt: new Date().toISOString()
}

async function initializeMockData() {
  const users = await getAll<User>('users')
  if (users.length === 0) {
    await add<User>('users', defaultAdmin)
  }
}

let cachedUsers: User[] = []
let currentToken: string | null = null

async function preloadUsers() {
  try {
    cachedUsers = await getAll<User>('users')
  } catch (e) {
    console.error('preloadUsers error:', e)
  }
}

export function setupAuthMock() {
  checkAndInitialize(initializeMockData)
  preloadUsers()

  const savedToken = localStorage.getItem('farm_token')
  if (savedToken && savedToken.startsWith('mock_token_')) {
    currentToken = savedToken
  }

  Mock.mock('/api/auth/login', 'post', function(options: any) {
    const body: LoginRequest = JSON.parse(options.body)
    const users = cachedUsers.filter(u => u.username === body.username)

    if (users.length === 0) {
      return {
        code: 401,
        message: '用户名或密码错误',
        data: null
      } as ApiResponse<null>
    }

    const user = users[0]
    if (user.password !== body.password) {
      return {
        code: 401,
        message: '用户名或密码错误',
        data: null
      } as ApiResponse<null>
    }

    const token = 'mock_token_' + generateId()
    currentToken = token
    const { password, ...userWithoutPassword } = user

    return {
      code: 200,
      message: '登录成功',
      data: {
        token,
        user: userWithoutPassword
      }
    } as ApiResponse<LoginResponse>
  })

  Mock.mock('/api/auth/logout', 'post', function() {
    currentToken = null
    return {
      code: 200,
      message: '登出成功',
      data: null
    } as ApiResponse<null>
  })

  Mock.mock('/api/auth/userinfo', 'get', function() {
    if (!currentToken || !currentToken.startsWith('mock_token_')) {
      return {
        code: 401,
        message: '未登录或登录已过期',
        data: null
      } as ApiResponse<null>
    }

    const users = cachedUsers.filter(u => u.username === 'admin')
    if (users.length === 0) {
      return {
        code: 404,
        message: '用户不存在',
        data: null
      } as ApiResponse<null>
    }

    const { password, ...userWithoutPassword } = users[0]
    return {
      code: 200,
      message: '获取成功',
      data: userWithoutPassword
    } as ApiResponse<Omit<User, 'password'>>
  })
}
