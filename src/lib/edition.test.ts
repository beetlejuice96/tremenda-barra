import { describe, expect, it } from 'vitest'
import { getSelectableDays, pickDefaultDay, pickDefaultEdition } from './edition'
import type { Edition } from '../types'

function makeEdition(
  id: string,
  date: string,
  status: Edition['status'],
  days: { id: string; date: string; cancelled_at?: string | null }[],
): Edition {
  return {
    id,
    name: `Edición ${id}`,
    date,
    status,
    edition_day: days.map((d) => ({
      id: d.id,
      edition_id: id,
      date: d.date,
      cancelled_at: d.cancelled_at ?? null,
    })),
  }
}

describe('pickDefaultEdition', () => {
  it('prioriza la edición con status active sobre ediciones futuras o pasadas', () => {
    const past = makeEdition('past', '2026-10-01', 'closed', [{ id: 'd1', date: '2026-10-01' }])
    const active = makeEdition('active', '2026-12-10', 'active', [
      { id: 'd2', date: '2026-12-10' },
    ])
    const upcoming = makeEdition('next', '2027-01-15', 'planned', [
      { id: 'd3', date: '2027-01-15' },
    ])

    expect(pickDefaultEdition([upcoming, past, active], '2026-12-10')?.id).toBe('active')
  })

  it('elige la próxima edición no cancelada más cercana cuando no hay active', () => {
    const cancelledSoon = makeEdition('canc', '2026-12-18', 'cancelled', [
      { id: 'd1', date: '2026-12-18' },
    ])
    const far = makeEdition('far', '2027-02-10', 'planned', [{ id: 'd2', date: '2027-02-10' }])
    const near = makeEdition('near', '2026-12-20', 'planned', [
      { id: 'd3', date: '2026-12-20' },
    ])

    expect(pickDefaultEdition([far, cancelledSoon, near], '2026-12-17')?.id).toBe('near')
  })

  it('hace fallback a la última edición no cancelada si todas ya pasaron', () => {
    const older = makeEdition('older', '2026-09-01', 'closed', [{ id: 'd1', date: '2026-09-01' }])
    const recent = makeEdition('recent', '2026-11-15', 'closed', [
      { id: 'd2', date: '2026-11-15' },
    ])
    const cancelledLatest = makeEdition('canc', '2026-12-01', 'cancelled', [
      { id: 'd3', date: '2026-12-01' },
    ])

    expect(pickDefaultEdition([older, cancelledLatest, recent], '2026-12-17')?.id).toBe(
      'recent',
    )
  })

  it('devuelve null ante lista vacía', () => {
    expect(pickDefaultEdition([], '2026-12-17')).toBeNull()
  })
})

describe('getSelectableDays y pickDefaultDay', () => {
  it('filtra días cancelados y ordena ascendente', () => {
    const ed = makeEdition('e1', '2026-12-19', 'active', [
      { id: 'd2', date: '2026-12-20' },
      { id: 'd1', date: '2026-12-19', cancelled_at: '2026-12-18T10:00:00Z' },
      { id: 'd3', date: '2026-12-21' },
    ])

    expect(getSelectableDays(ed).map((d) => d.id)).toEqual(['d2', 'd3'])
  })

  it('elige el día que coincide con hoy, luego el próximo, y si pasaron todos el último', () => {
    const ed = makeEdition('e1', '2026-12-19', 'active', [
      { id: 'd2', date: '2026-12-20' },
      { id: 'd1', date: '2026-12-19' },
    ])

    expect(pickDefaultDay(ed, '2026-12-20')?.id).toBe('d2')
    expect(pickDefaultDay(ed, '2026-12-15')?.id).toBe('d1')
    expect(pickDefaultDay(ed, '2026-12-25')?.id).toBe('d2')
  })

  it('funciona con una edición de un solo día', () => {
    const ed = makeEdition('e1', '2026-12-19', 'active', [{ id: 'only', date: '2026-12-19' }])
    expect(pickDefaultDay(ed, '2026-12-19')?.id).toBe('only')
  })
})
