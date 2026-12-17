import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  createSupabaseOutboxTransport,
  enqueueCreateTicket,
  enqueueVoidTicket,
  flushOutbox,
  type OutboxTransport,
} from '../lib/outbox'
import { createIndexedDbOutboxStore, type OutboxStore } from '../lib/outbox-store'
import { supabase } from '../lib/supabase'
import type { OutboxItem, PriceType } from '../types'

const BACKOFF_MS = [2000, 5000, 15000, 30000] as const

const defaultStore = createIndexedDbOutboxStore()

export interface SubmitTicketPayload {
  editionId: string
  editionDayId: string
  priceType: PriceType
  lines: { productId: string; quantity: number; unitPrice: number }[]
}

export function useOutbox(enabled: boolean) {
  const queryClient = useQueryClient()
  const storeRef = useRef<OutboxStore>(defaultStore)

  const [items, setItems] = useState<OutboxItem[]>([])
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  )
  const [isSyncing, setIsSyncing] = useState(false)
  const [authRequired, setAuthRequired] = useState(false)

  const inFlightRef = useRef(false)
  const rerunRef = useRef(false)
  const failureStreakRef = useRef(0)
  const opQueueRef = useRef<Promise<unknown>>(Promise.resolve())

  const enqueueOp = useCallback(<T,>(fn: () => Promise<T>): Promise<T> => {
    const next = opQueueRef.current.then(fn, fn)
    opQueueRef.current = next
    return next
  }, [])

  const transport = useMemo<OutboxTransport | null>(
    () => (supabase ? createSupabaseOutboxTransport(supabase) : null),
    [],
  )

  const refreshItems = useCallback(async () => {
    const all = await storeRef.current.getAll()
    setItems(all)
    return all
  }, [])

  const triggerFlush = useCallback(async () => {
    if (!enabled || !transport) return
    if (typeof navigator !== 'undefined' && !navigator.onLine) return

    if (inFlightRef.current) {
      rerunRef.current = true
      return
    }

    inFlightRef.current = true
    setIsSyncing(true)

    try {
      let keepRunning = true
      while (keepRunning) {
        rerunRef.current = false
        const result = await flushOutbox(storeRef.current, transport)
        await refreshItems()

        if (result.authRequired) {
          setAuthRequired(true)
          failureStreakRef.current += 1
          break
        }
        setAuthRequired(false)

        if (result.syncedEditionIds.length > 0) {
          failureStreakRef.current = 0
          if (result.syncedEditionIds.includes('*')) {
            void queryClient.invalidateQueries({ queryKey: ['bar-sales'] })
          } else {
            for (const editionId of result.syncedEditionIds) {
              void queryClient.invalidateQueries({ queryKey: ['bar-sales', editionId] })
            }
          }
        } else if (result.remainingPending > 0) {
          failureStreakRef.current += 1
        } else {
          failureStreakRef.current = 0
        }

        keepRunning = rerunRef.current
      }
    } finally {
      inFlightRef.current = false
      setIsSyncing(false)
    }
  }, [enabled, queryClient, refreshItems, transport])

  useEffect(() => {
    void refreshItems().then((loaded) => {
      if (enabled && loaded.some((i) => i.status === 'pending')) {
        void triggerFlush()
      }
    })
  }, [enabled, refreshItems, triggerFlush])

  useEffect(() => {
    function handleOnline() {
      setIsOnline(true)
      failureStreakRef.current = 0
      void triggerFlush()
    }
    function handleOffline() {
      setIsOnline(false)
    }
    function handleVisibility() {
      if (document.visibilityState === 'visible') {
        void triggerFlush()
      }
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [triggerFlush])

  const pendingCount = useMemo(
    () => items.filter((i) => i.status === 'pending').length,
    [items],
  )
  const failedItems = useMemo(
    () => items.filter((i) => i.status === 'failed'),
    [items],
  )

  useEffect(() => {
    if (!enabled || !isOnline || pendingCount === 0 || authRequired) return
    const idx = Math.min(failureStreakRef.current, BACKOFF_MS.length - 1)
    const delay = BACKOFF_MS[idx] ?? BACKOFF_MS[BACKOFF_MS.length - 1]
    const timer = setTimeout(() => {
      void triggerFlush()
    }, delay)
    return () => clearTimeout(timer)
  }, [authRequired, enabled, isOnline, pendingCount, triggerFlush, items])

  const submitTicket = useCallback(
    (payload: SubmitTicketPayload) => {
      const ticketId = crypto.randomUUID()
      const createdAt = new Date().toISOString()
      const lines = payload.lines.map((line) => ({
        id: crypto.randomUUID(),
        productId: line.productId,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
      }))
      const total = lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0)

      // Optimista en memoria (0 ms) y persistencia + sync en segundo plano.
      const optimistic: OutboxItem = {
        id: ticketId,
        kind: 'create_ticket',
        seq: Date.now(),
        createdAt,
        status: 'pending',
        ticketId,
        editionId: payload.editionId,
        editionDayId: payload.editionDayId,
        priceType: payload.priceType,
        voidedAt: null,
        lines,
      }
      setItems((prev) => [...prev, optimistic])

      void enqueueOp(() =>
        enqueueCreateTicket(storeRef.current, {
          ticketId,
          editionId: payload.editionId,
          editionDayId: payload.editionDayId,
          priceType: payload.priceType,
          createdAt,
          lines,
        }),
      )
        .then(() => refreshItems())
        .then(() => triggerFlush())

      return { ticketId, total }
    },
    [enqueueOp, refreshItems, triggerFlush],
  )

  const voidTicket = useCallback(
    (ticketId: string) => {
      const voidedAt = new Date().toISOString()
      setItems((prev) => {
        const idx = prev.findIndex(
          (i) => i.kind === 'create_ticket' && i.ticketId === ticketId,
        )
        if (idx >= 0) {
          const next = [...prev]
          const target = next[idx]
          if (target && target.kind === 'create_ticket') {
            next[idx] = { ...target, voidedAt: target.voidedAt ?? voidedAt }
          }
          return next
        }
        return [
          ...prev,
          {
            id: `void:${ticketId}`,
            kind: 'void_ticket',
            seq: Date.now(),
            createdAt: voidedAt,
            status: 'pending',
            ticketId,
            voidedAt,
          },
        ]
      })

      void enqueueOp(() => enqueueVoidTicket(storeRef.current, ticketId, voidedAt))
        .then(() => refreshItems())
        .then(() => triggerFlush())
    },
    [enqueueOp, refreshItems, triggerFlush],
  )

  const retryFailed = useCallback(async () => {
    const current = await storeRef.current.getAll()
    for (const item of current) {
      if (item.status === 'failed') {
        await storeRef.current.put({ ...item, status: 'pending', error: undefined })
      }
    }
    failureStreakRef.current = 0
    await refreshItems()
    await triggerFlush()
  }, [refreshItems, triggerFlush])

  const dismissFailed = useCallback(
    async (id: string) => {
      await storeRef.current.remove(id)
      await refreshItems()
    },
    [refreshItems],
  )

  return {
    items,
    pendingCount,
    failedItems,
    isOnline,
    isSyncing,
    authRequired,
    submitTicket,
    voidTicket,
    retryFailed,
    dismissFailed,
    triggerFlush,
  }
}
