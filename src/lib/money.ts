/** Parse user input like "12.50", "£12.5" or "12" into pence; null if invalid. */
export function parsePoundsToPence(input: string): number | null {
  const cleaned = input.replace(/[£,\s]/g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null
  const [pounds, pennies = ''] = cleaned.split('.')
  return parseInt(pounds, 10) * 100 + parseInt(pennies.padEnd(2, '0') || '0', 10)
}

/** Format pence as £x.xx (always two decimals, thousands separators). */
export function formatPence(pence: number): string {
  const sign = pence < 0 ? '-' : ''
  const abs = Math.abs(pence)
  const pounds = Math.floor(abs / 100).toLocaleString('en-GB')
  const pennies = String(abs % 100).padStart(2, '0')
  return `${sign}£${pounds}.${pennies}`
}
