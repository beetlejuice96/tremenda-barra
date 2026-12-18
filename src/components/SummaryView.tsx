import { useMemo, useState } from 'react'
import { formatTime, pesos } from '../lib/format'
import { computeBarSummary } from '../lib/summary'
import type { BarSale } from '../types'

export interface SummaryViewProps {
  editionName: string
  dayLabel: string | null
  sales: BarSale[]
  isLoading: boolean
  onVoidTicket: (ticketId: string) => void
}

export function SummaryView({
  editionName,
  dayLabel,
  sales,
  isLoading,
  onVoidTicket,
}: SummaryViewProps) {
  const [confirmingTicketId, setConfirmingTicketId] = useState<string | null>(null)

  const summary = useMemo(() => computeBarSummary(sales), [sales])

  if (!editionName) {
    return (
      <main className="min-h-0 flex-1 overflow-y-auto p-4">
        <p className="py-10 text-center text-sm text-[var(--ink-muted)]">
          Elegí una edición
        </p>
      </main>
    )
  }

  if (isLoading && sales.length === 0) {
    return (
      <main className="min-h-0 flex-1 overflow-y-auto p-4">
        <p className="py-10 text-center text-sm text-[var(--ink-muted)]">Cargando…</p>
      </main>
    )
  }

  return (
    <main className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain space-y-3 p-3 pb-6">
      <section className="rounded-2xl bg-[var(--brand-ink)] p-4 text-white shadow-sm">
        <div className="truncate text-xs font-medium text-white/70">
          {editionName}
          {dayLabel ? ` · ${dayLabel}` : ''}
        </div>
        <div className="mt-0.5 font-mono text-3xl font-bold tabular-nums">
          {pesos(summary.revenue)}
        </div>
        <div className="mt-1 flex gap-3 text-xs text-white/70">
          <span>
            {summary.ticketCount} {summary.ticketCount === 1 ? 'venta' : 'ventas'}
          </span>
          <span>
            {summary.units} {summary.units === 1 ? 'unidad' : 'unidades'}
          </span>
        </div>

        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-white/15 pt-3 text-xs">
          <span className="text-white/85">
            Público{' '}
            <strong className="font-mono tabular-nums">
              {pesos(summary.byPriceType.public)}
            </strong>
          </span>
          <span className="text-white/85">
            Feriante{' '}
            <strong className="font-mono tabular-nums">
              {pesos(summary.byPriceType.vendor)}
            </strong>
          </span>
        </div>

        {summary.profit.knownLinesCount > 0 && (
          <div className="mt-2 border-t border-white/15 pt-2 text-xs text-emerald-300">
            Ganancia{' '}
            <strong className="font-mono tabular-nums">
              {pesos(summary.profit.amount)}
            </strong>
            {summary.profit.knownLinesCount < summary.profit.totalActiveLinesCount && (
              <span className="text-white/60"> · faltan costos de algunos productos</span>
            )}
          </div>
        )}

        {summary.profit.knownLinesCount === 0 && summary.units > 0 && (
          <div className="mt-2 border-t border-white/15 pt-2 text-xs text-white/60">
            Para ver la ganancia hay que cargar el costo de cada producto
          </div>
        )}
      </section>

      {summary.byCategory.length > 0 && (
        <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-xs">
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
            Por categoría
          </h2>
          <div className="space-y-1.5">
            {summary.byCategory.map((c) => (
              <div
                key={c.category}
                className="flex min-w-0 items-baseline justify-between gap-2 text-sm"
              >
                <span className="min-w-0 flex-1 truncate font-medium text-[var(--ink)]">
                  {c.category}
                </span>
                <span className="shrink-0 font-mono text-xs tabular-nums text-[var(--ink-muted)]">
                  {c.units} u.
                </span>
                <span className="w-24 shrink-0 text-right font-mono font-semibold tabular-nums text-[var(--ink)]">
                  {pesos(c.total)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {summary.byProduct.length > 0 && (
        <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-xs">
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
            Qué se vendió
          </h2>
          <div className="space-y-1.5">
            {summary.byProduct.map((p) => (
              <div
                key={p.productId}
                className="flex min-w-0 items-baseline justify-between gap-2 text-sm"
              >
                <span className="min-w-0 flex-1 truncate text-[var(--ink)]">{p.name}</span>
                <span className="shrink-0 font-mono font-semibold tabular-nums text-[var(--ink)]">
                  {p.units}
                </span>
                <span className="w-24 shrink-0 text-right font-mono text-xs tabular-nums text-[var(--ink-muted)]">
                  {pesos(p.total)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {summary.recentTickets.length > 0 && (
        <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-xs">
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
            Últimas ventas
          </h2>
          <div className="divide-y divide-[var(--line)]/60">
            {summary.recentTickets.map((t) => {
              const isVoided = Boolean(t.voidedAt)
              const isConfirming = confirmingTicketId === t.ticketId

              return (
                <div key={t.ticketId} className="py-2 first:pt-0 last:pb-0">
                  <div
                    className={`flex min-w-0 items-center justify-between gap-2 text-sm ${
                      isVoided ? 'text-[var(--ink-muted)] line-through' : 'text-[var(--ink)]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs tabular-nums text-[var(--ink-muted)]">
                          {formatTime(t.createdAt)}
                        </span>
                        <span className="text-xs text-[var(--ink-muted)]">
                          {t.itemsCount} u.
                        </span>
                        {t.priceType === 'vendor' && (
                          <span className="rounded bg-[var(--brand-yellow)] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[var(--brand-ink)] no-underline">
                            Feriante
                          </span>
                        )}
                        {t.pending && (
                          <span className="rounded bg-[var(--warn-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--warn)]">
                            Pendiente
                          </span>
                        )}
                        {isVoided && (
                          <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                            Anulada
                          </span>
                        )}
                      </div>
                      <div className="truncate text-xs text-[var(--ink-muted)]">
                        {t.summaryText}
                      </div>
                    </div>

                    <span className="shrink-0 font-mono font-semibold tabular-nums">
                      {pesos(t.total)}
                    </span>

                    {!isVoided && !isConfirming && (
                      <button
                        type="button"
                        onClick={() => setConfirmingTicketId(t.ticketId)}
                        className="min-h-11 shrink-0 rounded-lg px-3 text-sm font-semibold text-[var(--bad)] active:bg-[var(--bad-soft)]"
                      >
                        Anular
                      </button>
                    )}
                  </div>

                  {!isVoided && isConfirming && (
                    <div className="mt-2 flex flex-wrap items-center justify-end gap-2 rounded-lg bg-[var(--bad-soft)] p-2 text-xs">
                      <span className="mr-auto px-1 font-semibold text-[var(--bad)]">
                        ¿Anular esta venta?
                      </span>
                      <button
                        type="button"
                        onClick={() => setConfirmingTicketId(null)}
                        className="min-h-11 rounded-lg bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--ink)]"
                      >
                        No
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmingTicketId(null)
                          onVoidTicket(t.ticketId)
                        }}
                        className="min-h-11 rounded-lg bg-[var(--bad)] px-4 text-sm font-semibold text-white"
                      >
                        Sí, anular
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      )}

      {summary.recentTickets.length === 0 && (
        <p className="py-8 text-center text-sm text-[var(--ink-muted)]">
          Todavía no se vendió nada
        </p>
      )}
    </main>
  )
}
