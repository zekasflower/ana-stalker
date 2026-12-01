const compact = new Intl.NumberFormat('en', {
  notation: 'compact',
  maximumFractionDigits: 1,
})

/** 313 -> "313", 3400 -> "3.4k", 241500253 -> "241.5M". Thousands take a
 *  lowercase k, as the design writes them. */
export function compactNumber(value) {
  return compact.format(Number(value) || 0).replace('K', 'k')
}

const monthYear = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' })

/** An ISO timestamp -> "July 2026" */
export function monthAndYear(iso) {
  if (!iso) return ''

  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : monthYear.format(date)
}

const dayMonth = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' })
const dayMonthYear = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

/**
 * When a tweet was posted, the way X writes it in a feed: how long ago for
 * the last day ("45s", "12m", "3h"), the day for this year ("Aug 30"), and
 * the year as well for anything older ("Aug 30, 2025").
 * X sends dates like "Sun Aug 30 18:30:13 +0000 2026".
 */
export function tweetDate(value, now = new Date()) {
  if (!value) return ''

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''

  // A clock running slightly behind X's would make a new tweet look like it
  // is from the future, so anything under a second counts as one.
  const seconds = Math.max(1, Math.floor((now - date) / 1000))

  if (seconds < 60) return `${seconds}s`
  if (seconds < 60 * 60) return `${Math.floor(seconds / 60)}m`
  if (seconds < 24 * 60 * 60) return `${Math.floor(seconds / 3600)}h`

  return date.getFullYear() === now.getFullYear()
    ? dayMonth.format(date)
    : dayMonthYear.format(date)
}
