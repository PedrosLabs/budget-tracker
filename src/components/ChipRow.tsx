export interface ChipItem {
  id: number
  label: string
  color: string
}

interface Props {
  items: ChipItem[]
  selectedId: number | null
  onSelect: (id: number) => void
}

/** Single-tap selectable chips, used for categories and payment methods. */
export default function ChipRow({ items, selectedId, onSelect }: Props) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => {
        const selected = item.id === selectedId
        return (
          <button
            key={item.id}
            onClick={() => onSelect(item.id)}
            className={`rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
              selected ? 'text-white' : 'border-slate-200 bg-white text-slate-700'
            }`}
            style={selected ? { backgroundColor: item.color, borderColor: item.color } : undefined}
            aria-pressed={selected}
          >
            {item.label}
          </button>
        )
      })}
    </div>
  )
}
