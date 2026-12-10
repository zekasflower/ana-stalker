import { computed, ref, toRef, watch } from 'vue'

import { useBusy } from '@/composables/useBusy'
import { useMediaViewer, viewerItems } from '@/composables/useMediaViewer'
import { useGeneralStore } from '@/stores/general'

/*
 * "See all media", under the tabs: the viewer over everything the Media tab
 * lists, from the newest. It shows that tab's feed, kept to the words
 * searched for and the dates picked like the tab is, so the first page is
 * fetched here if the tab was never opened. The viewer asks for each next
 * one as the end of what it has comes near (MediaViewer), and it joins the
 * strip as it arrives.
 *
 * Paged with the feeds' own loadMore() and its state (useTargetFeeds).
 * `onLeave` goes back to the feed from a tweet's page.
 */
export function useAllMedia({ feedKey, profile, tab, loadMore, loadingMore, loadMoreFailed, recheckEnd, onLeave }) {
  const store = useGeneralStore()
  const viewer = useMediaViewer()

  const allMedia = computed(() => (store.mediaFor(feedKey.value) ?? []).flatMap(viewerItems))
  // The feed whose media the viewer is paging through, while it is.
  const showingAllOf = ref(null)

  // What the viewer pages with. A page that fails ends it, as it ends the
  // Media tab's own paging until "Try again" there.
  const allMediaPaging = {
    load: () => loadMore('media'),
    loading: toRef(loadingMore, 'media'),
    left: computed(() => (
      Boolean(store.nextMediaCursorFor(feedKey.value)) && !loadMoreFailed.media
    )),
  }

  // The first page is on its way, for this button or for the Media tab.
  const mediaOpening = computed(() => loadingMore.media && !store.mediaFor(feedKey.value))
  // Nothing to open: the tweets can't be read, or the feed came back empty.
  const noMedia = computed(() => (
    Boolean(profile.value?.isProtected) || store.mediaFor(feedKey.value)?.length === 0
  ))

  const busy = useBusy()

  async function seeAllMedia() {
    const key = feedKey.value

    // A page that failed before, the first or a later one, is asked for again:
    // the click is the retry. For a later one, with the Media tab open, the
    // end of the feed is looked at again, or its "Try again" would be gone
    // with nothing asked for.
    if (loadMoreFailed.media) {
      loadMoreFailed.media = false
      recheckEnd()
    }

    if (!store.mediaFor(key)) {
      // The screen blurs under the drawing logo until the viewer opens.
      const done = busy.start('Loading media')

      try {
        await loadMore('media')
      } finally {
        done()
      }

      if (key !== feedKey.value) return

      // It didn't come. The Media tab is where that is said, with its
      // "Try again", so the reader is taken there.
      if (!store.mediaFor(key)) {
        tab.value = 'media'
        onLeave()
        return
      }
    }

    if (!allMedia.value.length) return

    showingAllOf.value = key
    viewer.show(allMedia.value, 0, allMediaPaging)
  }

  watch(viewer.open, isOpen => {
    if (!isOpen) showingAllOf.value = null
  })

  watch([showingAllOf, allMedia], ([key, list]) => {
    if (!key || key !== feedKey.value) return

    if (list.length > viewer.items.value.length) viewer.items.value = list
  })

  return { seeAllMedia, mediaOpening, noMedia }
}
