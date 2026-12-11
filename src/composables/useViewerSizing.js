import { computed, reactive, watch } from 'vue'

/*
 * The photo fits the space between the bars, never past its own size, as on
 * X. Its own size comes with the tweet, or failing that from the photo once
 * it loads.
 *
 * `area` is the viewer's template ref for that space, and `current` the one
 * shown.
 */
export function useViewerSizing({ area, current }) {
  const room = reactive({ width: 0, height: 0 })

  watch(area, (element, _, onCleanup) => {
    if (!element) return

    const observer = new ResizeObserver(([entry]) => {
      room.width = entry.contentRect.width
      room.height = entry.contentRect.height
    })

    observer.observe(element)
    onCleanup(() => observer.disconnect())
  }, { flush: 'post' })

  const measured = reactive({})

  function measure(item, event) {
    const { naturalWidth: width, naturalHeight: height } = event.target
    if (width && height && !item.width) measured[item.key] = { width, height }
  }

  function naturalOf(item) {
    if (!item) return null

    return measured[item.key] ?? (item.width && item.height ? { width: item.width, height: item.height } : null)
  }

  function fitOf(size) {
    if (!size || !room.width || !room.height) return 1

    return Math.min(1, room.width / size.width, room.height / size.height)
  }

  // The shown one's, which the zoom is counted from.
  const fit = computed(() => fitOf(naturalOf(current.value)))

  // Each one's own, since the ones either side are drawn too (see the track).
  function boxOf(item) {
    const size = naturalOf(item)
    if (!size) return null

    const by = fitOf(size)
    return { width: `${Math.round(size.width * by)}px`, height: `${Math.round(size.height * by)}px` }
  }

  return { room, fit, measure, boxOf }
}
