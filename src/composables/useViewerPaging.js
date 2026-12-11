import { computed, watch } from 'vue'

const STRIP_REACH = 200
const NEAR_END = 5

/*
 * A list that is still arriving ("See all media") gets its next part as its
 * end comes near, by either road: the strip scrolled towards it, or the
 * arrows reaching the last few. Like the feed, an end that is in reach
 * without scrolling counts, so a first part that all fits brings the next.
 * Whoever opened the viewer does the fetching (`more`, in useMediaViewer).
 *
 * `strip` is the thumbnails' own element, once there is one.
 */
export function useViewerPaging({ open, items, index, more, strip }) {
  const loadingMore = computed(() => Boolean(more.value?.loading.value))
  const moreLeft = computed(() => Boolean(more.value?.left.value))

  function askForMore() {
    if (!open.value || !moreLeft.value || loadingMore.value) return

    const element = strip.value
    const stripNearEnd = element
      && element.scrollWidth - element.scrollLeft - element.clientWidth < STRIP_REACH

    if (stripNearEnd || index.value >= items.value.length - NEAR_END) more.value.load()
  }

  // Scrolling asks as it goes (see the strip); this asks whenever the answer
  // could have changed without it: on opening, on stepping, and once a part
  // has arrived, which may still leave the end in reach.
  watch([open, strip, items, index, loadingMore, moreLeft], askForMore, { flush: 'post' })

  return { loadingMore, moreLeft, askForMore }
}
