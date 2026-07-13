import { useEffect, useState } from 'react'

interface Props {
  message: string | null
  onDone: () => void
}

/** Brief confirmation toast; auto-dismisses after 1.5s. */
export default function Toast({ message, onDone }: Props) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (!message) return
    setVisible(true)
    const hide = setTimeout(() => setVisible(false), 1200)
    const done = setTimeout(onDone, 1500)
    return () => {
      clearTimeout(hide)
      clearTimeout(done)
    }
  }, [message, onDone])

  if (!message) return null
  return (
    <div
      className={`pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center transition-opacity duration-300 ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div className="rounded-full bg-slate-900/90 px-4 py-2 text-sm font-medium text-white shadow-lg">
        {message}
      </div>
    </div>
  )
}
