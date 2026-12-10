import { computed, ref } from 'vue'
import { defineStore, acceptHMRUpdate } from 'pinia'

// Kept in the browser, like the lookup count (useStalkGuard), so the list is
// still there next time.
const STORAGE_KEY = 'stalk:targets'

/**
 * What the Targets page shows of an account: the top of its profile, as it
 * was when last seen. A saved target has this shape too, so the Targets page
 * can save one again as it stands.
 */
function snapshot(profile) {
  return {
    handle: profile.handle,
    name: profile.name,
    avatar: profile.avatar,
    banner: profile.banner,
    bioParts: profile.bioParts ?? [],
  }
}

// Anything unreadable counts as no targets, rather than breaking the page.
function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    return Array.isArray(saved) ? saved.filter(target => typeof target?.handle === 'string') : []
  } catch {
    return []
  }
}

const key = handle => handle.toLowerCase()

export const useTargetsStore = defineStore('targets', () => {
  // Newest first.
  const list = ref(read())

  const handles = computed(() => new Set(list.value.map(target => key(target.handle))))

  // A full or blocked storage keeps the list for this visit only, as with the
  // lookup count (useStalkGuard): not worth breaking the page over.
  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list.value))
    } catch {
      // Kept in memory.
    }
  }

  function has(handle) {
    return handles.value.has(key(handle))
  }

  /** Saves an account as a target: first in the list, or at `at`. */
  function add(profile, at = 0) {
    if (has(profile.handle)) return

    list.value.splice(at, 0, snapshot(profile))
    save()
  }

  function remove(handle) {
    list.value = list.value.filter(target => key(target.handle) !== key(handle))
    save()
  }

  /** A target's profile came in again: its saved copy takes it as it is now. */
  function refresh(profile) {
    const index = list.value.findIndex(target => key(target.handle) === key(profile.handle))
    if (index === -1) return

    list.value[index] = snapshot(profile)
    save()
  }

  // Another tab saved or let one go. This one follows, so neither writes an
  // out-of-date list over the other's change.
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY || event.key === null) list.value = read()
  })

  return { list, has, add, remove, refresh }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useTargetsStore, import.meta.hot))
}
