import { onBeforeUnmount, ref } from 'vue'

/**
 * Whether the screen matches `query` ("(min-width: 80rem)", say), kept up to
 * date as the window is resized. For what CSS alone can't change, like where
 * a calendar opens.
 */
export function useMediaQuery(query) {
  const list = window.matchMedia(query)
  const matches = ref(list.matches)

  function update(event) {
    matches.value = event.matches
  }

  list.addEventListener('change', update)
  onBeforeUnmount(() => list.removeEventListener('change', update))

  return matches
}
