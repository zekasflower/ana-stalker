import { onScopeDispose, shallowRef } from 'vue'

// Often enough that "3m" turns to "4m" about when it should; a tweet under a
// minute old counts its seconds in steps of this.
const TICK_MS = 10_000

const now = shallowRef(new Date())
let users = 0
let timer = null

function tick() {
  now.value = new Date()
}

// A tab in the background has its timers slowed right down, so the clock is
// set straight the moment the tab is looked at again.
function onVisibilityChange() {
  if (!document.hidden) tick()
}

/**
 * The time, as a ref that moves on by itself, so anything worked out from it
 * ("3m ago") stays true while the page sits open. Every caller shares the one
 * clock, which runs only while something is using it.
 */
export function useNow() {
  if (!users++) {
    tick()
    timer = setInterval(tick, TICK_MS)
    document.addEventListener('visibilitychange', onVisibilityChange)
  }

  onScopeDispose(() => {
    if (--users) return

    clearInterval(timer)
    document.removeEventListener('visibilitychange', onVisibilityChange)
  })

  return now
}
