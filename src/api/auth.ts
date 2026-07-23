import { request } from '@/utils/request'
import type { LoginRequest, LoginResponse, User } from '@/types'

export function login(data: LoginRequest): Promise<LoginResponse> {
  return request<LoginResponse>({
    url: '/auth/login',
    method: 'post',
    data
  })
}

export function logout(): Promise<void> {
  return request<void>({
    url: '/auth/logout',
    method: 'post'
  })
}

export function getUserInfo(): Promise<User> {
  return request<User>({
    url: '/auth/userinfo',
    method: 'get'
  })
}
