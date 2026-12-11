import { computed, ref, shallowRef, watch } from 'vue'
import Panzoom from '@panzoom/panzoom'

const MAX_ZOOM = 4
// How many times the size it is shown at a double click takes a photo to.
const DOUBLE_CLICK_ZOOM = 2
// How much of a zoom one pixel of wheel is. A trackpad sends many small
// events and a mouse wheel few big ones, so the zoom goes by the distance,
// not by the event. A trackpad pinch arrives as a wheel with ctrl held, in
// much smaller numbers.
const WHEEL_RATE = 0.002
const PINCH_RATE = 0.01

/*
 * Zoom and pan come from Panzoom: the wheel, a pinch or a double click zooms
 * where it points, and a zoomed photo drags. `zoom` reads in the photo's own
 * size, like the design's "70%": a big photo fitted to the screen shows under
 * 100%.
 *
 * On a phone or tablet (`touch`) two fingers zoom, as in a phone's gallery:
 * a pinch on the screen, or on a trackpad, whose two fingers moved together
 * then move about in the photo. Two taps zoom in and back out as well
 * (useViewerTaps). The wheel's zoom is the mouse's.
 *
 * Panzoom works out where a zoom points from the photo's margins, so the
 * photo is centred with those (`m-auto`) and not by its parent.
 *
 * `viewport` is the viewer's template ref for the track's box, `fit` and
 * `room` come from useViewerSizing, and `touch` says the viewer is worked by
 * finger.
 */
export function useViewerZoom({ viewport, items, index, current, fit, room, touch }) {
  const image = shallowRef(null)
  const scale = ref(1)
  let panzoom = null
  // Zooms in on where an event points, or back out: set while a photo shows.
  let toggle = null

  // The shown photo, found on the track once it is drawn; none for a video.
  watch([viewport, index, items], () => {
    const slide = viewport.value?.firstElementChild?.children[index.value]
    image.value = current.value && !current.value.video ? (slide?.querySelector('img') ?? null) : null
  }, { flush: 'post' })

  const maxZoom = computed(() => Math.max(MAX_ZOOM, fit.value))
  const zoomed = computed(() => scale.value > 1.001)

  /**
   * Where the photo may sit at a scale: it moves only as far as it overflows
   * the space, so an edge never comes inside it, and a side that fits stays in
   * the middle. Panzoom's own `contain` can't do this for a photo smaller than
   * the space around it.
   */
  function held(element, x, y, at) {
    const reach = (size, space) => Math.max(0, size * at - space) / 2 / at
    const maxX = reach(element.offsetWidth, room.width)
    const maxY = reach(element.offsetHeight, room.height)

    return {
      x: Math.min(Math.max(x, -maxX), maxX),
      y: Math.min(Math.max(y, -maxY), maxY),
    }
  }

  watch(image, (element, _, onCleanup) => {
    if (!element) return

    // Panzoom draws on the next frame, which can come after the photo has been
    // left; by then it is no longer Panzoom's to move.
    let left = false

    const instance = Panzoom(element, {
      minScale: 1,
      maxScale: maxZoom.value / fit.value,
      panOnlyWhenZoomed: true,
      cursor: '',
      // Panzoom keeps every press to itself. Only a zoomed photo's is its own,
      // though: at rest the press is the track's, to drag to the next one.
      handleStartEvent(event) {
        if (instance.getScale() <= 1.001) return

        event.preventDefault()
        event.stopPropagation()
      },
      // Panzoom's own, but held in view. Where it had the photo further out,
      // it's told, or the next drag or zoom would start from out there.
      setTransform(target, { scale: at, x, y }, options) {
        if (left) return

        const to = held(target, x, y, at)
        target.style.transform = `scale(${at}) translate(${to.x}px, ${to.y}px)`

        if (to.x !== x || to.y !== y) instance.pan(to.x, to.y, { force: true, animate: options.animate })
      },
    })

    function onChange(event) {
      scale.value = event.detail.scale
    }

    function onWheel(event) {
      event.preventDefault()

      // A trackpad's pinch comes as a wheel with ctrl held, and its two
      // fingers moved together as a wheel without. Some mice count in lines,
      // not pixels.
      const pinch = event.ctrlKey
      const lines = event.deltaMode === 1 ? 16 : 1

      // By finger only the pinch zooms. The two fingers moved together move
      // about in a zoomed photo, as a finger on the screen does; on one that
      // isn't zoomed they are the track's, on to the next (useViewerTrack).
      if (touch.value && !pinch) {
        const at = instance.getScale()

        if (at > 1.001) {
          instance.pan(-event.deltaX * lines / at, -event.deltaY * lines / at, { relative: true })
        }

        return
      }

      // Nor is a sideways sweep a zoom with a mouse: that is the track's too.
      if (!pinch && Math.abs(event.deltaX) > Math.abs(event.deltaY)) return

      const distance = event.deltaY * lines
      const rate = pinch ? PINCH_RATE : WHEEL_RATE

      instance.zoomToPoint(instance.getScale() * Math.exp(-distance * rate), event)
    }

    const parent = element.parentElement

    /*
     * A double click zooms in on where it points, to twice the size the photo
     * is shown at; on a zoomed photo it goes back. A big photo's real size
     * was too far a jump on a phone: the pinch and the wheel go on to that.
     * Panzoom's zoomToPoint can't animate, so this gives its `zoom` the same
     * point: the pointer from the photo's middle, which is the space's, at
     * the new scale.
     */
    function onDblclick(event) {
      if (instance.getScale() > 1.001) {
        instance.zoom(1, { animate: true })
        return
      }

      const to = DOUBLE_CLICK_ZOOM
      const frame = parent.getBoundingClientRect()

      instance.zoom(to, {
        animate: true,
        focal: {
          x: (event.clientX - frame.left - frame.width / 2) * to,
          y: (event.clientY - frame.top - frame.height / 2) * to,
        },
      })
    }

    // By finger the two taps are counted by the viewer's taps, which also hold
    // the first one's move back; not every phone sends a double click of its
    // own.
    function onMouseDblclick(event) {
      if (!touch.value) onDblclick(event)
    }

    element.addEventListener('panzoomchange', onChange)
    element.addEventListener('dblclick', onMouseDblclick)
    parent.addEventListener('wheel', onWheel, { passive: false })
    panzoom = instance
    toggle = onDblclick
    scale.value = 1

    onCleanup(() => {
      element.removeEventListener('panzoomchange', onChange)
      element.removeEventListener('dblclick', onMouseDblclick)
      parent.removeEventListener('wheel', onWheel)
      instance.destroy()
      // The photo stays on the track beside the next one, so it is put back as
      // it was: Panzoom leaves its zoom and its styles on it.
      left = true
      instance.resetStyle()
      element.style.transform = ''
      if (panzoom === instance) panzoom = null
      if (toggle === onDblclick) toggle = null
    })
  }, { flush: 'post' })

  // When the window, and so the fit, changes: the new limit, and the photo held
  // in view again at the scale it has.
  watch([fit, maxZoom, () => room.width, () => room.height], () => {
    if (!panzoom) return

    panzoom.setOptions({ maxScale: maxZoom.value / fit.value })
    panzoom.zoom(panzoom.getScale(), { animate: false })
  })

  const zoom = computed({
    get: () => fit.value * scale.value,
    set: value => panzoom?.zoom(value / fit.value, { animate: true }),
  })

  function toggleZoom(event) {
    toggle?.(event)
  }

  return { image, zoom, maxZoom, zoomed, toggleZoom }
}
