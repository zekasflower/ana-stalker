import { defineStore, acceptHMRUpdate } from 'pinia';

export const useGeneralStore = defineStore('general', {

  state: () => ({
    // handle (lowercased) -> profile, so looking a handle up twice is free
    profiles: {},
    // handle (lowercased) -> { tweets, nextCursor }: every page fetched so
    // far, plus where the next one starts. A null cursor means the API has
    // no more.
    timelines: {},
    // handle (lowercased) -> why its last lookup failed: 'not-found' or one of
    // the other TwitterApiError codes. The profile page shows that rather than
    // asking the API again. Trying again, or the profile arriving, clears it.
    failures: {},
    // handle (lowercased) -> the account's pinned tweet, or null when it has
    // none or it couldn't be fetched. Absent until it has been asked for.
    pinned: {},
    // What was actually typed, plus the handle it resolved to, so the form
    // can show the wording back rather than the bare handle.
    query: { raw: '', handle: '' },
  }),

  getters: {
    profileFor: (state) => (handle) => state.profiles[handle.toLowerCase()] ?? null,

    // Null until the first page has arrived, so callers can tell "nothing
    // loaded" from "nothing posted".
    tweetsFor: (state) => (handle) => state.timelines[handle.toLowerCase()]?.tweets ?? null,

    nextCursorFor: (state) => (handle) => state.timelines[handle.toLowerCase()]?.nextCursor ?? null,

    failureFor: (state) => (handle) => state.failures[handle.toLowerCase()] ?? null,

    // Undefined until it has been asked for, then the tweet or null, so the
    // page can tell "not fetched yet" from "there isn't one".
    pinnedFor: (state) => (handle) => state.pinned[handle.toLowerCase()],

    // Only hand the raw text back for the handle it produced, so an unrelated
    // profile never shows someone else's search.
    queryFor: (state) => (handle) => (
      state.query.handle && state.query.handle.toLowerCase() === String(handle).toLowerCase()
        ? state.query.raw
        : ''
    ),
  },

  actions: {
    setProfile(profile) {
      const key = profile.handle.toLowerCase()

      this.profiles[key] = profile
      delete this.failures[key]
    },

    setFailure(handle, code) {
      this.failures[handle.toLowerCase()] = code || 'unknown'
    },

    clearFailure(handle) {
      delete this.failures[handle.toLowerCase()]
    },

    setPinned(handle, tweet) {
      this.pinned[handle.toLowerCase()] = tweet ?? null
    },

    setTimeline(handle, { tweets, nextCursor }) {
      this.timelines[handle.toLowerCase()] = { tweets, nextCursor }
    },

    // X's cursors can hand back a tweet the previous page already had, so
    // anything seen before is dropped rather than rendered twice. A page
    // that adds nothing at all is treated as the end: paging on from there
    // would only spend requests on more of the same.
    appendTimeline(handle, { tweets, nextCursor }) {
      const key = handle.toLowerCase()
      const current = this.timelines[key] ?? { tweets: [], nextCursor: null }
      const seen = new Set(current.tweets.map(tweet => tweet.id))
      const fresh = tweets.filter(tweet => !seen.has(tweet.id))

      this.timelines[key] = {
        tweets: [...current.tweets, ...fresh],
        nextCursor: fresh.length ? nextCursor : null,
      }
    },

    rememberQuery(raw, handle) {
      this.query = { raw, handle }
    },
  },
});

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useGeneralStore, import.meta.hot));
}
