import { computed, ref, watch } from 'vue'

// How far a drag goes before it is read as down or sideways.
const SLOP = 8
// Let go past this much of the space's height and the viewer closes; a quick
// flick down (in pixels a millisecond) closes from nearer.
const FAR = 0.2
const FLICK = 0.5
const FLICK_FROM = 30
// With no wheel turn for this long, the two fingers are off the trackpad.
const WHEEL_IDLE = 150
// How long what is left of a closing move is kept from the page, at least:
// the viewer leaving can hold the turns up for longer than a pause.
const SWALLOW_LEAST = 500

/*
 * On a phone or tablet (`touch`) the viewer closes on a swipe down, as a
 * phone's gallery does: the media come down with the finger and the page
 * shows through from behind; let go far enough down, or flick, and the viewer
 * closes, and short of that the media go back up. A mouse's drag does the
 * same, and so do two fingers moved down a trackpad, which close it once
 * they have gone far enough: the browser doesn't say when they lift.
 *
 * Sideways is the track's (useViewerTrack) and a zoomed photo is moved about
 * in (useViewerZoom), so neither is a pull.
 *
 * `stage` is the viewer's template ref for the media's space. `pull` is how
 * far down it is, `fade` how much of the viewer's color is left, and
 * `pulling` says a finger has hold of it, which is no time to ease anything.
 */
export function useViewerDismiss({ stage, touch, zoomed, open, downloading }) {
  const pull = ref(0)
  const pulling = ref(false)
  const height = ref(1)

  const fade = computed(() => Math.max(0.2, 1 - pull.value / (height.value * 0.75)))

  // It closes where it was let go, so it is put back as it opens next.
  watch(open, isOpen => {
    if (!isOpen) return

    pull.value = 0
    pulling.value = false
  })

  function grab(element) {
    height.value = element.offsetHeight || 1
    pulling.value = true
  }

  function letGo(close) {
    pulling.value = false

    if (close) open.value = false
    else pull.value = 0
  }

  const far = () => pull.value > Math.max(100, height.value * FAR)
  const free = () => touch.value && !zoomed.value && !downloading.value

  watch(stage, (element, _, onCleanup) => {
    if (!element) return

    // A finger's or a mouse's drag, from its press: not yet a pull until it
    // has gone further down than sideways.
    let drag = null
    // A mouse's drag ends in a click, which would be taken for a tap.
    let dropClick = false

    function onDown(event) {
      dropClick = false

      // A second finger makes it a pinch.
      if (drag) return end(false)

      if (!free() || event.target.closest('button')) return
      if (event.pointerType === 'mouse' && event.button !== 0) return

      drag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        pulled: false,
        lastY: event.clientY,
        lastTime: event.timeStamp,
        speed: 0,
      }

      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
      window.addEventListener('pointercancel', onCancel)
    }

    function onMove(event) {
      if (event.pointerId !== drag?.id) return

      const across = event.clientX - drag.x
      const down = event.clientY - drag.y

      if (!drag.pulled) {
        if (Math.hypot(across, down) < SLOP) return
        if (down <= Math.abs(across)) return end(false)

        drag.pulled = true
        grab(element)
        // The track has had the drag from its start too: from here it hears
        // no more of it.
        window.addEventListener('mousemove', hush, true)
        element.addEventListener('touchmove', hush, { capture: true, passive: false })
      }

      const since = event.timeStamp - drag.lastTime
      if (since > 0) drag.speed = (event.clientY - drag.lastY) / since

      drag.lastY = event.clientY
      drag.lastTime = event.timeStamp
      pull.value = Math.max(0, down - SLOP)
    }

    function onUp(event) {
      if (event.pointerId !== drag?.id) return

      const flicked = drag.speed > FLICK
        && event.timeStamp - drag.lastTime < 100
        && pull.value > FLICK_FROM

      if (drag.pulled && event.pointerType === 'mouse') dropClick = true
      end(far() || flicked)
    }

    function onCancel(event) {
      if (event.pointerId === drag?.id) end(false)
    }

    function end(close) {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      window.removeEventListener('mousemove', hush, true)
      element.removeEventListener('touchmove', hush, { capture: true })

      const pulled = drag?.pulled
      drag = null

      if (pulled) letGo(close)
    }

    function hush(event) {
      event.stopPropagation()
      if (event.cancelable) event.preventDefault()
    }

    function onClick(event) {
      if (!dropClick) return

      dropClick = false
      hush(event)
    }

    /*
     * Two fingers on a trackpad come as wheel turns, with nothing to mark
     * where one move ends but a pause. What the move is, a pull or not, is
     * settled by its first turn and holds until the pause.
     */
    let wheel = null
    let wheelTimer = 0

    function onWheel(event) {
      if (!touch.value) return

      clearTimeout(wheelTimer)
      wheelTimer = setTimeout(onWheelPause, WHEEL_IDLE)

      if (!wheel) {
        const isPull = free() && !drag && !event.ctrlKey
          && Math.abs(event.deltaY) > Math.abs(event.deltaX)

        wheel = isPull ? 'pull' : 'other'
        if (isPull) grab(element)
      }

      if (wheel !== 'pull') return

      // Not the track's, nor the photo's.
      hush(event)

      // Some mice count in lines, not pixels.
      const lines = event.deltaMode === 1 ? 16 : 1
      pull.value = Math.max(0, pull.value - event.deltaY * lines)

      if (far()) {
        wheel = 'done'
        letGo(true)
        swallowWheel()
      }
    }

    function onWheelPause() {
      if (wheel === 'pull') letGo(false)
      wheel = null
    }

    element.addEventListener('pointerdown', onDown, true)
    element.addEventListener('wheel', onWheel, { capture: true, passive: false })
    window.addEventListener('click', onClick, true)

    onCleanup(() => {
      end(false)
      clearTimeout(wheelTimer)
      element.removeEventListener('pointerdown', onDown, true)
      element.removeEventListener('wheel', onWheel, { capture: true })
      window.removeEventListener('click', onClick, true)
    })
  }, { flush: 'post' })

  return { pull, fade, pulling }
}

// A trackpad's move runs on after the fingers lift. What is left of the one
// that closed the viewer would scroll the page behind it, so it goes nowhere.
function swallowWheel() {
  const least = performance.now() + SWALLOW_LEAST
  let timer = 0

  function eat(event) {
    event.preventDefault()
    event.stopPropagation()
    clearTimeout(timer)
    timer = setTimeout(stop, Math.max(WHEEL_IDLE, least - performance.now()))
  }

  function stop() {
    window.removeEventListener('wheel', eat, { capture: true })
  }

  window.addEventListener('wheel', eat, { capture: true, passive: false })
  timer = setTimeout(stop, SWALLOW_LEAST)
}
