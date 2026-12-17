export type UserRole = 'owner' | 'staff'

export type PriceType = 'public' | 'vendor'

export interface EditionDay {
  id: string
  edition_id: string
  date: string
  cancelled_at: string | null
}

export interface Edition {
  id: string
  name: string
  date: string
  status: 'planned' | 'active' | 'closed' | 'cancelled'
  edition_day: EditionDay[]
}

export interface BarProduct {
  id: string
  category: string
  name: string
  description: string | null
  public_price: number
  /** null cuando el producto sólo se vende a precio público. */
  vendor_price: number | null
  cost: number | null
  is_active: boolean
  sort_order: number
}

export interface BarSale {
  id: string
  edition_id: string
  edition_day_id: string
  ticket_id: string
  product_id: string
  quantity: number
  unit_price: number
  price_type: PriceType
  voided_at: string | null
  created_at: string
  bar_product?: {
    name: string
    category: string
    cost: number | null
  } | null
  /** true cuando el ticket todavía vive en la cola local pendiente de sincronizar. */
  pending?: boolean
}

export interface OutboxCreateTicketLine {
  id: string
  productId: string
  quantity: number
  unitPrice: number
}

export interface OutboxCreateTicketItem {
  id: string
  kind: 'create_ticket'
  seq: number
  createdAt: string
  status: 'pending' | 'failed'
  error?: string
  ticketId: string
  editionId: string
  editionDayId: string
  priceType: PriceType
  voidedAt?: string | null
  lines: OutboxCreateTicketLine[]
}

export interface OutboxVoidTicketItem {
  id: string
  kind: 'void_ticket'
  seq: number
  createdAt: string
  status: 'pending' | 'failed'
  error?: string
  ticketId: string
  voidedAt: string
}

export type OutboxItem = OutboxCreateTicketItem | OutboxVoidTicketItem
