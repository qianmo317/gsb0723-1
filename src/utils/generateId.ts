export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 9)
}

export function generateIdWithPrefix(prefix: string): string {
  return `${prefix}_${generateId()}`
}
