import { describe, expect, it } from 'vitest'
import {
  enqueueCreateTicket,
  enqueueVoidTicket,
  flushOutbox,
  mergeSalesWithOutbox,
  type OutboxTransport,
} from './outbox'
import { createMemoryOutboxStore } from './outbox-store'
import type { BarProduct, BarSale } from '../types'

const productsById = new Map<string, BarProduct>([
  [
    'p1',
    {
      id: 'p1',
      category: 'Con alcohol',
      name: 'Tremenda Pomelo',
      description: null,
      public_price: 5500,
      vendor_price: 5000,
      cost: 2000,
      is_active: true,
      sort_order: 10,
    },
  ],
])

describe('outbox', () => {
  it('encola un ticket y lo limpia de la cola al sincronizar con éxito', async () => {
    const store = createMemoryOutboxStore()
    const sent: string[] = []
    const transport: OutboxTransport = {
      async upsertTicket(item) {
        sent.push(item.ticketId)
        return null
      },
      async voidTicket() {
        return null
      },
    }

    await enqueueCreateTicket(store, {
      ticketId: 't1',
      editionId: 'e1',
      editionDayId: 'd1',
      priceType: 'public',
      createdAt: '2026-12-19T18:00:00Z',
      lines: [{ id: 'l1', productId: 'p1', quantity: 2, unitPrice: 5500 }],
    })

    const res = await flushOutbox(store, transport)
    expect(sent).toEqual(['t1'])
    expect(res).toEqual({
      syncedEditionIds: ['e1'],
      remainingPending: 0,
      failedCount: 0,
      authRequired: false,
    })
    expect(await store.getAll()).toEqual([])
  })

  it('mantiene el ítem pending ante error de red transitorio y frena el flush', async () => {
    const store = createMemoryOutboxStore()
    let calls = 0
    const transport: OutboxTransport = {
      async upsertTicket() {
        calls += 1
        return { message: 'Failed to fetch' }
      },
      async voidTicket() {
        return null
      },
    }

    await enqueueCreateTicket(store, {
      ticketId: 't1',
      editionId: 'e1',
      editionDayId: 'd1',
      priceType: 'public',
      createdAt: '2026-12-19T18:00:00Z',
      lines: [{ id: 'l1', productId: 'p1', quantity: 1, unitPrice: 5500 }],
    })
    await enqueueCreateTicket(store, {
      ticketId: 't2',
      editionId: 'e1',
      editionDayId: 'd1',
      priceType: 'public',
      createdAt: '2026-12-19T18:01:00Z',
      lines: [{ id: 'l2', productId: 'p1', quantity: 1, unitPrice: 5500 }],
    })

    const res = await flushOutbox(store, transport)
    expect(calls).toBe(1)
    expect(res.remainingPending).toBe(2)
    expect(res.failedCount).toBe(0)
    expect((await store.getAll()).every((i) => i.status === 'pending')).toBe(true)
  })

  it('marca failed ante error permanente sin bloquear ventas posteriores', async () => {
    const store = createMemoryOutboxStore()
    const transport: OutboxTransport = {
      async upsertTicket(item) {
        if (item.ticketId === 't-bad') {
          return { message: 'violates foreign key constraint', code: '23503', status: 409 }
        }
        return null
      },
      async voidTicket() {
        return null
      },
    }

    await enqueueCreateTicket(store, {
      ticketId: 't-bad',
      editionId: 'e1',
      editionDayId: 'bad-day',
      priceType: 'public',
      createdAt: '2026-12-19T18:00:00Z',
      lines: [{ id: 'l1', productId: 'p1', quantity: 1, unitPrice: 5500 }],
    })
    await enqueueCreateTicket(store, {
      ticketId: 't-good',
      editionId: 'e1',
      editionDayId: 'd1',
      priceType: 'public',
      createdAt: '2026-12-19T18:01:00Z',
      lines: [{ id: 'l2', productId: 'p1', quantity: 1, unitPrice: 5500 }],
    })

    const res = await flushOutbox(store, transport)
    expect(res.syncedEditionIds).toEqual(['e1'])
    expect(res.remainingPending).toBe(0)
    expect(res.failedCount).toBe(1)

    const left = await store.getAll()
    expect(left).toHaveLength(1)
    expect(left[0]?.ticketId).toBe('t-bad')
    expect(left[0]?.status).toBe('failed')
  })

  it('anular un ticket todavía en cola parchea el create_ticket sin crear un void separado', async () => {
    const store = createMemoryOutboxStore()
    const upsertedVoidAt: Array<string | null | undefined> = []
    let voidCalls = 0
    const transport: OutboxTransport = {
      async upsertTicket(item) {
        upsertedVoidAt.push(item.voidedAt)
        return null
      },
      async voidTicket() {
        voidCalls += 1
        return null
      },
    }

    await enqueueCreateTicket(store, {
      ticketId: 't1',
      editionId: 'e1',
      editionDayId: 'd1',
      priceType: 'public',
      createdAt: '2026-12-19T18:00:00Z',
      lines: [{ id: 'l1', productId: 'p1', quantity: 1, unitPrice: 5500 }],
    })
    await enqueueVoidTicket(store, 't1', '2026-12-19T18:05:00Z')

    const queued = await store.getAll()
    expect(queued).toHaveLength(1)
    expect(queued[0]?.kind).toBe('create_ticket')

    await flushOutbox(store, transport)
    expect(voidCalls).toBe(0)
    expect(upsertedVoidAt).toEqual(['2026-12-19T18:05:00Z'])
  })

  it('si anulan mientras el create_ticket está en vuelo, encola void_ticket y lo sincroniza', async () => {
    const store = createMemoryOutboxStore()
    const voidedTickets: string[] = []
    let releaseUpsert!: () => void
    const upsertInFlight = new Promise<void>((resolve) => {
      releaseUpsert = resolve
    })

    const transport: OutboxTransport = {
      async upsertTicket() {
        await upsertInFlight
        return null
      },
      async voidTicket(item) {
        voidedTickets.push(item.ticketId)
        return null
      },
    }

    await enqueueCreateTicket(store, {
      ticketId: 't-race',
      editionId: 'e1',
      editionDayId: 'd1',
      priceType: 'public',
      createdAt: '2026-12-19T18:00:00Z',
      lines: [{ id: 'l1', productId: 'p1', quantity: 1, unitPrice: 5500 }],
    })

    const flushing = flushOutbox(store, transport)
    // Anulación ocurre mientras upsertTicket aún está en vuelo
    await enqueueVoidTicket(store, 't-race', '2026-12-19T18:01:00Z')
    releaseUpsert()

    const res = await flushing
    expect(voidedTickets).toEqual(['t-race'])
    expect(res.remainingPending).toBe(0)
    expect(await store.getAll()).toEqual([])
  })

  it('combina ventas del servidor con cola local, deduplica y aplica anulaciones pendientes', async () => {
    const store = createMemoryOutboxStore()
    await enqueueCreateTicket(store, {
      ticketId: 't-local-day2',
      editionId: 'e1',
      editionDayId: 'd2',
      priceType: 'vendor',
      createdAt: '2026-12-20T19:00:00Z',
      lines: [{ id: 'l-local', productId: 'p1', quantity: 2, unitPrice: 5000 }],
    })
    await enqueueCreateTicket(store, {
      ticketId: 't-already-synced',
      editionId: 'e1',
      editionDayId: 'd1',
      priceType: 'public',
      createdAt: '2026-12-19T18:00:00Z',
      lines: [{ id: 'l-dup', productId: 'p1', quantity: 1, unitPrice: 5500 }],
    })
    await enqueueVoidTicket(store, 't-server-to-void', '2026-12-19T18:30:00Z')

    const serverSales: BarSale[] = [
      {
        id: 's1',
        edition_id: 'e1',
        edition_day_id: 'd1',
        ticket_id: 't-already-synced',
        product_id: 'p1',
        quantity: 1,
        unit_price: 5500,
        price_type: 'public',
        voided_at: null,
        created_at: '2026-12-19T18:00:00Z',
        bar_product: { name: 'Tremenda Pomelo', category: 'Con alcohol', cost: 2000 },
      },
      {
        id: 's2',
        edition_id: 'e1',
        edition_day_id: 'd1',
        ticket_id: 't-server-to-void',
        product_id: 'p1',
        quantity: 1,
        unit_price: 5500,
        price_type: 'public',
        voided_at: null,
        created_at: '2026-12-19T17:00:00Z',
        bar_product: { name: 'Tremenda Pomelo', category: 'Con alcohol', cost: 2000 },
      },
    ]

    const outbox = await store.getAll()

    const allDays = mergeSalesWithOutbox(serverSales, outbox, productsById, {
      editionId: 'e1',
      editionDayId: 'all',
    })
    expect(allDays).toHaveLength(3)
    expect(allDays[0]?.ticket_id).toBe('t-local-day2')
    expect(allDays[0]?.pending).toBe(true)
    expect(allDays[0]?.bar_product?.name).toBe('Tremenda Pomelo')
    expect(allDays[1]?.ticket_id).toBe('t-already-synced')
    expect(allDays[2]?.voided_at).toBe('2026-12-19T18:30:00Z')
    expect(allDays[2]?.pending).toBe(true)

    const onlyDay1 = mergeSalesWithOutbox(serverSales, outbox, productsById, {
      editionId: 'e1',
      editionDayId: 'd1',
    })
    expect(onlyDay1).toHaveLength(2)
  })
})
