import type { BarSale, PriceType } from '../types'

export interface CategorySummary {
  category: string
  units: number
  total: number
}

export interface ProductSummary {
  productId: string
  name: string
  units: number
  total: number
}

export interface TicketSummary {
  ticketId: string
  createdAt: string
  priceType: PriceType
  total: number
  itemsCount: number
  voidedAt: string | null
  pending: boolean
  summaryText: string
}

export interface BarSummary {
  revenue: number
  units: number
  ticketCount: number
  byPriceType: {
    public: number
    vendor: number
  }
  byCategory: CategorySummary[]
  byProduct: ProductSummary[]
  profit: {
    knownLinesCount: number
    totalActiveLinesCount: number
    amount: number
  }
  recentTickets: TicketSummary[]
}

export function computeBarSummary(sales: BarSale[], recentLimit = 25): BarSummary {
  const active = sales.filter((s) => s.voided_at == null)

  let revenue = 0
  let units = 0
  let publicRevenue = 0
  let vendorRevenue = 0
  let knownLinesCount = 0
  let profitAmount = 0

  const activeTicketIds = new Set<string>()
  const categoryMap = new Map<string, CategorySummary>()
  const productMap = new Map<string, ProductSummary>()

  for (const sale of active) {
    const lineTotal = sale.quantity * Number(sale.unit_price)
    revenue += lineTotal
    units += sale.quantity
    activeTicketIds.add(sale.ticket_id)

    if (sale.price_type === 'public') publicRevenue += lineTotal
    else vendorRevenue += lineTotal

    if (sale.bar_product?.cost != null) {
      knownLinesCount += 1
      profitAmount += sale.quantity * (Number(sale.unit_price) - Number(sale.bar_product.cost))
    }

    const catName = sale.bar_product?.category ?? 'Otros'
    const cat = categoryMap.get(catName) ?? { category: catName, units: 0, total: 0 }
    cat.units += sale.quantity
    cat.total += lineTotal
    categoryMap.set(catName, cat)

    const prodName = sale.bar_product?.name ?? '—'
    const prod = productMap.get(sale.product_id) ?? {
      productId: sale.product_id,
      name: prodName,
      units: 0,
      total: 0,
    }
    prod.units += sale.quantity
    prod.total += lineTotal
    productMap.set(sale.product_id, prod)
  }

  const byCategory = [...categoryMap.values()].sort(
    (a, b) => b.total - a.total || b.units - a.units,
  )

  const byProduct = [...productMap.values()].sort(
    (a, b) => b.units - a.units || b.total - a.total,
  )

  const ticketMap = new Map<
    string,
    {
      ticketId: string
      createdAt: string
      priceType: PriceType
      total: number
      itemsCount: number
      voidedAt: string | null
      pending: boolean
      parts: string[]
    }
  >()

  const orderedSales = [...sales].sort((a, b) => b.created_at.localeCompare(a.created_at))
  for (const sale of orderedSales) {
    const existing = ticketMap.get(sale.ticket_id) ?? {
      ticketId: sale.ticket_id,
      createdAt: sale.created_at,
      priceType: sale.price_type,
      total: 0,
      itemsCount: 0,
      voidedAt: sale.voided_at,
      pending: Boolean(sale.pending),
      parts: [],
    }
    existing.total += sale.quantity * Number(sale.unit_price)
    existing.itemsCount += sale.quantity
    if (sale.voided_at && !existing.voidedAt) existing.voidedAt = sale.voided_at
    if (sale.pending) existing.pending = true
    const label = sale.bar_product?.name ?? 'Producto'
    existing.parts.push(`${sale.quantity}× ${label}`)
    ticketMap.set(sale.ticket_id, existing)
  }

  const recentTickets: TicketSummary[] = [...ticketMap.values()]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, recentLimit)
    .map(({ parts, ...rest }) => ({
      ...rest,
      summaryText: parts.join(', '),
    }))

  return {
    revenue,
    units,
    ticketCount: activeTicketIds.size,
    byPriceType: {
      public: publicRevenue,
      vendor: vendorRevenue,
    },
    byCategory,
    byProduct,
    profit: {
      knownLinesCount,
      totalActiveLinesCount: active.length,
      amount: profitAmount,
    },
    recentTickets,
  }
}
