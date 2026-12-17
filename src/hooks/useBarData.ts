import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { readCached, writeCached } from '../lib/local-cache'
import { requireSupabase, supabase } from '../lib/supabase'
import type { BarProduct, BarSale, Edition } from '../types'

const PAGE_SIZE = 1000

export function useEditions(enabled: boolean) {
  return useQuery({
    queryKey: ['editions'],
    enabled: enabled && Boolean(supabase),
    staleTime: 60_000,
    initialData: () => readCached<Edition[]>('editions'),
    initialDataUpdatedAt: 0,
    queryFn: async () => {
      const client = requireSupabase()
      const { data, error } = await client
        .from('edition')
        .select('id, name, date, status, edition_day ( id, edition_id, date, cancelled_at )')
        .order('date', { ascending: false })
      if (error) throw error
      const editions = (data ?? []) as Edition[]
      writeCached('editions', editions)
      return editions
    },
  })
}

export function useBarProducts(enabled: boolean) {
  return useQuery({
    queryKey: ['bar-products'],
    enabled: enabled && Boolean(supabase),
    staleTime: 60_000,
    initialData: () => readCached<BarProduct[]>('bar-products'),
    initialDataUpdatedAt: 0,
    queryFn: async () => {
      const client = requireSupabase()
      const { data, error } = await client
        .from('bar_product')
        .select(
          'id, category, name, description, public_price, vendor_price, cost, is_active, sort_order',
        )
        .eq('is_active', true)
        .order('sort_order', { ascending: true })
      if (error) throw error

      const products: BarProduct[] = (data ?? []).map((p) => ({
        id: String(p.id),
        category: String(p.category),
        name: String(p.name),
        description: p.description == null ? null : String(p.description),
        public_price: Number(p.public_price),
        vendor_price: p.vendor_price == null ? null : Number(p.vendor_price),
        cost: p.cost == null ? null : Number(p.cost),
        is_active: Boolean(p.is_active),
        sort_order: Number(p.sort_order),
      }))
      writeCached('bar-products', products)
      return products
    },
  })
}

interface RawBarSaleRow {
  id: string
  edition_id: string
  edition_day_id: string
  ticket_id: string
  product_id: string
  quantity: number
  unit_price: number | string
  price_type: 'public' | 'vendor'
  voided_at: string | null
  created_at: string
  bar_product:
    | { name: string; category: string; cost: number | string | null }
    | { name: string; category: string; cost: number | string | null }[]
    | null
}

function normalizeSaleRow(row: RawBarSaleRow): BarSale {
  const joined = Array.isArray(row.bar_product) ? row.bar_product[0] ?? null : row.bar_product
  return {
    id: row.id,
    edition_id: row.edition_id,
    edition_day_id: row.edition_day_id,
    ticket_id: row.ticket_id,
    product_id: row.product_id,
    quantity: Number(row.quantity),
    unit_price: Number(row.unit_price),
    price_type: row.price_type,
    voided_at: row.voided_at,
    created_at: row.created_at,
    bar_product: joined
      ? {
          name: joined.name,
          category: joined.category,
          cost: joined.cost == null ? null : Number(joined.cost),
        }
      : null,
  }
}

export function useBarSales(editionId: string | null, enabled: boolean) {
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!enabled || !editionId || !supabase) return
    const client = supabase
    let timer: ReturnType<typeof setTimeout> | null = null

    const channel = client
      .channel(`bar-sale:${editionId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'bar_sale',
          filter: `edition_id=eq.${editionId}`,
        },
        () => {
          if (timer) clearTimeout(timer)
          timer = setTimeout(() => {
            void queryClient.invalidateQueries({ queryKey: ['bar-sales', editionId] })
          }, 250)
        },
      )
      .subscribe()

    return () => {
      if (timer) clearTimeout(timer)
      void client.removeChannel(channel)
    }
  }, [editionId, enabled, queryClient])

  return useQuery({
    queryKey: ['bar-sales', editionId],
    enabled: enabled && Boolean(editionId) && Boolean(supabase),
    staleTime: 15_000,
    queryFn: async () => {
      const client = requireSupabase()
      const all: BarSale[] = []
      let offset = 0

      while (true) {
        const { data, error } = await client
          .from('bar_sale')
          .select(
            'id, edition_id, edition_day_id, ticket_id, product_id, quantity, unit_price, price_type, voided_at, created_at, bar_product ( name, category, cost )',
          )
          .eq('edition_id', editionId!)
          .order('created_at', { ascending: false })
          .range(offset, offset + PAGE_SIZE - 1)

        if (error) throw error
        const rows = (data ?? []) as unknown as RawBarSaleRow[]
        for (const row of rows) {
          all.push(normalizeSaleRow(row))
        }
        if (rows.length < PAGE_SIZE) break
        offset += PAGE_SIZE
      }

      return all
    },
  })
}
