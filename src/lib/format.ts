const WEEKDAYS_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] as const

export function pesos(amount: number | null | undefined): string {
  if (amount == null || Number.isNaN(Number(amount))) return '—'
  const rounded = Math.round(Number(amount))
  if (rounded < 0) {
    return '-$' + Math.abs(rounded).toLocaleString('es-AR')
  }
  return '$' + rounded.toLocaleString('es-AR')
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

export function formatDayShort(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)
  if (!match) return isoDate
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)
  const weekday = WEEKDAYS_SHORT[date.getDay()] ?? ''
  return `${weekday} ${day}`
}

export function localTodayIso(now = new Date()): string {
  const y = String(now.getFullYear())
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
