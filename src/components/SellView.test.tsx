import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { BarProduct } from '../types'
import { SellView } from './SellView'

const PRODUCTS: BarProduct[] = [
  {
    id: 'p-pomelo',
    category: 'Con alcohol',
    name: 'Tremenda Pomelo',
    description: 'Amargo Obrero, gaseosa pomelo y mucho hielo',
    public_price: 5500,
    vendor_price: 5000,
    cost: null,
    is_active: true,
    sort_order: 60,
  },
  {
    id: 'p-promo',
    category: 'Promos',
    name: '2 bebidas con alcohol',
    description: 'Tragos, cervezas o una de cada una',
    public_price: 10000,
    vendor_price: 9000,
    cost: null,
    is_active: true,
    sort_order: 30,
  },
  {
    id: 'p-solo-pub',
    category: 'Sin alcohol',
    name: 'Combo Público',
    description: null,
    public_price: 9000,
    vendor_price: null,
    cost: null,
    is_active: true,
    sort_order: 80,
  },
]

describe('SellView', () => {
  it('muestra Feriante primero y seleccionado, y ordena Promos antes que el resto', () => {
    render(
      <SellView
        products={PRODUCTS}
        isLoadingProducts={false}
        hasActiveDay={true}
        onCheckout={vi.fn()}
      />,
    )

    const priceGroup = screen.getByRole('group', { name: 'Tipo de precio' })
    const buttons = Array.from(priceGroup.querySelectorAll('button'))
    expect(buttons.map((b) => b.textContent)).toEqual(['Feriante', 'Público'])
    expect(buttons[0]).toHaveAttribute('aria-pressed', 'true')
    expect(buttons[1]).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('Precios para feriantes activos')).toBeInTheDocument()

    const headings = screen.getAllByRole('heading', { level: 2 })
    expect(headings.map((h) => h.textContent)).toEqual([
      'Promos',
      'Con alcohol',
      'Sin alcohol',
    ])
    expect(screen.getByText('Sólo a precio público')).toBeInTheDocument()
  })

  it('cobra con precio feriante por defecto y limpia al instante', async () => {
    const user = userEvent.setup()
    const onCheckout = vi.fn()

    render(
      <SellView
        products={PRODUCTS}
        isLoadingProducts={false}
        hasActiveDay={true}
        onCheckout={onCheckout}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Sumar 2 bebidas con alcohol' }))
    await user.click(screen.getByRole('button', { name: 'Sumar Tremenda Pomelo' }))

    expect(screen.getByRole('button', { name: /Cobrar 2/ })).toHaveTextContent('$14.000')

    await user.click(screen.getByRole('button', { name: /Cobrar 2/ }))

    expect(onCheckout).toHaveBeenCalledWith({
      priceType: 'vendor',
      lines: [
        { productId: 'p-promo', quantity: 1, unitPrice: 9000 },
        { productId: 'p-pomelo', quantity: 1, unitPrice: 5000 },
      ],
    })
    expect(screen.queryByRole('button', { name: /Cobrar/ })).not.toBeInTheDocument()
  })

  it('al cambiar a Público habilita ítems sólo-público y al volver a Feriante los quita del ticket', async () => {
    const user = userEvent.setup()

    render(
      <SellView
        products={PRODUCTS}
        isLoadingProducts={false}
        hasActiveDay={true}
        onCheckout={vi.fn()}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Público' }))
    expect(screen.queryByText('Precios para feriantes activos')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sumar Tremenda Pomelo' }))
    await user.click(screen.getByRole('button', { name: 'Sumar Combo Público' }))

    expect(screen.getByRole('button', { name: /Cobrar 2/ })).toHaveTextContent('$14.500')

    await user.click(screen.getByRole('button', { name: 'Feriante' }))

    expect(screen.getByText('Sólo a precio público')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Cobrar 1/ })).toHaveTextContent('$5.000')
  })

  it('permite sumar y restar con los botones táctiles del stepper cuando qty > 0', async () => {
    const user = userEvent.setup()

    render(
      <SellView
        products={PRODUCTS}
        isLoadingProducts={false}
        hasActiveDay={true}
        onCheckout={vi.fn()}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Sumar Tremenda Pomelo' }))
    expect(screen.getByRole('button', { name: /Cobrar 1/ })).toHaveTextContent('$5.000')

    await user.click(screen.getByRole('button', { name: 'Sumar Tremenda Pomelo' }))
    expect(screen.getByRole('button', { name: /Cobrar 2/ })).toHaveTextContent('$10.000')

    await user.click(screen.getByRole('button', { name: 'Quitar Tremenda Pomelo' }))
    expect(screen.getByRole('button', { name: /Cobrar 1/ })).toHaveTextContent('$5.000')

    await user.click(screen.getByRole('button', { name: 'Quitar Tremenda Pomelo' }))
    expect(screen.queryByRole('button', { name: /Cobrar/ })).not.toBeInTheDocument()
  })
})
