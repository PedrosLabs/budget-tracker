import { useCallback, useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { format } from 'date-fns'
import { db } from '../db/db'
import { formatPence } from '../lib/money'
import NumericKeypad from '../components/NumericKeypad'
import ChipRow from '../components/ChipRow'
import Toast from '../components/Toast'

const LAST_METHOD_KEY = 'budget-tracker:last-payment-method'
const MAX_DIGITS = 7 // £99,999.99 is plenty for a single expense

const nowLocal = () => format(new Date(), "yyyy-MM-dd'T'HH:mm")

export default function AddExpense() {
  // Amount is a raw digit string interpreted as pence: "1250" → £12.50
  const [digits, setDigits] = useState('')
  const [categoryId, setCategoryId] = useState<number | null>(null)
  const [methodId, setMethodId] = useState<number | null>(() => {
    const saved = localStorage.getItem(LAST_METHOD_KEY)
    return saved ? Number(saved) : null
  })
  const [note, setNote] = useState('')
  const [spentAt, setSpentAt] = useState(nowLocal)
  const [toast, setToast] = useState<string | null>(null)

  const categories = useLiveQuery(() =>
    db.categories.where('is_active').equals(1).sortBy('sort_order'),
  )
  const methods = useLiveQuery(() =>
    db.payment_methods.where('is_active').equals(1).sortBy('sort_order'),
  )

  // Preselect last-used method (or the first one) once methods load
  useEffect(() => {
    if (!methods?.length) return
    setMethodId((current) =>
      current !== null && methods.some((m) => m.id === current) ? current : methods[0].id,
    )
  }, [methods])

  const amountPence = digits === '' ? 0 : parseInt(digits, 10)
  const canSave = amountPence > 0 && categoryId !== null && methodId !== null

  const save = async () => {
    if (!canSave) return
    await db.expenses.add({
      amount_pence: amountPence,
      category_id: categoryId!,
      payment_method_id: methodId!,
      note: note.trim() === '' ? null : note.trim(),
      spent_at: new Date(spentAt).toISOString(),
      created_at: new Date().toISOString(),
    })
    localStorage.setItem(LAST_METHOD_KEY, String(methodId))
    setToast(`Saved ${formatPence(amountPence)}`)
    // Reset, ready for the next entry (keep last-used payment method)
    setDigits('')
    setCategoryId(null)
    setNote('')
    setSpentAt(nowLocal())
  }

  const clearToast = useCallback(() => setToast(null), [])

  return (
    <div className="flex h-full flex-col gap-4 p-4">
      <Toast message={toast} onDone={clearToast} />

      <div className="py-4 text-center">
        <div
          data-testid="amount-display"
          className={`text-6xl font-bold tabular-nums tracking-tight ${
            amountPence === 0 ? 'text-slate-300' : 'text-slate-900'
          }`}
        >
          {formatPence(amountPence)}
        </div>
      </div>

      <section>
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
          Category
        </h2>
        <ChipRow
          items={(categories ?? []).map((c) => ({
            id: c.id,
            label: `${c.emoji} ${c.name}`,
            color: c.color,
          }))}
          selectedId={categoryId}
          onSelect={setCategoryId}
        />
      </section>

      <section>
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
          Paid with
        </h2>
        <ChipRow
          items={(methods ?? []).map((m) => ({ id: m.id, label: m.label, color: m.color }))}
          selectedId={methodId}
          onSelect={setMethodId}
        />
      </section>

      <div className="flex gap-2">
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Note (optional)"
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

      <div className="mt-auto flex flex-col gap-3">
        <NumericKeypad
          onDigit={(d) =>
            setDigits((cur) => {
              const next = (cur + d).replace(/^0+(?=\d)/, '')
              return next.length > MAX_DIGITS ? cur : next
            })
          }
          onBackspace={() => setDigits((cur) => cur.slice(0, -1))}
        />
        <button
          onClick={save}
          disabled={!canSave}
          className="rounded-2xl bg-blue-600 py-4 text-lg font-semibold text-white disabled:bg-slate-200 disabled:text-slate-400"
        >
          Save
        </button>
      </div>
    </div>
  )
}
