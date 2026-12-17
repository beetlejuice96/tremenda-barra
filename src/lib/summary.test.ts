import { describe, expect, it } from 'vitest'
import { computeBarSummary } from './summary'
import type { BarSale } from '../types'

const sampleSales: BarSale[] = [
  {
    id: '1',
    edition_id: 'e1',
    edition_day_id: 'd1',
    ticket_id: 't1',
    product_id: 'p-pomelo',
    quantity: 2,
    unit_price: 5500,
    price_type: 'public',
    voided_at: null,
    created_at: '2026-12-19T18:00:00Z',
    bar_product: { name: 'Tremenda Pomelo', category: 'Con alcohol', cost: 2000 },
  },
  {
    id: '2',
    edition_id: 'e1',
    edition_day_id: 'd1',
    ticket_id: 't1',
    product_id: 'p-coca',
    quantity: 1,
    unit_price: 3500,
    price_type: 'public',
    voided_at: null,
    created_at: '2026-12-19T18:00:00Z',
    bar_product: { name: 'Coca Cola', category: 'Sin alcohol', cost: null },
  },
  {
    id: '3',
    edition_id: 'e1',
    edition_day_id: 'd1',
    ticket_id: 't2',
    product_id: 'p-coca',
    quantity: 3,
    unit_price: 3000,
    price_type: 'vendor',
    voided_at: null,
    created_at: '2026-12-19T18:10:00Z',
    bar_product: { name: 'Coca Cola', category: 'Sin alcohol', cost: null },
  },
  {
    id: '4',
    edition_id: 'e1',
    edition_day_id: 'd1',
    ticket_id: 't3-void',
    product_id: 'p-pomelo',
    quantity: 4,
    unit_price: 5500,
    price_type: 'public',
    voided_at: '2026-12-19T18:20:00Z',
    created_at: '2026-12-19T18:15:00Z',
    bar_product: { name: 'Tremenda Pomelo', category: 'Con alcohol', cost: 2000 },
  },
]

describe('computeBarSummary', () => {
  it('calcula recaudado, tickets, unidades, splits, categorías, productos y ganancia parcial', () => {
    const summary = computeBarSummary(sampleSales)

    // t1 = 11000 + 3500 = 14500; t2 = 9000; t3 anulado se excluye
    expect(summary.revenue).toBe(23500)
    expect(summary.ticketCount).toBe(2)
    expect(summary.units).toBe(6)
    expect(summary.byPriceType).toEqual({ public: 14500, vendor: 9000 })

    expect(summary.byCategory).toEqual([
      { category: 'Sin alcohol', units: 4, total: 12500 },
      { category: 'Con alcohol', units: 2, total: 11000 },
    ])

    expect(summary.byProduct).toEqual([
      { productId: 'p-coca', name: 'Coca Cola', units: 4, total: 12500 },
      { productId: 'p-pomelo', name: 'Tremenda Pomelo', units: 2, total: 11000 },
    ])

    expect(summary.profit).toEqual({
      knownLinesCount: 1,
      totalActiveLinesCount: 3,
      amount: 7000, // 2 * (5500 - 2000)
    })

    expect(summary.recentTickets).toHaveLength(3)
    expect(summary.recentTickets[0]).toMatchObject({
      ticketId: 't3-void',
      total: 22000,
      itemsCount: 4,
      voidedAt: '2026-12-19T18:20:00Z',
    })
    expect(summary.recentTickets[2]).toMatchObject({
      ticketId: 't1',
      total: 14500,
      itemsCount: 3,
      summaryText: '2× Tremenda Pomelo, 1× Coca Cola',
    })
  })
})
