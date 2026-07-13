import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { format, differenceInDays } from 'date-fns'
import { db, type Category, type PaymentKind, type PaymentMethod } from '../db/db'
import {
  describeBackup,
  exportCsv,
  exportJson,
  lastBackupAt,
  restoreBackup,
  validateBackup,
  type BackupFile,
} from '../lib/backup'

export default function Settings() {
  const categories = useLiveQuery(() => db.categories.orderBy('sort_order').toArray())
  const methods = useLiveQuery(() => db.payment_methods.orderBy('sort_order').toArray())
  const [editingCategory, setEditingCategory] = useState<Category | 'new' | null>(null)
  const [editingMethod, setEditingMethod] = useState<PaymentMethod | 'new' | null>(null)
  const [pendingImport, setPendingImport] = useState<BackupFile | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [backupStamp, setBackupStamp] = useState(lastBackupAt) // re-read after exports
  const fileInput = useRef<HTMLInputElement>(null)

  if (!categories || !methods) return null

  const onImportFile = async (file: File | undefined) => {
    if (!file) return
    setImportError(null)
    try {
      const data = JSON.parse(await file.text())
      const problem = validateBackup(data)
      if (problem) setImportError(problem)
      else setPendingImport(data as BackupFile)
    } catch {
      setImportError('Could not read that file as JSON.')
    }
  }

  const confirmImport = async () => {
    if (!pendingImport) return
    await restoreBackup(pendingImport)
    setPendingImport(null)
  }

  const daysSinceBackup = backupStamp ? differenceInDays(new Date(), backupStamp) : null

  return (
    <div className="flex flex-col gap-6 p-4">
      <ManageSection
        title="Categories"
        items={categories.map((c) => ({
          id: c.id,
          title: `${c.emoji} ${c.name}`,
          color: c.color,
          isActive: c.is_active === 1,
        }))}
        onAdd={() => setEditingCategory('new')}
        onEdit={(id) => setEditingCategory(categories.find((c) => c.id === id)!)}
      />

      <ManageSection
        title="Payment methods"
        items={methods.map((m) => ({
          id: m.id,
          title: m.label,
          subtitle: m.kind,
          color: m.color,
          isActive: m.is_active === 1,
        }))}
        onAdd={() => setEditingMethod('new')}
        onEdit={(id) => setEditingMethod(methods.find((m) => m.id === id)!)}
      />

      <section>
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
          Backup &amp; restore
        </h2>
        <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 p-3">
          <p className="text-xs text-slate-500">
            {backupStamp
              ? `Last backed up ${format(backupStamp, 'd MMM yyyy, HH:mm')}${
                  daysSinceBackup! > 30 ? ` — ${daysSinceBackup} days ago` : ''
                }`
              : 'Never backed up yet.'}
          </p>
          <div className="flex gap-2">
            <button
              onClick={async () => {
                await exportJson()
                setBackupStamp(lastBackupAt())
              }}
              className="flex-1 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white"
            >
              Export JSON
            </button>
            <button
              onClick={() => exportCsv()}
              className="flex-1 rounded-xl bg-slate-100 py-2.5 text-sm font-semibold text-slate-700"
            >
              Export CSV
            </button>
            <button
              onClick={() => fileInput.current?.click()}
              className="flex-1 rounded-xl bg-slate-100 py-2.5 text-sm font-semibold text-slate-700"
            >
              Import JSON
            </button>
          </div>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label="Import backup file"
            onChange={(e) => {
              onImportFile(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          {importError && <p className="text-xs text-red-600">{importError}</p>}
          <p className="text-xs text-slate-400">
            Your data lives only on this device. Moving to a new phone? Export JSON here, then
            Import it on the new one. JSON restores everything; CSV is for spreadsheets.
          </p>
        </div>
      </section>

      {editingCategory && (
        <CategoryEditor category={editingCategory} onClose={() => setEditingCategory(null)} />
      )}
      {editingMethod && (
        <MethodEditor method={editingMethod} onClose={() => setEditingMethod(null)} />
      )}
      {pendingImport && (
        <ConfirmSheet
          title="Replace all data?"
          body={`This will REPLACE everything currently in the app with the backup: ${describeBackup(pendingImport)}. This cannot be undone.`}
          confirmLabel="Replace data"
          onConfirm={confirmImport}
          onClose={() => setPendingImport(null)}
        />
      )}
    </div>
  )
}

/* ---------- generic list section ---------- */

function ManageSection({
  title,
  items,
  onAdd,
  onEdit,
}: {
  title: string
  items: { id: number; title: string; subtitle?: string; color: string; isActive: boolean }[]
  onAdd: () => void
  onEdit: (id: number) => void
}) {
  const [showArchived, setShowArchived] = useState(false)
  const active = items.filter((i) => i.isActive)
  const archived = items.filter((i) => !i.isActive)

  const row = (item: (typeof items)[number]) => (
    <li key={item.id}>
      <button onClick={() => onEdit(item.id)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left">
        <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
        <span className={`flex-1 truncate text-sm font-medium ${item.isActive ? '' : 'text-slate-400 line-through'}`}>
          {item.title}
        </span>
        {item.subtitle && <span className="text-xs capitalize text-slate-400">{item.subtitle}</span>}
        <span className="text-slate-300">›</span>
      </button>
    </li>
  )

  return (
    <section>
      <h2 className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-400">
        {title}
        <button onClick={onAdd} className="rounded-full bg-blue-50 px-2.5 py-1 font-semibold normal-case text-blue-600">
          + Add
        </button>
      </h2>
      <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200">{active.map(row)}</ul>
      {archived.length > 0 && (
        <div className="mt-1">
          <button onClick={() => setShowArchived(!showArchived)} className="text-xs text-slate-400 underline">
            {showArchived ? 'Hide' : 'Show'} {archived.length} archived
          </button>
          {showArchived && (
            <ul className="mt-1 divide-y divide-slate-100 rounded-2xl border border-slate-200">
              {archived.map(row)}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}

/* ---------- editors ---------- */

const SWATCHES = ['#22c55e', '#f97316', '#3b82f6', '#eab308', '#ec4899', '#a855f7', '#64748b', '#ef4444', '#14b8a6', '#8b5cf6']

function CategoryEditor({ category, onClose }: { category: Category | 'new'; onClose: () => void }) {
  const isNew = category === 'new'
  const [name, setName] = useState(isNew ? '' : category.name)
  const [emoji, setEmoji] = useState(isNew ? '🏷️' : category.emoji)
  const [color, setColor] = useState(isNew ? SWATCHES[0] : category.color)

  const save = async () => {
    if (name.trim() === '') return
    if (isNew) {
      const count = await db.categories.count()
      await db.categories.add({ name: name.trim(), emoji, color, is_active: 1, sort_order: count })
    } else {
      await db.categories.update(category.id, { name: name.trim(), emoji, color })
    }
    onClose()
  }

  return (
    <EditorSheet
      title={isNew ? 'New category' : 'Edit category'}
      onClose={onClose}
      onSave={save}
      canSave={name.trim() !== ''}
      archived={!isNew && category.is_active === 0}
      onToggleArchive={
        isNew
          ? undefined
          : async () => {
              await db.categories.update(category.id, { is_active: category.is_active === 1 ? 0 : 1 })
              onClose()
            }
      }
    >
      <div className="flex gap-2">
        <input
          type="text"
          value={emoji}
          onChange={(e) => setEmoji(e.target.value)}
          aria-label="Emoji"
          className="w-16 rounded-xl border border-slate-200 px-2 py-2 text-center text-xl"
        />
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Name"
          aria-label="Name"
          className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2"
        />
      </div>
      <ColorSwatches color={color} onPick={setColor} />
    </EditorSheet>
  )
}

function MethodEditor({ method, onClose }: { method: PaymentMethod | 'new'; onClose: () => void }) {
  const isNew = method === 'new'
  const [label, setLabel] = useState(isNew ? '' : method.label)
  const [kind, setKind] = useState<PaymentKind>(isNew ? 'debit' : method.kind)
  const [color, setColor] = useState(isNew ? SWATCHES[2] : method.color)

  const save = async () => {
    if (label.trim() === '') return
    if (isNew) {
      const count = await db.payment_methods.count()
      await db.payment_methods.add({ label: label.trim(), kind, color, is_active: 1, sort_order: count })
    } else {
      await db.payment_methods.update(method.id, { label: label.trim(), kind, color })
    }
    onClose()
  }

  return (
    <EditorSheet
      title={isNew ? 'New payment method' : 'Edit payment method'}
      onClose={onClose}
      onSave={save}
      canSave={label.trim() !== ''}
      archived={!isNew && method.is_active === 0}
      onToggleArchive={
        isNew
          ? undefined
          : async () => {
              await db.payment_methods.update(method.id, { is_active: method.is_active === 1 ? 0 : 1 })
              onClose()
            }
      }
    >
      <div className="flex gap-2">
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Label (e.g. Barclays Debit)"
          aria-label="Label"
          className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2"
        />
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as PaymentKind)}
          aria-label="Kind"
          className="rounded-xl border border-slate-200 bg-white px-2 py-2"
        >
          <option value="cash">Cash</option>
          <option value="debit">Debit</option>
          <option value="credit">Credit</option>
        </select>
      </div>
      <ColorSwatches color={color} onPick={setColor} />
    </EditorSheet>
  )
}

function ColorSwatches({ color, onPick }: { color: string; onPick: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {SWATCHES.map((c) => (
        <button
          key={c}
          onClick={() => onPick(c)}
          aria-label={`Colour ${c}`}
          className={`h-8 w-8 rounded-full ${color === c ? 'ring-2 ring-slate-900 ring-offset-2' : ''}`}
          style={{ backgroundColor: c }}
        />
      ))}
    </div>
  )
}

function EditorSheet({
  title,
  children,
  onClose,
  onSave,
  canSave,
  archived,
  onToggleArchive,
}: {
  title: string
  children: React.ReactNode
  onClose: () => void
  onSave: () => void
  canSave: boolean
  archived?: boolean
  onToggleArchive?: () => void
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        className="w-full max-w-lg rounded-t-3xl bg-white p-4 pb-8"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={title}
      >
        <h2 className="mb-3 text-center text-sm font-semibold text-slate-500">{title}</h2>
        <div className="flex flex-col gap-3">
          {children}
          <div className="mt-1 flex gap-2">
            {onToggleArchive && (
              <button
                onClick={onToggleArchive}
                className="rounded-xl bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-600"
              >
                {archived ? 'Restore' : 'Archive'}
              </button>
            )}
            <button onClick={onClose} className="flex-1 rounded-xl bg-slate-100 py-3 text-sm font-semibold text-slate-600">
              Cancel
            </button>
            <button
              onClick={onSave}
              disabled={!canSave}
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

function ConfirmSheet({
  title,
  body,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  title: string
  body: string
  confirmLabel: string
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        className="w-full max-w-lg rounded-t-3xl bg-white p-4 pb-8"
        onClick={(e) => e.stopPropagation()}
        role="alertdialog"
        aria-label={title}
      >
        <h2 className="mb-2 text-center text-base font-bold text-slate-900">{title}</h2>
        <p className="mb-4 text-sm text-slate-600">{body}</p>
        <div className="flex gap-2">
          <button onClick={onClose} className="flex-1 rounded-xl bg-slate-100 py-3 text-sm font-semibold text-slate-600">
            Cancel
          </button>
          <button onClick={onConfirm} className="flex-1 rounded-xl bg-red-600 py-3 text-sm font-semibold text-white">
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
