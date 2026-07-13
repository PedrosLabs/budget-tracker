import { format } from 'date-fns'
import { db, type Category, type Expense, type PaymentMethod } from '../db/db'
import { formatPence } from './money'

const LAST_BACKUP_KEY = 'budget-tracker:last-backup-at'

export interface BackupFile {
  app: 'budget-tracker'
  version: 1
  exported_at: string
  payment_methods: PaymentMethod[]
  categories: Category[]
  expenses: Expense[]
}

export function lastBackupAt(): Date | null {
  const raw = localStorage.getItem(LAST_BACKUP_KEY)
  return raw ? new Date(raw) : null
}

function markBackedUp() {
  localStorage.setItem(LAST_BACKUP_KEY, new Date().toISOString())
}

export async function buildBackup(): Promise<BackupFile> {
  return {
    app: 'budget-tracker',
    version: 1,
    exported_at: new Date().toISOString(),
    payment_methods: await db.payment_methods.toArray(),
    categories: await db.categories.toArray(),
    expenses: await db.expenses.toArray(),
  }
}

/** Basic shape check before restoring; returns a problem description or null if OK. */
export function validateBackup(data: unknown): string | null {
  const d = data as Partial<BackupFile> | null
  if (!d || typeof d !== 'object') return 'Not a valid backup file.'
  if (d.app !== 'budget-tracker' || d.version !== 1) return 'Not a Budget Tracker backup.'
  if (!Array.isArray(d.payment_methods) || !Array.isArray(d.categories) || !Array.isArray(d.expenses))
    return 'Backup file is missing data tables.'
  return null
}

/** Replace ALL data with the backup's contents (single transaction). */
export async function restoreBackup(backup: BackupFile): Promise<void> {
  await db.transaction('rw', db.payment_methods, db.categories, db.expenses, async () => {
    await Promise.all([db.payment_methods.clear(), db.categories.clear(), db.expenses.clear()])
    await db.payment_methods.bulkAdd(backup.payment_methods)
    await db.categories.bulkAdd(backup.categories)
    await db.expenses.bulkAdd(backup.expenses)
  })
}

export async function buildExpensesCsv(): Promise<string> {
  const [expenses, categories, methods] = await Promise.all([
    db.expenses.orderBy('spent_at').toArray(),
    db.categories.toArray(),
    db.payment_methods.toArray(),
  ])
  const catById = new Map(categories.map((c) => [c.id, c.name]))
  const methodById = new Map(methods.map((m) => [m.id, m.label]))
  const quote = (s: string) => `"${s.replace(/"/g, '""')}"`
  const lines = ['date,time,amount,category,payment_method,note']
  for (const e of expenses) {
    const d = new Date(e.spent_at)
    lines.push(
      [
        format(d, 'yyyy-MM-dd'),
        format(d, 'HH:mm'),
        (e.amount_pence / 100).toFixed(2),
        quote(catById.get(e.category_id) ?? 'Unknown'),
        quote(methodById.get(e.payment_method_id) ?? 'Unknown'),
        quote(e.note ?? ''),
      ].join(','),
    )
  }
  return lines.join('\n')
}

/**
 * Hand a file to the user: Web Share sheet on mobile where available
 * (straight to a cloud drive / email), otherwise a normal download.
 */
export async function shareOrDownload(filename: string, contents: string, mime: string) {
  const file = new File([contents], filename, { type: mime })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return
    } catch (err) {
      // User cancelled the share sheet → treat as done; anything else → download
      if ((err as DOMException).name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(new Blob([contents], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export async function exportJson() {
  const backup = await buildBackup()
  const stamp = format(new Date(), 'yyyy-MM-dd')
  await shareOrDownload(`budget-backup-${stamp}.json`, JSON.stringify(backup, null, 2), 'application/json')
  markBackedUp()
}

export async function exportCsv() {
  const csv = await buildExpensesCsv()
  const stamp = format(new Date(), 'yyyy-MM-dd')
  await shareOrDownload(`budget-expenses-${stamp}.csv`, csv, 'text/csv')
}

/** Human summary used in the import confirmation step. */
export function describeBackup(backup: BackupFile): string {
  const total = backup.expenses.reduce((s, e) => s + e.amount_pence, 0)
  const when = format(new Date(backup.exported_at), 'd MMM yyyy, HH:mm')
  return `${backup.expenses.length} expenses (${formatPence(total)} total), ${backup.categories.length} categories, ${backup.payment_methods.length} payment methods — exported ${when}`
}
