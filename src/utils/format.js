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

const dayMonthYear = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

/** X sends "Sun Aug 30 18:30:13 +0000 2026" -> "Aug 30, 2026" */
export function tweetDate(value) {
  if (!value) return ''

  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : dayMonthYear.format(date)
}
