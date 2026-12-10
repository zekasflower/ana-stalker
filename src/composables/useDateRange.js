import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { parseDate } from '@internationalized/date'

import { useNow } from '@/composables/useNow'

const X_BEGAN = '2006-03-21'

/** A moment -> its day by the reader's clock, as a date field writes it. */
function dayOf(moment) {
  const date = new Date(moment)
  if (Number.isNaN(date.getTime())) return ''

  const pad = number => String(number).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** "2026-11-20" -> the moment that day starts by the reader's clock, or the
 *  day `days` after it does. */
function startOf(day, days = 0) {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date + days).getTime()
}

/*
 * The dates under the tabs keep every tab to a stretch of days, either end
 * left open. `from` and `to` are the fields: a calendar date each, as Nuxt
 * UI's date field and calendar give them, or nothing. They start at the day
 * the account was made and today, which is everything, so no limit at all.
 * `dates` is what the feeds go by: the days as moments, once they are
 * narrower than that, set a little after the fields settle. Typing a year
 * passes through 0002, 0020 and 0202 on its way to 2026, and a day through
 * 2 on its way to 25, and each would otherwise be looked up.
 *
 * `profile` is the account the dates are for, and `onChanged` is called when
 * the reader's own picking changed the dates.
 */
export function useDateRange(profile, onChanged) {
  const from = shallowRef(null)
  const to = shallowRef(null)
  const dates = ref(null)

  // Nothing to find before the account was made, or after today. Written as a
  // date field's value reads ("2026-11-20"), which sorts as dates do, and as
  // the calendar dates the fields and their calendars are held to.
  const now = useNow()
  const firstDay = computed(() => dayOf(profile.value?.joinedAt) || X_BEGAN)
  const lastDay = computed(() => dayOf(now.value))
  const firstDate = computed(() => parseDate(firstDay.value))
  const lastDate = computed(() => parseDate(lastDay.value))

  // A field's date inside those two, written the same way. Anything else in
  // a field counts as empty.
  function dayIn(field) {
    const day = field.value?.toString() ?? ''

    return /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= firstDay.value && day <= lastDay.value ? day : ''
  }

  let settling = null

  /** Takes the fields as they stand. True when that changed the dates. */
  function applyDates() {
    clearTimeout(settling)

    const days = [from, to].map(dayIn)
    // The wrong way round is read the right way round.
    if (days[0] && days[1] && days[0] > days[1]) days.reverse()

    // The first day there could be a tweet from, and today, are where the
    // fields start: an end left there is an end left open.
    const first = days[0] === firstDay.value ? '' : days[0]
    const last = days[1] === lastDay.value ? '' : days[1]
    const key = first || last ? `${first}..${last}` : ''

    if (key === (dates.value?.key ?? '')) return false

    dates.value = key
      ? {
          key,
          since: first ? startOf(first) : undefined,
          // The last day counts in full: up to the start of the day after.
          until: last ? startOf(last, 1) : undefined,
        }
      : null

    return true
  }

  // Picked on a tweet's page, dates go back to the feed, as picking a tab does.
  watch([from, to], () => {
    clearTimeout(settling)
    settling = setTimeout(() => { if (applyDates()) onChanged() }, 600)
  })

  // Back to everything: the day the account was made, to today.
  function clearDates() {
    from.value = firstDate.value
    to.value = lastDate.value

    if (applyDates()) onChanged()
  }

  // The fields follow the two ends while they are still on them: From when
  // the profile arrives with the day it was made, To when midnight passes.
  watch(firstDate, (day, before) => {
    if (!before || from.value?.compare(before) === 0) from.value = day
  }, { immediate: true })

  watch(lastDate, (day, before) => {
    if (!before || to.value?.compare(before) === 0) to.value = day
  }, { immediate: true })

  // A day picked in a field's calendar is that field's date, there and then,
  // without the pause typing gets. (ProfileDates sets the field and closes
  // its calendar first.)
  function datesPicked() {
    if (applyDates()) onChanged()
  }

  // The next profile starts with all of its own. (Not clearDates(), which
  // would also leave a tweet's page the reader has just arrived at.)
  function reset() {
    from.value = firstDate.value
    to.value = lastDate.value
    applyDates()
  }

  onBeforeUnmount(() => clearTimeout(settling))

  return { from, to, dates, firstDate, lastDate, clearDates, datesPicked, reset }
}
