import { useMemo, useState } from 'react'
import { pesos } from '../lib/format'
import type { BarProduct, PriceType } from '../types'

export interface CheckoutLine {
  productId: string
  quantity: number
  unitPrice: number
}

export interface SellViewProps {
  products: BarProduct[]
  isLoadingProducts: boolean
  hasActiveDay: boolean
  isLoadingEditions?: boolean
  onCheckout: (payload: { priceType: PriceType; lines: CheckoutLine[] }) => void
}

function priceOf(product: BarProduct, priceType: PriceType): number | null {
  if (priceType === 'public') return Number(product.public_price)
  return product.vendor_price == null ? null : Number(product.vendor_price)
}

export function SellView({
  products,
  isLoadingProducts,
  hasActiveDay,
  isLoadingEditions = false,
  onCheckout,
}: SellViewProps) {
  const [priceType, setPriceType] = useState<PriceType>('vendor')
  const [ticket, setTicket] = useState<Map<string, number>>(() => new Map())

  const productsById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  )

  const categories = useMemo(() => {
    const unique = [...new Set(products.map((p) => p.category))]
    return unique.sort((a, b) => {
      const aPromos = a.trim().toLowerCase() === 'promos'
      const bPromos = b.trim().toLowerCase() === 'promos'
      if (aPromos !== bPromos) return aPromos ? -1 : 1
      return 0
    })
  }, [products])

  function handlePriceTypeChange(nextType: PriceType) {
    setPriceType(nextType)
    if (nextType === 'vendor') {
      // Saca del ticket productos que sólo se venden a precio público.
      setTicket((prev) => {
        const next = new Map(prev)
        let changed = false
        for (const id of prev.keys()) {
          const prod = productsById.get(id)
          if (!prod || prod.vendor_price == null) {
            next.delete(id)
            changed = true
          }
        }
        return changed ? next : prev
      })
    }
  }

  function addQty(productId: string, delta: number) {
    setTicket((prev) => {
      const next = new Map(prev)
      const current = next.get(productId) ?? 0
      const updated = current + delta
      if (updated <= 0) {
        next.delete(productId)
      } else {
        next.set(productId, updated)
      }
      return next
    })
  }

  const activeLines = useMemo(() => {
    const lines: CheckoutLine[] = []
    for (const [productId, quantity] of ticket.entries()) {
      const prod = productsById.get(productId)
      if (!prod || quantity <= 0) continue
      const unitPrice = priceOf(prod, priceType)
      if (unitPrice == null) continue
      lines.push({ productId, quantity, unitPrice })
    }
    return lines
  }, [priceType, productsById, ticket])

  const total = useMemo(
    () => activeLines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0),
    [activeLines],
  )

  const totalUnits = useMemo(
    () => activeLines.reduce((sum, line) => sum + line.quantity, 0),
    [activeLines],
  )

  function handleCheckout() {
    if (!hasActiveDay || activeLines.length === 0) return
    onCheckout({ priceType, lines: activeLines })
    setTicket(new Map())
  }

  if (isLoadingProducts && products.length === 0) {
    return (
      <main className="min-h-0 flex-1 overflow-y-auto p-4">
        <p className="py-10 text-center text-sm text-[var(--ink-muted)]">
          Cargando productos…
        </p>
      </main>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 bg-[var(--paper)] px-3 pb-2 pt-2.5">
        <div
          className={`rounded-xl p-1 shadow-sm transition-colors ${
            priceType === 'vendor'
              ? 'border-2 border-[var(--brand-ink)] bg-[var(--brand-yellow)]'
              : 'border border-[var(--line)] bg-[var(--surface)]'
          }`}
        >
          <div className="flex gap-1" role="group" aria-label="Tipo de precio">
            <button
              type="button"
              aria-pressed={priceType === 'vendor'}
              onClick={() => handlePriceTypeChange('vendor')}
              className={`min-h-11 flex-1 rounded-lg text-sm font-bold transition-colors ${
                priceType === 'vendor'
                  ? 'bg-[var(--brand-ink)] text-[var(--brand-yellow)]'
                  : 'text-[var(--ink-muted)]'
              }`}
            >
              Feriante
            </button>
            <button
              type="button"
              aria-pressed={priceType === 'public'}
              onClick={() => handlePriceTypeChange('public')}
              className={`min-h-11 flex-1 rounded-lg text-sm font-bold transition-colors ${
                priceType === 'public'
                  ? 'bg-[var(--brand-ink)] text-white'
                  : 'text-[var(--brand-ink)]/70'
              }`}
            >
              Público
            </button>
          </div>
          {priceType === 'vendor' && (
            <p className="pt-1 text-center text-xs font-bold uppercase tracking-wide text-[var(--brand-ink)]">
              Precios para feriantes activos
            </p>
          )}
        </div>
      </div>

      <main className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-3 pb-4">
        {!hasActiveDay && !isLoadingEditions && (
          <p className="mb-3 rounded-xl bg-[var(--warn-soft)] px-3 py-2 text-center text-xs font-semibold text-[var(--warn)]">
            Esta edición no tiene días configurados para registrar ventas.
          </p>
        )}

        <div className="space-y-3.5">
          {categories.map((category) => {
            const catProducts = products.filter((p) => p.category === category)
            return (
              <section key={category}>
                <h2 className="mb-1.5 px-0.5 text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  {category}
                </h2>
                <div className="grid grid-cols-2 gap-2">
                  {catProducts.map((p, idx) => {
                    const spanFull =
                      catProducts.length % 2 === 1 && idx === catProducts.length - 1
                    const unitPrice = priceOf(p, priceType)
                    const available = unitPrice != null
                    const qty = available ? (ticket.get(p.id) ?? 0) : 0

                    if (qty === 0) {
                      return (
                        <button
                          key={p.id}
                          type="button"
                          aria-label={available ? `Sumar ${p.name}` : undefined}
                          disabled={!available}
                          onClick={() => available && addQty(p.id, 1)}
                          className={`flex min-h-[96px] flex-col justify-between rounded-xl border p-2.5 text-left shadow-xs transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:active:scale-100 ${
                            spanFull ? 'col-span-2' : ''
                          } ${
                            available
                              ? 'border-[var(--line)] bg-[var(--surface)]'
                              : 'border-transparent bg-[var(--surface-2)]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div
                              className={`text-sm font-semibold leading-tight ${
                                available ? 'text-[var(--ink)]' : 'text-[var(--ink-muted)]'
                              }`}
                            >
                              {p.name}
                            </div>
                            {p.description && (
                              <div className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[var(--ink-muted)]">
                                {p.description}
                              </div>
                            )}
                          </div>

                          <div className="mt-2 flex items-end justify-between gap-2">
                            <span
                              className={
                                available
                                  ? 'font-mono text-base font-bold tabular-nums text-[var(--ink)]'
                                  : 'text-xs font-medium text-[var(--ink-muted)]'
                              }
                            >
                              {available ? pesos(unitPrice) : 'Sólo a precio público'}
                            </span>
                            {available && (
                              <span
                                aria-hidden="true"
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-ink)] text-lg font-bold text-white"
                              >
                                +
                              </span>
                            )}
                          </div>
                        </button>
                      )
                    }

                    return (
                      <div
                        key={p.id}
                        className={`flex min-h-[96px] flex-col justify-between rounded-xl border border-[var(--brand-ink)] bg-[var(--surface)] p-2.5 ring-2 ring-[var(--brand-ink)] shadow-xs ${
                          spanFull ? 'col-span-2' : ''
                        }`}
                      >
                        <button
                          type="button"
                          aria-label={`Agregar otro ${p.name}`}
                          onClick={() => addQty(p.id, 1)}
                          className="min-w-0 text-left active:opacity-75"
                        >
                          <div className="text-sm font-semibold leading-tight text-[var(--ink)]">
                            {p.name}
                          </div>
                          <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[var(--ink)]">
                            {pesos(unitPrice)}
                          </div>
                        </button>

                        <div className="mt-2 flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={`Quitar ${p.name}`}
                            onClick={() => addQty(p.id, -1)}
                            className="flex h-11 flex-1 items-center justify-center rounded-lg bg-[var(--surface-2)] text-xl font-bold text-[var(--ink)] active:bg-[var(--line)]"
                          >
                            −
                          </button>
                          <span className="min-w-[1.75rem] text-center font-mono text-lg font-bold tabular-nums">
                            {qty}
                          </span>
                          <button
                            type="button"
                            aria-label={`Sumar ${p.name}`}
                            onClick={() => addQty(p.id, 1)}
                            className="flex h-11 flex-1 items-center justify-center rounded-lg bg-[var(--brand-ink)] text-xl font-bold text-white active:opacity-80"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>
      </main>

      {activeLines.length > 0 && (
        <div className="shrink-0 border-t border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 shadow-[0_-4px_16px_rgba(0,0,0,0.08)]">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setTicket(new Map())}
              className="h-14 shrink-0 rounded-xl bg-[var(--surface-2)] px-4 text-sm font-semibold text-[var(--ink)] active:bg-[var(--line)]"
            >
              Limpiar
            </button>
            <button
              type="button"
              onClick={handleCheckout}
              disabled={!hasActiveDay}
              className="flex h-14 min-w-0 flex-1 items-center justify-between gap-2 rounded-xl bg-[var(--ok)] px-4 text-base font-bold text-white active:opacity-90 disabled:opacity-50"
            >
              <span>Cobrar {totalUnits}</span>
              <span className="font-mono text-xl tabular-nums">{pesos(total)}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
