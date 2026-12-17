import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  BarProduct,
  BarSale,
  OutboxCreateTicketItem,
  OutboxCreateTicketLine,
  OutboxItem,
  OutboxVoidTicketItem,
  PriceType,
} from '../types'
import type { OutboxStore } from './outbox-store'

export interface OutboxTransportError {
  message: string
  code?: string
  status?: number
}

export interface OutboxTransport {
  upsertTicket(item: OutboxCreateTicketItem): Promise<OutboxTransportError | null>
  voidTicket(item: OutboxVoidTicketItem): Promise<OutboxTransportError | null>
}

export interface EnqueueTicketInput {
  ticketId: string
  editionId: string
  editionDayId: string
  priceType: PriceType
  createdAt: string
  lines: OutboxCreateTicketLine[]
}

export interface FlushResult {
  syncedEditionIds: string[]
  remainingPending: number
  failedCount: number
  authRequired: boolean
}

let lastSeq = 0
function nextSeq(): number {
  lastSeq = Math.max(Date.now(), lastSeq + 1)
  return lastSeq
}

export async function enqueueCreateTicket(
  store: OutboxStore,
  input: EnqueueTicketInput,
): Promise<OutboxCreateTicketItem> {
  const item: OutboxCreateTicketItem = {
    id: input.ticketId,
    kind: 'create_ticket',
    seq: nextSeq(),
    createdAt: input.createdAt,
    status: 'pending',
    ticketId: input.ticketId,
    editionId: input.editionId,
    editionDayId: input.editionDayId,
    priceType: input.priceType,
    voidedAt: null,
    lines: input.lines,
  }
  await store.put(item)
  return item
}

export async function enqueueVoidTicket(
  store: OutboxStore,
  ticketId: string,
  voidedAt: string,
): Promise<OutboxItem> {
  const all = await store.getAll()
  const existingCreate = all.find(
    (item): item is OutboxCreateTicketItem =>
      item.kind === 'create_ticket' && item.ticketId === ticketId,
  )

  // Si la venta todavía vive en la cola local, la marcamos anulada ahí mismo
  // para que sincronice ya anulada en un único viaje sin carreras.
  if (existingCreate) {
    const updated: OutboxCreateTicketItem = {
      ...existingCreate,
      voidedAt: existingCreate.voidedAt ?? voidedAt,
    }
    await store.put(updated)
    return updated
  }

  const voidItem: OutboxVoidTicketItem = {
    id: `void:${ticketId}`,
    kind: 'void_ticket',
    seq: nextSeq(),
    createdAt: voidedAt,
    status: 'pending',
    ticketId,
    voidedAt,
  }
  await store.put(voidItem)
  return voidItem
}

export function classifyTransportError(
  err: OutboxTransportError,
): 'auth' | 'transient' | 'permanent' {
  if (err.status === 401 || /jwt|not authenticated|refresh token/i.test(err.message)) {
    return 'auth'
  }
  if (
    err.status == null ||
    err.status === 0 ||
    err.status === 408 ||
    err.status === 429 ||
    err.status >= 500 ||
    /failed to fetch|network|fetch|timeout|load failed|abort/i.test(err.message)
  ) {
    return 'transient'
  }
  return 'permanent'
}

export async function flushOutbox(
  store: OutboxStore,
  transport: OutboxTransport,
): Promise<FlushResult> {
  const syncedEditions = new Set<string>()
  let authRequired = false
  const visitedIds = new Set<string>()

  while (true) {
    const items = await store.getAll()
    const item = items.find((i) => i.status === 'pending' && !visitedIds.has(i.id))
    if (!item) break
    visitedIds.add(item.id)

    const err =
      item.kind === 'create_ticket'
        ? await transport.upsertTicket(item)
        : await transport.voidTicket(item)

    if (!err) {
      if (item.kind === 'create_ticket') {
        const latest = (await store.getAll()).find((x) => x.id === item.id)
        if (latest && latest.kind === 'create_ticket' && latest.voidedAt && !item.voidedAt) {
          await store.remove(item.id)
          await store.put({
            id: `void:${item.ticketId}`,
            kind: 'void_ticket',
            seq: nextSeq(),
            createdAt: latest.voidedAt,
            status: 'pending',
            ticketId: item.ticketId,
            voidedAt: latest.voidedAt,
          })
          syncedEditions.add(item.editionId)
          continue
        }
        await store.remove(item.id)
        syncedEditions.add(item.editionId)
      } else {
        await store.remove(item.id)
        syncedEditions.add('*')
      }
      continue
    }

    const kind = classifyTransportError(err)
    if (kind === 'auth') {
      authRequired = true
      break
    }
    if (kind === 'transient') {
      break
    }

    await store.put({
      ...item,
      status: 'failed',
      error: err.message,
    })
  }

  const after = await store.getAll()
  return {
    syncedEditionIds: [...syncedEditions],
    remainingPending: after.filter((i) => i.status === 'pending').length,
    failedCount: after.filter((i) => i.status === 'failed').length,
    authRequired,
  }
}

export function createSupabaseOutboxTransport(
  client: SupabaseClient,
): OutboxTransport {
  return {
    async upsertTicket(item) {
      const rows = item.lines.map((line) => ({
        id: line.id,
        edition_id: item.editionId,
        edition_day_id: item.editionDayId,
        ticket_id: item.ticketId,
        product_id: line.productId,
        quantity: line.quantity,
        unit_price: line.unitPrice,
        price_type: item.priceType,
        voided_at: item.voidedAt ?? null,
        created_at: item.createdAt,
      }))
      const { error, status } = await client
        .from('bar_sale')
        .upsert(rows, { onConflict: 'ticket_id,product_id', ignoreDuplicates: true })
      return error ? { message: error.message, code: error.code, status } : null
    },
    async voidTicket(item) {
      const { error, status } = await client
        .from('bar_sale')
        .update({ voided_at: item.voidedAt })
        .eq('ticket_id', item.ticketId)
      return error ? { message: error.message, code: error.code, status } : null
    },
  }
}

export function mergeSalesWithOutbox(
  serverSales: BarSale[],
  outboxItems: OutboxItem[],
  productsById: ReadonlyMap<string, BarProduct>,
  filter: { editionId: string; editionDayId: string | 'all' },
): BarSale[] {
  const pendingVoids = new Map<string, string>()
  for (const item of outboxItems) {
    if (item.kind === 'void_ticket' && item.status === 'pending') {
      pendingVoids.set(item.ticketId, item.voidedAt)
    }
  }

  const serverTicketIds = new Set<string>()
  const merged: BarSale[] = []

  for (const sale of serverSales) {
    serverTicketIds.add(sale.ticket_id)
    if (sale.edition_id !== filter.editionId) continue
    if (filter.editionDayId !== 'all' && sale.edition_day_id !== filter.editionDayId) {
      continue
    }
    const localVoidAt = pendingVoids.get(sale.ticket_id)
    merged.push(
      localVoidAt && !sale.voided_at
        ? { ...sale, voided_at: localVoidAt, pending: true }
        : sale,
    )
  }

  for (const item of outboxItems) {
    if (item.kind !== 'create_ticket') continue
    if (item.editionId !== filter.editionId) continue
    if (filter.editionDayId !== 'all' && item.editionDayId !== filter.editionDayId) {
      continue
    }
    if (serverTicketIds.has(item.ticketId)) continue

    const localVoidAt = item.voidedAt ?? pendingVoids.get(item.ticketId) ?? null
    for (const line of item.lines) {
      const product = productsById.get(line.productId)
      merged.push({
        id: line.id,
        edition_id: item.editionId,
        edition_day_id: item.editionDayId,
        ticket_id: item.ticketId,
        product_id: line.productId,
        quantity: line.quantity,
        unit_price: line.unitPrice,
        price_type: item.priceType,
        voided_at: localVoidAt,
        created_at: item.createdAt,
        bar_product: product
          ? { name: product.name, category: product.category, cost: product.cost }
          : null,
        pending: true,
      })
    }
  }

  merged.sort((a, b) => b.created_at.localeCompare(a.created_at))
  return merged
}
