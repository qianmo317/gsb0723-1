export interface User {
  id: string
  username: string
  password: string
  role: 'admin'
  avatar?: string
  name?: string
  createdAt?: string
}

export interface LoginRequest {
  username: string
  password: string
}

export interface LoginResponse {
  token: string
  user: User
}

export interface ApiResponse<T> {
  code: number
  message: string
  data: T
}
