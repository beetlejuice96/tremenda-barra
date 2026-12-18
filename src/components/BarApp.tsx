import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  BarChart3,
  CloudOff,
  GlassWater,
  LogOut,
  RefreshCw,
} from 'lucide-react'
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

  const hasSyncStatus = !isOnline || pendingCount > 0 || authRequired

  return (
    <div className="mx-auto flex h-dvh w-full max-w-[480px] flex-col overflow-hidden bg-[var(--paper)] sm:shadow-2xl">
      <header className="shrink-0 bg-[var(--brand-ink)] px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] text-white shadow-md">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[var(--brand-yellow)] text-xs font-extrabold text-[var(--brand-ink)]">
              TB
            </span>
            <h1 className="text-base font-bold tracking-tight">Barra</h1>
          </div>

          <select
            aria-label="Edición"
            value={selectedEditionId ?? ''}
            onChange={(e) => setManualEditionId(e.target.value)}
            className="h-11 min-w-0 flex-1 truncate rounded-lg bg-white/10 px-2.5 text-base font-medium text-white outline-none"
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
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white/85 active:bg-white/20"
          >
            <LogOut className="h-5 w-5" />
          </button>
        </div>

        {hasSyncStatus && (
          <div
            className={`mt-1.5 flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
              !isOnline || authRequired
                ? 'bg-[var(--brand-red)] text-white'
                : 'bg-white/12 text-[var(--brand-yellow)]'
            }`}
          >
            {!isOnline ? (
              <>
                <CloudOff className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {pendingCount > 0
                    ? `Sin conexión · ${pendingCount} pendiente(s)`
                    : 'Sin conexión'}
                </span>
              </>
            ) : authRequired ? (
              <span>Sesión vencida · volvé a ingresar</span>
            ) : (
              <>
                <RefreshCw
                  className={`h-3.5 w-3.5 shrink-0 ${isSyncing ? 'animate-spin' : ''}`}
                />
                <span>Sincronizando {pendingCount} pendiente(s)…</span>
              </>
            )}
          </div>
        )}

        {selectableDays.length > 1 && selectedEditionId && (
          <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5">
            {view === 'summary' && (
              <button
                type="button"
                onClick={() =>
                  setManualDaySelection({ editionId: selectedEditionId, dayId: 'all' })
                }
                className={`min-h-10 shrink-0 rounded-full px-3.5 text-sm font-semibold transition-colors ${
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
                className={`min-h-10 shrink-0 rounded-full px-3.5 text-sm font-semibold transition-colors ${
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
      </header>

      <div className="flex min-h-0 flex-1 flex-col">
        {confirmSignOut && (
          <div className="shrink-0 px-3 pt-2.5">
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--bad)] bg-[var(--bad-soft)] p-3 text-xs text-[var(--bad)]">
              <span className="min-w-0 flex-1 font-semibold">
                Hay {pendingCount}{' '}
                {pendingCount === 1
                  ? 'operación sin sincronizar'
                  : 'operaciones sin sincronizar'}
                . ¿Salir igual?
              </span>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmSignOut(false)}
                  className="min-h-11 rounded-lg bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--ink)]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="min-h-11 rounded-lg bg-[var(--bad)] px-3 text-sm font-semibold text-white"
                >
                  Salir
                </button>
              </div>
            </div>
          </div>
        )}

        {failedItems.length > 0 && (
          <div className="shrink-0 px-3 pt-2.5">
            <div className="rounded-xl border border-[var(--bad)] bg-[var(--bad-soft)] p-3 text-xs text-[var(--bad)]">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {failedItems.length === 1
                      ? 'Una operación no se pudo sincronizar:'
                      : `${failedItems.length} operaciones no se pudieron sincronizar:`}
                  </p>
                  <p className="mt-0.5 break-words opacity-90">{failedItems[0]?.error}</p>
                </div>
              </div>
              <div className="mt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const first = failedItems[0]
                    if (first) void dismissFailed(first.id)
                  }}
                  className="min-h-11 rounded-lg bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--ink)]"
                >
                  Descartar
                </button>
                <button
                  type="button"
                  onClick={() => void retryFailed()}
                  className="min-h-11 rounded-lg bg-[var(--bad)] px-3 text-sm font-semibold text-white"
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
      </div>

      <nav
        aria-label="Navegación principal"
        className="shrink-0 border-t border-[var(--line)] bg-[var(--surface)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-2">
          <button
            type="button"
            aria-current={view === 'sell' ? 'page' : undefined}
            onClick={() => setView('sell')}
            className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs transition-colors ${
              view === 'sell'
                ? 'font-bold text-[var(--brand-ink)]'
                : 'font-medium text-[var(--ink-muted)]'
            }`}
          >
            <span
              className={`flex items-center gap-1.5 rounded-full px-4 py-1 ${
                view === 'sell'
                  ? 'bg-[var(--brand-ink)] text-[var(--brand-yellow)]'
                  : ''
              }`}
            >
              <GlassWater className="h-4 w-4" />
              <span className="text-sm">Vender</span>
            </span>
          </button>

          <button
            type="button"
            aria-current={view === 'summary' ? 'page' : undefined}
            onClick={() => setView('summary')}
            className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs transition-colors ${
              view === 'summary'
                ? 'font-bold text-[var(--brand-ink)]'
                : 'font-medium text-[var(--ink-muted)]'
            }`}
          >
            <span
              className={`flex items-center gap-1.5 rounded-full px-4 py-1 ${
                view === 'summary'
                  ? 'bg-[var(--brand-ink)] text-white'
                  : ''
              }`}
            >
              <BarChart3 className="h-4 w-4" />
              <span className="text-sm">Resumen</span>
            </span>
          </button>
        </div>
      </nav>

      {toastMessage && (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-30 mx-auto flex max-w-[480px] justify-center px-4">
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
