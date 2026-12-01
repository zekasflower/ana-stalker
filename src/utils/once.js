// Lookups that are out, by what they're for. Kept outside any component, so
// leaving a page and coming back mid-lookup, or two parts of the page asking
// for the same thing, wait on the first lookup instead of asking again.
const pending = new Map()

/** Runs `lookup` unless one for `key` is already out, and shares its result. */
export function once(key, lookup) {
  if (!pending.has(key)) {
    pending.set(key, lookup().finally(() => pending.delete(key)))
  }

  return pending.get(key)
}
