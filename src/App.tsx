import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { differenceInDays } from 'date-fns'
import { db, requestPersistentStorage } from './db/db'
import { lastBackupAt } from './lib/backup'
import AddExpense from './screens/AddExpense'
import Summary from './screens/Summary'
import History from './screens/History'
import Settings from './screens/Settings'

export type Tab = 'add' | 'summary' | 'history' | 'settings'

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'add', label: 'Add', icon: '+' },
  { id: 'summary', label: 'Summary', icon: '◔' },
  { id: 'history', label: 'History', icon: '≡' },
  { id: 'settings', label: 'Settings', icon: '⚙' },
]

export default function App() {
  const [tab, setTab] = useState<Tab>('add')

  useEffect(() => {
    // Open eagerly so first-run seeding happens before the user reaches any screen
    db.open().catch((err) => console.error('Failed to open database', err))
    requestPersistentStorage()
  }, [])

  // Gentle backup nudge: has data, and no backup in the last 30 days
  const expenseCount = useLiveQuery(() => db.expenses.count())
  const backup = lastBackupAt() // re-evaluated on each tab change
  const needsBackup =
    (expenseCount ?? 0) > 0 && (!backup || differenceInDays(new Date(), backup) > 30)

  return (
    <div className="mx-auto flex h-dvh max-w-lg flex-col bg-white text-slate-900">
      {needsBackup && tab !== 'settings' && (
        <button
          onClick={() => setTab('settings')}
          className="bg-amber-50 px-4 py-2 text-left text-xs text-amber-800"
        >
          {backup ? 'It’s been over 30 days since your last backup.' : 'Your spending lives only on this phone.'}{' '}
          <span className="font-semibold underline">Back up now →</span>
        </button>
      )}
      <main className="flex-1 overflow-y-auto">
        {tab === 'add' && <AddExpense />}
        {tab === 'summary' && <Summary />}
        {tab === 'history' && <History />}
        {tab === 'settings' && <Settings />}
      </main>
      <nav className="flex border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-xs font-medium ${
              tab === t.id ? 'text-blue-600' : 'text-slate-400'
            }`}
          >
            <span className="text-xl leading-none">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  )
}
