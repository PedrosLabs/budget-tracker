import Dexie, { type EntityTable } from 'dexie'

export type PaymentKind = 'cash' | 'debit' | 'credit'

export interface PaymentMethod {
  id: number
  label: string
  kind: PaymentKind
  color: string
  is_active: number // 1 active, 0 archived (indexed, so boolean is avoided)
  sort_order: number
}

export interface Category {
  id: number
  name: string
  emoji: string
  color: string
  is_active: number
  sort_order: number
}

export interface Expense {
  id: number
  amount_pence: number // minor units, never floats
  category_id: number
  payment_method_id: number
  note: string | null
  spent_at: string // ISO timestamp
  created_at: string
}

const db = new Dexie('budget-tracker') as Dexie & {
  payment_methods: EntityTable<PaymentMethod, 'id'>
  categories: EntityTable<Category, 'id'>
  expenses: EntityTable<Expense, 'id'>
}

db.version(1).stores({
  payment_methods: '++id, is_active, sort_order',
  categories: '++id, is_active, sort_order',
  expenses: '++id, spent_at, category_id, payment_method_id',
})

// Seed sensible defaults the first time the database is created
db.on('populate', () => {
  db.categories.bulkAdd(
    [
      { name: 'Groceries', emoji: '🛒', color: '#22c55e' },
      { name: 'Eating Out', emoji: '🍽️', color: '#f97316' },
      { name: 'Transport', emoji: '🚌', color: '#3b82f6' },
      { name: 'Bills', emoji: '💡', color: '#eab308' },
      { name: 'Shopping', emoji: '🛍️', color: '#ec4899' },
      { name: 'Fun', emoji: '🎉', color: '#a855f7' },
      { name: 'Other', emoji: '📦', color: '#64748b' },
    ].map((c, i) => ({ ...c, is_active: 1, sort_order: i })),
  )
  db.payment_methods.bulkAdd(
    (
      [
        { label: 'Cash', kind: 'cash', color: '#16a34a' },
        { label: 'Debit Card', kind: 'debit', color: '#2563eb' },
        { label: 'Credit Card', kind: 'credit', color: '#9333ea' },
      ] as const
    ).map((m, i) => ({ ...m, is_active: 1, sort_order: i })),
  )
})

/**
 * Ask the browser not to evict IndexedDB under storage pressure.
 * Safe to call every launch; it's a no-op once granted.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (navigator.storage?.persist) {
    try {
      return await navigator.storage.persist()
    } catch {
      return false
    }
  }
  return false
}

export { db }
