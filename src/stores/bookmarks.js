import { computed, ref } from 'vue'
import { defineStore, acceptHMRUpdate } from 'pinia'

// Kept in the browser, like the targets (stores/targets.js), so they're still
// there next time.
const STORAGE_KEY = 'stalk:bookmarks'

/**
 * The tweet as the Bookmarks page shows it: as it was when saved, counts and
 * all. A reply from the Replies tab comes with the tweets it answers in
 * `above`; the page shows the reply alone, so those stay behind.
 */
function snapshot(tweet) {
  const { above, ...rest } = tweet
  return JSON.parse(JSON.stringify(rest))
}

// Anything unreadable counts as no bookmarks, rather than breaking the page.
function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    return Array.isArray(saved)
      ? saved.filter(entry => entry?.tweet?.id != null && typeof entry.savedAt === 'number')
      : []
  } catch {
    return []
  }
}

const key = id => String(id)

export const useBookmarksStore = defineStore('bookmarks', () => {
  // { savedAt, tweet }, newest first.
  const list = ref(read())

  const ids = computed(() => new Set(list.value.map(entry => key(entry.tweet.id))))

  // The bookmarks let go of on this visit, by id. Saving one again gives it
  // its old time back, so it returns to the very spot it left rather than
  // going to the top as a new one does.
  const letGo = new Map()

  // A full or blocked storage keeps the list for this visit only, as with the
  // lookup count (useStalkGuard): not worth breaking the page over.
  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list.value))
    } catch {
      // Kept in memory.
    }
  }

  function has(id) {
    return ids.value.has(key(id))
  }

  function add(tweet) {
    if (has(tweet.id)) return

    const savedAt = letGo.get(key(tweet.id))?.savedAt ?? Date.now()
    letGo.delete(key(tweet.id))

    // Before the first one saved earlier than it.
    const at = list.value.findIndex(entry => entry.savedAt < savedAt)
    list.value.splice(at === -1 ? list.value.length : at, 0, { savedAt, tweet: snapshot(tweet) })
    save()
  }

  function remove(id) {
    const index = list.value.findIndex(entry => key(entry.tweet.id) === key(id))
    if (index === -1) return

    letGo.set(key(id), list.value[index])
    list.value.splice(index, 1)
    save()
  }

  function toggle(tweet) {
    if (has(tweet.id)) remove(tweet.id)
    else add(tweet)
  }

  /**
   * A saved tweet, or one a saved tweet quotes, by id: all the media viewer
   * knows of the tweet its media is from. Opened from the Bookmarks page, the
   * tweet may be nowhere else, and may have just been let go of there.
   */
  function find(id) {
    for (const { tweet } of [...list.value, ...letGo.values()]) {
      if (key(tweet.id) === key(id)) return tweet
      if (tweet.quoted && key(tweet.quoted.id) === key(id)) return tweet.quoted
    }

    return null
  }

  // Another tab saved or let one go. This one follows, so neither writes an
  // out-of-date list over the other's change.
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY || event.key === null) list.value = read()
  })

  return { list, has, add, remove, toggle, find }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useBookmarksStore, import.meta.hot))
}
