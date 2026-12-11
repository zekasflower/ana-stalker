import { onBeforeUnmount, ref, toValue } from 'vue'

// The link icon turns into a check for a moment once the link is copied.
const COPIED_FOR_MS = 1500

/**
 * A tweet's own link button, in the list (BaseTweet) and the grid
 * (BaseTweetCard): `copy()` puts `link` on the clipboard, and `copied` is
 * true for a moment after.
 */
export function useCopyLink(link) {
  const copied = ref(false)
  let timer = null

  async function copy() {
    try {
      await navigator.clipboard.writeText(toValue(link))
    } catch {
      // The browser refused (no permission, or the page isn't focused).
      // Nothing was copied, so no check.
      return
    }

    copied.value = true
    clearTimeout(timer)
    timer = setTimeout(() => { copied.value = false }, COPIED_FOR_MS)
  }

  onBeforeUnmount(() => clearTimeout(timer))

  return { copied, copy }
}
