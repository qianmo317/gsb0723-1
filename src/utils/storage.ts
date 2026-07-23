const TOKEN_KEY = 'farm_token'
const USER_KEY = 'farm_user'

export const storage = {
  setToken(token: string) {
    localStorage.setItem(TOKEN_KEY, token)
  },
  getToken(): string | null {
    return localStorage.getItem(TOKEN_KEY)
  },
  removeToken() {
    localStorage.removeItem(TOKEN_KEY)
  },
  setUser(user: any) {
    localStorage.setItem(USER_KEY, JSON.stringify(user))
  },
  getUser<T>(): T | null {
    const data = localStorage.getItem(USER_KEY)
    return data ? JSON.parse(data) : null
  },
  removeUser() {
    localStorage.removeItem(USER_KEY)
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
  }
}
