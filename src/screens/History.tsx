import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { format, isToday, isYesterday, parseISO } from 'date-fns'
import { db, type Category, type Expense, type PaymentMethod } from '../db/db'
import { formatPence, parsePoundsToPence } from '../lib/money'

export default function History() {
  const [categoryFilter, setCategoryFilter] = useState<number | 'all'>('all')
  const [methodFilter, setMethodFilter] = useState<number | 'all'>('all')
  const [editing, setEditing] = useState<Expense | null>(null)

  const expenses = useLiveQuery(() => db.expenses.orderBy('spent_at').reverse().toArray())
  const categories = useLiveQuery(() => db.categories.toArray())
  const methods = useLiveQuery(() => db.payment_methods.toArray())

  const groups = useMemo(() => {
    if (!expenses) return []
    const filtered = expenses.filter(
      (e) =>
        (categoryFilter === 'all' || e.category_id === categoryFilter) &&
        (methodFilter === 'all' || e.payment_method_id === methodFilter),
    )
    const byDay = new Map<string, Expense[]>()
    for (const e of filtered) {
      const key = format(parseISO(e.spent_at), 'yyyy-MM-dd')
      byDay.set(key, [...(byDay.get(key) ?? []), e])
    }
    return [...byDay.entries()] // insertion order is already newest-first
  }, [expenses, categoryFilter, methodFilter])

  if (!expenses || !categories || !methods) return null

  const catById = new Map(categories.map((c) => [c.id, c]))
  const methodById = new Map(methods.map((m) => [m.id, m]))

  const dayLabel = (key: string) => {
    const d = parseISO(key)
    if (isToday(d)) return 'Today'
    if (isYesterday(d)) return 'Yesterday'
    return format(d, 'EEEE d MMMM')
  }

  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex gap-2">
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
          aria-label="Filter by category"
          className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-2 py-2 text-sm"
        >
          <option value="all">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.emoji} {c.name}
            </option>
          ))}
        </select>
        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
          aria-label="Filter by payment method"
          className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-2 py-2 text-sm"
        >
          <option value="all">All methods</option>
          {methods.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </div>

      {groups.length === 0 && (
        <div className="py-16 text-center text-slate-400">
          <div className="mb-2 text-4xl">🧾</div>
          No expenses here yet.
          <br />
          Add your first one from the Add tab!
        </div>
      )}

      {groups.map(([day, rows]) => (
        <section key={day}>
          <h2 className="mb-1 flex items-baseline justify-between text-xs font-semibold uppercase tracking-wide text-slate-400">
            {dayLabel(day)}
            <span className="tabular-nums">
              {formatPence(rows.reduce((s, e) => s + e.amount_pence, 0))}
            </span>
          </h2>
          <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
            {rows.map((e) => {
              const cat = catById.get(e.category_id)
              const method = methodById.get(e.payment_method_id)
              return (
                <li key={e.id}>
                  <button
                    onClick={() => setEditing(e)}
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left"
                  >
                    <span className="text-xl">{cat?.emoji ?? '❓'}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {cat?.name ?? 'Unknown'}
                        {e.note ? <span className="font-normal text-slate-500"> · {e.note}</span> : null}
                      </span>
                      <span className="block text-xs text-slate-400">
                        {format(parseISO(e.spent_at), 'HH:mm')} · {method?.label ?? 'Unknown'}
                      </span>
                    </span>
                    <span className="text-sm font-semibold tabular-nums">
                      {formatPence(e.amount_pence)}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}

      {editing && (
        <EditSheet
          expense={editing}
          categories={categories}
          methods={methods}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}

function EditSheet({
  expense,
  categories,
  methods,
  onClose,
}: {
  expense: Expense
  categories: Category[]
  methods: PaymentMethod[]
  onClose: () => void
}) {
  const [amount, setAmount] = useState((expense.amount_pence / 100).toFixed(2))
  const [categoryId, setCategoryId] = useState(expense.category_id)
  const [methodId, setMethodId] = useState(expense.payment_method_id)
  const [note, setNote] = useState(expense.note ?? '')
  const [spentAt, setSpentAt] = useState(
    format(parseISO(expense.spent_at), "yyyy-MM-dd'T'HH:mm"),
  )
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  const pence = parsePoundsToPence(amount)
  const valid = pence !== null && pence > 0

  const saveChanges = async () => {
    if (!valid) return
    await db.expenses.update(expense.id, {
      amount_pence: pence!,
      category_id: categoryId,
      payment_method_id: methodId,
      note: note.trim() === '' ? null : note.trim(),
      spent_at: new Date(spentAt).toISOString(),
    })
    onClose()
  }

  const remove = async () => {
    await db.expenses.delete(expense.id)
    onClose()
  }

  // Show archived options too if this expense uses them
  const visibleCategories = categories.filter((c) => c.is_active === 1 || c.id === expense.category_id)
  const visibleMethods = methods.filter((m) => m.is_active === 1 || m.id === expense.payment_method_id)

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        className="w-full max-w-lg rounded-t-3xl bg-white p-4 pb-8"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Edit expense"
      >
        <h2 className="mb-3 text-center text-sm font-semibold text-slate-500">Edit expense</h2>
        <div className="flex flex-col gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">Amount (£)</span>
            <input
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={`w-full rounded-xl border px-3 py-2 text-lg font-semibold tabular-nums ${
                valid ? 'border-slate-200' : 'border-red-400'
              }`}
            />
          </label>
          <div className="flex gap-2">
            <label className="min-w-0 flex-1 text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">Category</span>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-white px-2 py-2"
              >
                {visibleCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.emoji} {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="min-w-0 flex-1 text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">Paid with</span>
              <select
                value={methodId}
                onChange={(e) => setMethodId(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-white px-2 py-2"
              >
                {visibleMethods.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Note (optional)"
              aria-label="Note"
              className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="datetime-local"
              value={spentAt}
              onChange={(e) => setSpentAt(e.target.value)}
              aria-label="Date and time"
              className="rounded-xl border border-slate-200 px-2 py-2 text-sm text-slate-600"
            />
          </div>
          <div className="mt-1 flex gap-2">
            <button
              onClick={() => (confirmingDelete ? remove() : setConfirmingDelete(true))}
              className={`rounded-xl px-4 py-3 text-sm font-semibold ${
                confirmingDelete ? 'bg-red-600 text-white' : 'bg-red-50 text-red-600'
              }`}
            >
              {confirmingDelete ? 'Really delete?' : 'Delete'}
            </button>
            <button
              onClick={onClose}
              className="flex-1 rounded-xl bg-slate-100 py-3 text-sm font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              onClick={saveChanges}
              disabled={!valid}
              className="flex-1 rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white disabled:bg-slate-200 disabled:text-slate-400"
            >
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
