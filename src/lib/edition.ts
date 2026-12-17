import { localTodayIso } from './format'
import type { Edition, EditionDay } from '../types'

/**
 * Elige la edición por defecto al abrir la app:
 * 1) edición con estado `active` (priorizando la que tenga días),
 * 2) próxima edición no cancelada con fecha >= hoy (la más cercana),
 * 3) última edición no cancelada (por fecha desc),
 * 4) la primera disponible en la lista.
 */
export function pickDefaultEdition(
  editions: Edition[],
  todayIso = localTodayIso(),
): Edition | null {
  if (editions.length === 0) return null

  const active =
    editions.find((e) => e.status === 'active' && e.edition_day.length > 0) ??
    editions.find((e) => e.status === 'active')
  if (active) return active

  const nonCancelled = editions.filter((e) => e.status !== 'cancelled')
  const upcoming = [...nonCancelled]
    .filter((e) => e.date >= todayIso)
    .sort((a, b) => a.date.localeCompare(b.date))

  const nextUpcoming =
    upcoming.find((e) => e.edition_day.length > 0) ?? upcoming[0]
  if (nextUpcoming) return nextUpcoming

  const latest = [...nonCancelled].sort((a, b) => b.date.localeCompare(a.date))
  return latest.find((e) => e.edition_day.length > 0) ?? latest[0] ?? editions[0]
}

export function getSelectableDays(edition: Edition | null): EditionDay[] {
  if (!edition) return []
  const sorted = [...edition.edition_day].sort((a, b) => a.date.localeCompare(b.date))
  const active = sorted.filter((d) => d.cancelled_at == null)
  return active.length > 0 ? active : sorted
}

export function pickDefaultDay(
  edition: Edition | null,
  todayIso = localTodayIso(),
): EditionDay | null {
  const days = getSelectableDays(edition)
  if (days.length === 0) return null
  return (
    days.find((d) => d.date === todayIso) ??
    days.find((d) => d.date >= todayIso) ??
    days[days.length - 1]
  )
}
