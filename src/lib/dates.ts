import {
  endOfDay,
  endOfMonth,
  endOfWeek,
  endOfYear,
  startOfDay,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subDays,
  subMonths,
  subWeeks,
  subYears,
} from 'date-fns'

export type Period = 'day' | 'week' | 'month' | 'year'

export interface DateRange {
  start: Date
  end: Date
}

// Weeks run Monday–Sunday throughout the app
const WEEK = { weekStartsOn: 1 as const }

/** Current period containing `now` (device-local time). */
export function periodRange(period: Period, now: Date = new Date()): DateRange {
  switch (period) {
    case 'day':
      return { start: startOfDay(now), end: endOfDay(now) }
    case 'week':
      return { start: startOfWeek(now, WEEK), end: endOfWeek(now, WEEK) }
    case 'month':
      return { start: startOfMonth(now), end: endOfMonth(now) }
    case 'year':
      return { start: startOfYear(now), end: endOfYear(now) }
  }
}

/** The previous equivalent period (yesterday, last week, last month, last year). */
export function previousPeriodRange(period: Period, now: Date = new Date()): DateRange {
  switch (period) {
    case 'day':
      return periodRange('day', subDays(now, 1))
    case 'week':
      return periodRange('week', subWeeks(now, 1))
    case 'month':
      return periodRange('month', subMonths(now, 1))
    case 'year':
      return periodRange('year', subYears(now, 1))
  }
}

/** Inclusive ISO bounds for querying the `spent_at` index (stored as UTC ISO strings). */
export function isoBounds(range: DateRange): [string, string] {
  return [range.start.toISOString(), range.end.toISOString()]
}
