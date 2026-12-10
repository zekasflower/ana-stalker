import { onBeforeUnmount, ref, watch } from 'vue'

/*
 * The search field with the dates keeps every tab to the tweets with its
 * words. `search` is the field and `words` what the feeds go by, set a little
 * after the typing stops, or at once on Enter, so a word isn't looked up
 * letter by letter.
 *
 * `onChanged` is called when the reader's own typing changed the words.
 */
export function useFeedSearch(onChanged) {
  const search = ref('')
  const words = ref('')

  let searchSettling = null

  /** Takes the field as it stands. True when that changed the words. */
  function applySearch() {
    clearTimeout(searchSettling)

    const text = search.value.trim().replace(/\s+/g, ' ')
    if (text === words.value) return false

    words.value = text
    return true
  }

  // Typed on a tweet's page, a search goes back to the feed, as the dates do.
  watch(search, () => {
    clearTimeout(searchSettling)
    searchSettling = setTimeout(searchNow, 800)
  })

  function searchNow() {
    if (applySearch()) onChanged()
  }

  onBeforeUnmount(() => clearTimeout(searchSettling))

  return { search, words, applySearch, searchNow }
}
