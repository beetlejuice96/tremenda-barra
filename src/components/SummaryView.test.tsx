import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { BarSale } from '../types'
import { SummaryView } from './SummaryView'

const SALES: BarSale[] = [
  {
    id: '1',
    edition_id: 'e1',
    edition_day_id: 'd1',
    ticket_id: 't1',
    product_id: 'p1',
    quantity: 2,
    unit_price: 5500,
    price_type: 'public',
    voided_at: null,
    created_at: '2026-12-19T18:00:00Z',
    bar_product: { name: 'Tremenda Pomelo', category: 'Con alcohol', cost: null },
  },
  {
    id: '2',
    edition_id: 'e1',
    edition_day_id: 'd1',
    ticket_id: 't2',
    product_id: 'p2',
    quantity: 1,
    unit_price: 3000,
    price_type: 'vendor',
    voided_at: null,
    created_at: '2026-12-19T18:05:00Z',
    bar_product: { name: 'Coca Cola', category: 'Sin alcohol', cost: null },
    pending: true,
  },
]

describe('SummaryView', () => {
  it('muestra métricas, desglose y permite anular en 2 toques', async () => {
    const user = userEvent.setup()
    const onVoidTicket = vi.fn()

    render(
      <SummaryView
        editionName="Diciembre"
        dayLabel="Sáb 19"
        sales={SALES}
        isLoading={false}
        onVoidTicket={onVoidTicket}
      />,
    )

    expect(screen.getByText('Diciembre · Sáb 19')).toBeInTheDocument()
    expect(screen.getByText('$14.000')).toBeInTheDocument()
    expect(screen.getByText('2 ventas')).toBeInTheDocument()
    expect(screen.getByText('3 unidades')).toBeInTheDocument()
    expect(screen.getByText('Por categoría')).toBeInTheDocument()
    expect(screen.getByText('Qué se vendió')).toBeInTheDocument()
    expect(screen.getByText('Pendiente')).toBeInTheDocument()

    const voidButtons = screen.getAllByRole('button', { name: 'Anular' })
    await user.click(voidButtons[0]!)
    expect(onVoidTicket).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Sí, anular' }))
    expect(onVoidTicket).toHaveBeenCalledWith('t2')
  })
})
