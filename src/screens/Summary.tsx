import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { eachDayOfInterval, eachMonthOfInterval, format, isSameDay, isSameMonth } from 'date-fns'
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { db, type Expense } from '../db/db'
import { formatPence } from '../lib/money'
import { isoBounds, periodRange, previousPeriodRange, type Period } from '../lib/dates'

const PERIODS: { id: Period; label: string }[] = [
  { id: 'day', label: 'Today' },
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
  { id: 'year', label: 'This Year' },
]

const PREVIOUS_LABEL: Record<Period, string> = {
  day: 'yesterday',
  week: 'last week',
  month: 'last month',
  year: 'last year',
}

const total = (rows: Expense[] | undefined) =>
  (rows ?? []).reduce((sum, e) => sum + e.amount_pence, 0)

function expensesIn(period: Period, previous = false) {
  const range = previous ? previousPeriodRange(period) : periodRange(period)
  const [lo, hi] = isoBounds(range)
  return db.expenses.where('spent_at').between(lo, hi, true, true).toArray()
}

export default function Summary() {
  const [period, setPeriod] = useState<Period>('day')

  const expenses = useLiveQuery(() => expensesIn(period), [period])
  const previous = useLiveQuery(() => expensesIn(period, true), [period])
  const categories = useLiveQuery(() => db.categories.toArray())
  const methods = useLiveQuery(() => db.payment_methods.toArray())

  // Render nothing until every query has resolved, so charts never see
  // expenses without their categories/methods (would show as "Unknown")
  if (!expenses || !previous || !categories || !methods) return null

  const spent = total(expenses)
  const prevSpent = total(previous)
  const delta = spent - prevSpent

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
        {PERIODS.map((p) => (
          <button
            key={p.id}
            onClick={() => setPeriod(p.id)}
            className={`flex-1 rounded-lg py-1.5 text-xs font-semibold ${
              period === p.id ? 'bg-white text-slate-900 shadow' : 'text-slate-500'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="text-center">
        <div className="text-5xl font-bold tabular-nums" data-testid="period-total">
          {formatPence(spent)}
        </div>
        <div className="mt-1 text-sm text-slate-500" data-testid="period-delta">
          {delta === 0
            ? `Same as ${PREVIOUS_LABEL[period]}`
            : `${delta > 0 ? '▲' : '▼'} ${formatPence(Math.abs(delta))} vs ${PREVIOUS_LABEL[period]} (${formatPence(prevSpent)})`}
        </div>
      </div>

      {expenses && expenses.length === 0 ? (
        <div className="py-12 text-center text-slate-400">
          <div className="mb-2 text-4xl">🌱</div>
          Nothing spent {period === 'day' ? 'today' : `${PERIODS.find((p) => p.id === period)!.label.toLowerCase()}`} — nice!
        </div>
      ) : (
        <>
          {(period === 'month' || period === 'year') && (
            <ChartCard title={period === 'month' ? 'Spend per day' : 'Spend per month'}>
              <OverTimeChart period={period} expenses={expenses ?? []} />
            </ChartCard>
          )}
          <ChartCard title="By category">
            <CategoryDonut
              expenses={expenses ?? []}
              categories={categories ?? []}
            />
          </ChartCard>
          <ChartCard title="By payment method">
            <MethodBars expenses={expenses ?? []} methods={methods ?? []} />
          </ChartCard>
        </>
      )}
    </div>
  )
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 p-3">
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
        {title}
      </h2>
      {children}
    </section>
  )
}

const penceTooltip = (value: unknown) => formatPence(Number(value))

function CategoryDonut({
  expenses,
  categories,
}: {
  expenses: Expense[]
  categories: { id: number; name: string; emoji: string; color: string }[]
}) {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const sums = new Map<number, number>()
  for (const e of expenses) sums.set(e.category_id, (sums.get(e.category_id) ?? 0) + e.amount_pence)
  const data = [...sums.entries()]
    .map(([id, value]) => {
      const cat = byId.get(id)
      return { id, name: cat ? `${cat.emoji} ${cat.name}` : 'Unknown', value, color: cat?.color ?? '#94a3b8' }
    })
    .sort((a, b) => b.value - a.value)

  return (
    <div className="flex items-center gap-2">
      <ResponsiveContainer width="50%" height={160}>
        <PieChart>
          <Pie data={data} dataKey="value" innerRadius={45} outerRadius={70} strokeWidth={1} isAnimationActive={false}>
            {data.map((d) => (
              <Cell key={d.id} fill={d.color} />
            ))}
          </Pie>
          <Tooltip formatter={penceTooltip} />
        </PieChart>
      </ResponsiveContainer>
      <ul className="flex-1 space-y-1 text-sm">
        {data.map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 truncate">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: d.color }} />
              {d.name}
            </span>
            <span className="tabular-nums text-slate-500">{formatPence(d.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function MethodBars({
  expenses,
  methods,
}: {
  expenses: Expense[]
  methods: { id: number; label: string; color: string }[]
}) {
  const byId = new Map(methods.map((m) => [m.id, m]))
  const sums = new Map<number, number>()
  for (const e of expenses)
    sums.set(e.payment_method_id, (sums.get(e.payment_method_id) ?? 0) + e.amount_pence)
  const data = [...sums.entries()]
    .map(([id, value]) => {
      const m = byId.get(id)
      return { id, name: m?.label ?? 'Unknown', value, color: m?.color ?? '#94a3b8' }
    })
    .sort((a, b) => b.value - a.value)

  return (
    <ResponsiveContainer width="100%" height={Math.max(60, data.length * 44)}>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="name" width={90} tickLine={false} axisLine={false} tick={{ fontSize: 12 }} />
        <Tooltip formatter={penceTooltip} />
        <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={20} isAnimationActive={false}>
          {data.map((d) => (
            <Cell key={d.id} fill={d.color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

function OverTimeChart({ period, expenses }: { period: 'month' | 'year'; expenses: Expense[] }) {
  const range = periodRange(period)
  const buckets =
    period === 'month'
      ? eachDayOfInterval({ start: range.start, end: range.end })
      : eachMonthOfInterval({ start: range.start, end: range.end })

  const data = buckets.map((bucket) => {
    const inBucket = expenses.filter((e) => {
      const d = new Date(e.spent_at)
      return period === 'month' ? isSameDay(d, bucket) : isSameMonth(d, bucket)
    })
    return {
      name: format(bucket, period === 'month' ? 'd' : 'MMM'),
      value: inBucket.reduce((s, e) => s + e.amount_pence, 0),
    }
  })

  return (
    <ResponsiveContainer width="100%" height={140}>
      <BarChart data={data} margin={{ left: 0, right: 0 }}>
        <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 10 }} interval={period === 'month' ? 4 : 0} />
        <YAxis hide />
        <Tooltip formatter={penceTooltip} />
        <Bar dataKey="value" fill="#2563eb" radius={[3, 3, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  )
}
