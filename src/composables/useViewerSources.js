import { reactive, watch } from 'vue'

/*
 * The feed's copy shows straight away, already loaded; the original upload,
 * up to 4096px a side, replaces it once it arrives, for zooming into. A
 * profile's picture or banner names its own (`full`): those addresses take
 * no size the same way.
 */
export function fullSrc(item) {
  if (item.full) return item.full

  const url = new URL(item.src)
  url.searchParams.set('name', 'orig')
  return url.href
}

// `current` is the one the viewer shows: its original is fetched as it shows.
export function useViewerSources(current) {
  const arrived = reactive(new Set())

  watch(current, item => {
    if (!item || item.video) return

    const src = fullSrc(item)
    if (arrived.has(src)) return

    const probe = new Image()
    probe.onload = () => arrived.add(src)
    probe.src = src
  }, { immediate: true })

  // A video's still stays the still. A photo keeps its original once that has
  // come, whether or not it is the one shown now.
  function srcOf(item) {
    if (item.video) return item.src

    const src = fullSrc(item)
    return arrived.has(src) ? src : item.src
  }

  return { srcOf }
}
