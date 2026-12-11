import { watch } from 'vue'
import EmblaCarousel from 'embla-carousel'
import { WheelGesturesPlugin } from 'embla-carousel-wheel-gestures'

/*
 * The media stand side by side on a track that slides: Embla, which Nuxt UI's
 * own carousel is built on, so it comes installed with it. A finger (or the
 * mouse) drags the track to the next or the last one, and the arrows, keys
 * and thumbnails slide it there. Only the shown one and the two beside it are
 * drawn, which is all a drag can reach and has the next already loaded; the
 * rest of a long list are empty places. A zoomed photo drags inside itself
 * instead, and a second finger is a pinch, not a swipe.
 *
 * Two fingers swept sideways on a trackpad drag it as well: the browser sends
 * those as wheel turns, which Embla's wheel plugin (also Nuxt UI's) reads as
 * a drag.
 *
 * `viewport` is the viewer's template ref for the box the track slides in,
 * and `index` the one shown, which the track follows and sets.
 */
export function useViewerTrack({ viewport, index, hasMany, zoomed }) {
  let embla = null

  watch(viewport, (element, _, onCleanup) => {
    if (!element) return

    const instance = EmblaCarousel(element, {
      startIndex: index.value,
      watchDrag: (_, event) => hasMany.value && !zoomed.value && !(event.touches?.length > 1),
    }, [WheelGesturesPlugin()])

    instance.on('select', () => { index.value = instance.selectedScrollSnap() })
    embla = instance

    onCleanup(() => {
      instance.destroy()
      if (embla === instance) embla = null
    })
  }, { flush: 'post' })

  // From one to the one beside it slides. Further (a thumbnail, or round from
  // an end to the other) goes at once, past places that have nothing drawn, as
  // does every move for readers who prefer reduced motion.
  watch(index, (to, from) => {
    if (!embla || embla.selectedScrollSnap() === to) return

    // A part that has just arrived: Embla counts its slides a moment later.
    if (to >= embla.slideNodes().length) embla.reInit()

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    embla.scrollTo(to, still || Math.abs(to - from) > 1)
  }, { flush: 'post' })
}
