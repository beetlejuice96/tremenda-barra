const CACHE_PREFIX = 'tremenda-barra:v1:'

export function readCached<T>(key: string): T | undefined {
  try {
    if (typeof localStorage === 'undefined') return undefined
    const raw = localStorage.getItem(CACHE_PREFIX + key)
    if (!raw) return undefined
    return JSON.parse(raw) as T
  } catch {
    return undefined
  }
}

export function writeCached<T>(key: string, value: T): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(value))
  } catch {
    // Ignorar errores de cuota o modo privado restrictivo.
  }
}

export function clearBarCache(): void {
  try {
    if (typeof localStorage === 'undefined') return
    const toRemove: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k && k.startsWith(CACHE_PREFIX)) toRemove.push(k)
    }
    for (const k of toRemove) localStorage.removeItem(k)
  } catch {
    // Ignorar errores de acceso al almacenamiento.
  }
}
