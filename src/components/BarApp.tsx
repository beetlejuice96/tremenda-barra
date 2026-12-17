import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, CloudOff, LogOut, RefreshCw } from 'lucide-react'
import { useBarProducts, useBarSales, useEditions } from '../hooks/useBarData'
import { useOutbox } from '../hooks/useOutbox'
import { getSelectableDays, pickDefaultDay, pickDefaultEdition } from '../lib/edition'
import { formatDayShort, pesos } from '../lib/format'
import { mergeSalesWithOutbox } from '../lib/outbox'
import type { PriceType } from '../types'
import { SellView, type CheckoutLine } from './SellView'
import { SummaryView } from './SummaryView'

type View = 'sell' | 'summary'

export interface BarAppProps {
  onSignOut: () => Promise<void>
}

export function BarApp({ onSignOut }: BarAppProps) {
  const { data: editions = [], isLoading: isLoadingEditions } = useEditions(true)
  const { data: products = [], isLoading: isLoadingProducts } = useBarProducts(true)

  const [manualEditionId, setManualEditionId] = useState<string | null>(null)
  const [manualDaySelection, setManualDaySelection] = useState<{
    editionId: string
    dayId: string | 'all'
  } | null>(null)
  const [view, setView] = useState<View>('sell')
  const [confirmSignOut, setConfirmSignOut] = useState(false)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const selectedEdition = useMemo(() => {
    if (manualEditionId) {
      const match = editions.find((e) => e.id === manualEditionId)
      if (match) return match
    }
    return pickDefaultEdition(editions)
  }, [editions, manualEditionId])

  const selectedEditionId = selectedEdition?.id ?? null

  const selectableDays = useMemo(
    () => getSelectableDays(selectedEdition),
    [selectedEdition],
  )

  const selectedDayId: string | 'all' | null = useMemo(() => {
    if (!selectedEdition) return null
    const manual =
      manualDaySelection && manualDaySelection.editionId === selectedEdition.id
        ? manualDaySelection.dayId
        : null

    if (manual === 'all') {
      return view === 'summary' ? 'all' : pickDefaultDay(selectedEdition)?.id ?? null
    }
    if (manual && selectableDays.some((d) => d.id === manual)) {
      return manual
    }
    return pickDefaultDay(selectedEdition)?.id ?? null
  }, [manualDaySelection, selectableDays, selectedEdition, view])

  const activeDayForSelling = useMemo(() => {
    if (!selectedEdition) return null
    if (selectedDayId && selectedDayId !== 'all') {
      return selectableDays.find((d) => d.id === selectedDayId) ?? null
    }
    return pickDefaultDay(selectedEdition)
  }, [selectableDays, selectedDayId, selectedEdition])

  const { data: serverSales = [], isLoading: isLoadingSales } = useBarSales(
    selectedEditionId,
    true,
  )

  const {
    items: outboxItems,
    pendingCount,
    failedItems,
    isOnline,
    isSyncing,
    authRequired,
    submitTicket,
    voidTicket,
    retryFailed,
    dismissFailed,
  } = useOutbox(true)

  const productsById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  )

  const mergedSales = useMemo(() => {
    if (!selectedEditionId || !selectedDayId) return []
    return mergeSalesWithOutbox(serverSales, outboxItems, productsById, {
      editionId: selectedEditionId,
      editionDayId: selectedDayId,
    })
  }, [outboxItems, productsById, selectedDayId, selectedEditionId, serverSales])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    }
  }, [])

  function showToast(text: string) {
    setToastMessage(text)
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null)
    }, 1800)
  }

  function handleCheckout(payload: { priceType: PriceType; lines: CheckoutLine[] }) {
    if (!selectedEditionId || !activeDayForSelling) return
    const { total } = submitTicket({
      editionId: selectedEditionId,
      editionDayId: activeDayForSelling.id,
      priceType: payload.priceType,
      lines: payload.lines,
    })
    showToast(`Cobrado · ${pesos(total)}`)
  }

  function handleRequestSignOut() {
    if (pendingCount > 0) {
      setConfirmSignOut(true)
      return
    }
    void onSignOut()
  }

  const dayLabel = useMemo(() => {
    if (selectableDays.length <= 1) return null
    if (selectedDayId === 'all') return 'Todos los días'
    const day = selectableDays.find((d) => d.id === selectedDayId)
    return day ? formatDayShort(day.date) : null
  }, [selectableDays, selectedDayId])

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--paper)]">
      <header className="sticky top-0 z-20 bg-[var(--brand-ink)] px-3 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-white shadow-md">
        <div className="mx-auto max-w-md space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[var(--brand-yellow)] text-xs font-extrabold text-[var(--brand-ink)]">
                TB
              </span>
              <h1 className="text-base font-bold tracking-tight">Barra</h1>
            </div>

            <div className="flex items-center gap-1.5">
              {(!isOnline || pendingCount > 0 || authRequired) && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    !isOnline || authRequired
                      ? 'bg-[var(--brand-red)] text-white'
                      : 'bg-white/15 text-[var(--brand-yellow)]'
                  }`}
                >
                  {!isOnline ? (
                    <>
                      <CloudOff className="h-3 w-3" />
                      {pendingCount > 0 ? `Sin red (${pendingCount})` : 'Sin red'}
                    </>
                  ) : authRequired ? (
                    'Sesión vencida'
                  ) : (
                    <>
                      <RefreshCw
                        className={`h-3 w-3 ${isSyncing ? 'animate-spin' : ''}`}
                      />
                      {pendingCount} pend.
                    </>
                  )}
                </span>
              )}

              <select
                aria-label="Edición"
                value={selectedEditionId ?? ''}
                onChange={(e) => setManualEditionId(e.target.value)}
                className="max-w-[9.5rem] truncate rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white outline-none"
              >
                {editions.map((e) => (
                  <option key={e.id} value={e.id} className="text-black">
                    {e.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
                onClick={handleRequestSignOut}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white/80 active:bg-white/20"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex rounded-full bg-white/10 p-1">
            {(
              [
                ['sell', 'Vender'],
                ['summary', 'Resumen'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setView(key)}
                className={`flex-1 rounded-full py-1.5 text-sm font-semibold transition-colors ${
                  view === key ? 'bg-white text-[var(--brand-ink)]' : 'text-white/75'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {selectableDays.length > 1 && selectedEditionId && (
            <div className="flex gap-1.5 overflow-x-auto pt-0.5">
              {view === 'summary' && (
                <button
                  type="button"
                  onClick={() =>
                    setManualDaySelection({ editionId: selectedEditionId, dayId: 'all' })
                  }
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                    selectedDayId === 'all'
                      ? 'bg-[var(--brand-yellow)] text-[var(--brand-ink)]'
                      : 'bg-white/10 text-white/80'
                  }`}
                >
                  Todos
                </button>
              )}
              {selectableDays.map((day) => (
                <button
                  key={day.id}
                  type="button"
                  onClick={() =>
                    setManualDaySelection({ editionId: selectedEditionId, dayId: day.id })
                  }
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                    selectedDayId === day.id
                      ? 'bg-[var(--brand-yellow)] text-[var(--brand-ink)]'
                      : 'bg-white/10 text-white/80'
                  }`}
                >
                  {formatDayShort(day.date)}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      {confirmSignOut && (
        <div className="mx-auto mt-3 w-full max-w-md px-3">
          <div className="flex items-center gap-2 rounded-xl border border-[var(--bad)] bg-[var(--bad-soft)] p-3 text-xs text-[var(--bad)]">
            <span className="flex-1 font-semibold">
              Hay {pendingCount}{' '}
              {pendingCount === 1 ? 'operación sin sincronizar' : 'operaciones sin sincronizar'}.
              ¿Salir igual?
            </span>
            <button
              type="button"
              onClick={() => setConfirmSignOut(false)}
              className="rounded-lg bg-[var(--surface)] px-2.5 py-1.5 font-semibold text-[var(--ink)]"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="rounded-lg bg-[var(--bad)] px-2.5 py-1.5 font-semibold text-white"
            >
              Salir
            </button>
          </div>
        </div>
      )}

      {failedItems.length > 0 && (
        <div className="mx-auto mt-3 w-full max-w-md px-3">
          <div className="rounded-xl border border-[var(--bad)] bg-[var(--bad-soft)] p-3 text-xs text-[var(--bad)]">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="flex-1">
                <p className="font-semibold">
                  {failedItems.length === 1
                    ? 'Una operación no se pudo sincronizar:'
                    : `${failedItems.length} operaciones no se pudieron sincronizar:`}
                </p>
                <p className="mt-0.5 opacity-90">{failedItems[0]?.error}</p>
              </div>
            </div>
            <div className="mt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const first = failedItems[0]
                  if (first) void dismissFailed(first.id)
                }}
                className="rounded-lg bg-[var(--surface)] px-2.5 py-1 font-semibold text-[var(--ink)]"
              >
                Descartar
              </button>
              <button
                type="button"
                onClick={() => void retryFailed()}
                className="rounded-lg bg-[var(--bad)] px-2.5 py-1 font-semibold text-white"
              >
                Reintentar
              </button>
            </div>
          </div>
        </div>
      )}

      {view === 'sell' ? (
        <SellView
          products={products}
          isLoadingProducts={isLoadingProducts}
          hasActiveDay={Boolean(activeDayForSelling)}
          isLoadingEditions={isLoadingEditions}
          onCheckout={handleCheckout}
        />
      ) : (
        <SummaryView
          editionName={selectedEdition?.name ?? ''}
          dayLabel={dayLabel}
          sales={mergedSales}
          isLoading={isLoadingSales}
          onVoidTicket={voidTicket}
        />
      )}

      {toastMessage && (
        <div className="pointer-events-none fixed inset-x-0 top-20 z-30 flex justify-center px-4">
          <div
            role="status"
            className="rounded-full bg-[var(--ok)] px-4 py-1.5 font-mono text-sm font-bold text-white shadow-lg"
          >
            {toastMessage}
          </div>
        </div>
      )}
    </div>
  )
}
