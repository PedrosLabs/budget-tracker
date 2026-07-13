const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫'] as const

interface Props {
  onDigit: (digits: string) => void
  onBackspace: () => void
}

export default function NumericKeypad({ onDigit, onBackspace }: Props) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {KEYS.map((key) => (
        <button
          key={key}
          onClick={() => (key === '⌫' ? onBackspace() : onDigit(key))}
          aria-label={key === '⌫' ? 'Delete' : key}
          className="rounded-2xl bg-slate-100 py-4 text-2xl font-semibold text-slate-800 active:bg-slate-300"
        >
          {key}
        </button>
      ))}
    </div>
  )
}
