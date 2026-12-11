const NOT_EMPTY = 'img, video, button, input, ol, [data-control]'
const DOUBLE_TAP = 280

/*
 * What a press on the viewer does, away from its buttons.
 *
 * The viewer fills the screen, so it has no backdrop to click. With a mouse,
 * a click on the empty space around the media closes it instead, anywhere
 * that isn't the media or a control. Only a click that also began there: a
 * zoomed photo's drag can end outside the photo, and that still counts as a
 * click on what holds both ends. The press is read on its way down (capture),
 * since Panzoom keeps a zoomed photo's own from travelling up.
 *
 * By finger (`touch`) the space is for moving about, as in a phone's stories:
 * a tap on the right half of it, photo included, shows the next one and a tap
 * on the left half the one before, along with the swipe (useViewerTrack).
 * Nothing there closes the viewer; the X does.
 *
 * Two taps on a photo zoom it, and two more put it back, as in a phone's
 * gallery, so one tap on a photo waits to see whether a second follows. A tap
 * beside the photo has nothing to wait for. A zoomed photo keeps its single
 * taps: the halves would move on from what is being looked at. So does a
 * video, for its own controls.
 *
 * `stage` is the viewer's template ref for the media's space and `image` the
 * photo shown (useViewerZoom).
 */
export function useViewerTaps({ stage, image, touch, hasMany, zoomed, open, downloading, step, toggleZoom }) {
  let pressedEmpty = false
  let tapTimer = 0
  let lastPhotoTap = -Infinity

  function onPress(event) {
    pressedEmpty = !event.target.closest(NOT_EMPTY)
  }

  function onClick(event) {
    if (touch.value) onTap(event)
    else if (pressedEmpty && !event.target.closest(NOT_EMPTY) && !downloading.value) open.value = false
  }

  function onTap(event) {
    if (!stage.value.contains(event.target) || event.target.closest('button, video[controls]')) return

    const onPhoto = event.target === image.value
    clearTimeout(tapTimer)

    if (onPhoto && event.timeStamp - lastPhotoTap < DOUBLE_TAP) {
      lastPhotoTap = -Infinity
      toggleZoom(event)
      return
    }

    if (onPhoto) lastPhotoTap = event.timeStamp
    if (!hasMany.value || zoomed.value) return

    const frame = stage.value.getBoundingClientRect()
    const direction = event.clientX < frame.left + frame.width / 2 ? -1 : 1

    if (onPhoto) tapTimer = setTimeout(() => open.value && step(direction), DOUBLE_TAP)
    else step(direction)
  }

  return { onPress, onClick }
}
