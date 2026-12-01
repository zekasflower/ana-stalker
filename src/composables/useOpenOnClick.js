import { onBeforeUnmount, toValue } from 'vue'
import { useRouter } from 'vue-router'

// Clicks that belong to something inside the tweet: its links and buttons,
// and its photos and videos.
const OWN_CLICKS = 'a, button, input, textarea, select, label, video, audio, img, [role="button"]'

// A click on text waits this long to see whether it starts a double click,
// which selects a word instead.
const DOUBLE_CLICK_MS = 300

// Moving further than this between press and release is a drag (selecting,
// or pulling the media strip along), not a click.
const DRAG_PX = 5

/**
 * Makes a whole tweet open `path`, as on X, wherever a click lands that
 * nothing inside it wants: the space around its parts, and its text. Text
 * still selects, by dragging or double clicking, and a tweet inside it (a
 * quote) opens its own page. Cmd/Ctrl-click and the middle button open the
 * page in a new tab, like a link.
 *
 * Bind the returned handlers on the tweet's root, which also needs the
 * `data-tweet` attribute.
 */
export function useOpenOnClick(path, enabled = true) {
  const router = useRouter()
  let pressedAt = null
  let timer = null

  onBeforeUnmount(() => clearTimeout(timer))

  function isLeftForUs(event) {
    const root = event.currentTarget
    const { target } = event

    if (!toValue(enabled) || event.defaultPrevented) return false
    if (target.closest('[data-tweet]') !== root) return false
    if (target.closest(OWN_CLICKS)) return false

    if (pressedAt && Math.hypot(event.clientX - pressedAt.x, event.clientY - pressedAt.y) > DRAG_PX) {
      return false
    }

    return !hasSelectionIn(root)
  }

  function hasSelectionIn(root) {
    const selection = window.getSelection()
    return Boolean(selection && !selection.isCollapsed && selection.containsNode(root, true))
  }

  function openInNewTab() {
    window.open(router.resolve(toValue(path)).href, '_blank', 'noopener')
  }

  function onPointerdown(event) {
    pressedAt = { x: event.clientX, y: event.clientY }
  }

  function onClick(event) {
    clearTimeout(timer)

    // The second click of a double click: it has selected a word.
    if (event.button !== 0 || event.detail > 1 || !isLeftForUs(event)) return

    if (event.metaKey || event.ctrlKey) {
      openInNewTab()
      return
    }

    if (event.shiftKey || event.altKey) return

    const root = event.currentTarget
    const onText = root.contains(event.target.closest('p, span'))

    if (!onText) {
      router.push(toValue(path))
      return
    }

    timer = setTimeout(() => {
      if (!hasSelectionIn(root)) router.push(toValue(path))
    }, DOUBLE_CLICK_MS)
  }

  function onAuxclick(event) {
    if (event.button !== 1 || !isLeftForUs(event)) return

    event.preventDefault()
    openInNewTab()
  }

  return { pointerdown: onPointerdown, click: onClick, auxclick: onAuxclick }
}
