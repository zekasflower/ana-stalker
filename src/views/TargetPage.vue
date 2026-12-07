<script>
import { ref } from 'vue'

// Handles with a lookup out, so arriving twice doesn't ask twice. Kept
// outside the component so it outlives it: leaving the page mid-lookup and
// coming back finds the first lookup still counted.
const inFlight = new Set()

// List or grid. Kept out here too, so the feed is laid out the way it was
// left on every profile and after coming back to the page.
const view = ref('list')
</script>

<script setup>
import { computed, nextTick, onBeforeUnmount, reactive, ref, shallowRef, toRef, useTemplateRef, watch, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { parseDate } from '@internationalized/date'

import { fetchMedia, fetchProfile, fetchReplies, fetchTweet, fetchTweets, searchTweets } from '@/api/twitter'
import { vShimmer } from '@/directives/shimmer'
import { useBusy } from '@/composables/useBusy'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { useMediaViewer, viewerItems } from '@/composables/useMediaViewer'
import { useNow } from '@/composables/useNow'
import { useGeneralStore } from '@/stores/general'
import { useTargetsStore } from '@/stores/targets'
import { compactNumber, monthAndYear } from '@/utils/format'

const route = useRoute()
const router = useRouter()
const store = useGeneralStore()
const targets = useTargetsStore()

const username = computed(() => String(route.params.username ?? ''))
// Set on a tweet's page: the profile stays beside it, and the tweet and its
// replies stand where the feed would (TweetDetail).
const tweetId = computed(() => (route.params.tweetId ? String(route.params.tweetId) : null))
const profile = computed(() => store.profileFor(username.value))
const tweets = computed(() => store.tweetsFor(username.value) ?? [])
const pinned = computed(() => store.pinnedFor(username.value))
const failure = computed(() => store.failureFor(username.value))

/**
 * What the page shows, worked out from what the store holds for this handle:
 *
 *   loading    the profile is still on its way: the shimmer stands in its
 *              place, and in the feed's
 *   ready      it is here. Its first tweets may still be on their way, but
 *              they have the feed's own shimmer, so the profile doesn't
 *              wait for them.
 *   not-found  there is no such account
 *   failed     the lookup went wrong some other way, the profile's or its
 *              first tweets'
 *
 * Being derived, it can't be set by a lookup still running for a profile
 * that has since been left.
 */
const status = computed(() => {
  if (failure.value) return failure.value === 'not-found' ? 'not-found' : 'failed'

  return profile.value ? 'ready' : 'loading'
})

// What this handle still needs, with nothing failed: the profile, or the
// first page of its tweets. A protected account's tweets can't be read, and
// a tweet's page has no feed: that waits for the way back to it.
const missing = computed(() => !failure.value && (
  !profile.value
  || (!tweetId.value && !profile.value.isProtected && !store.tweetsFor(username.value))
))

// The tab reads the way X's does, "Name (@handle) / X" on a profile and
// 'Name on X: "text" / X' on a tweet, with this site's name at the end. Until
// the profile is here, and once the page is left, it's just the site's name
// (as in index.html).
const SITE_NAME = 'Ana Stalker'

watchEffect(() => {
  const account = profile.value
  const tweet = tweetId.value ? store.tweetFor(tweetId.value) : null

  if (tweet) {
    const text = tweet.parts.map(part => part.text).join('')
    const name = tweet.author.name || `@${tweet.author.handle}`

    document.title = `${name} on X${text ? `: "${text}"` : ''} / ${SITE_NAME}`
    return
  }

  document.title = account
    ? `${account.name || account.handle} (@${account.handle}) / ${SITE_NAME}`
    : SITE_NAME
})

onBeforeUnmount(() => { document.title = SITE_NAME })

// Tweets, Replies or Media. Every profile opens on its tweets, as on X.
const tab = ref('tweets')

/*
 * The dates under the tabs keep every tab to a stretch of days, either end
 * left open. `from` and `to` are the fields: a calendar date each, as Nuxt
 * UI's date field and calendar give them, or nothing. They start at the day
 * the account was made and today, which is everything, so no limit at all.
 * `dates` is what the feeds go by: the days as moments, once they are
 * narrower than that, set a little after the fields settle. Typing a year
 * passes through 0002, 0020 and 0202 on its way to 2026, and a day through
 * 2 on its way to 25, and each would otherwise be looked up.
 */
const from = shallowRef(null)
const to = shallowRef(null)
const dates = ref(null)

const X_BEGAN = '2006-03-21'

/** A moment -> its day by the reader's clock, as a date field writes it. */
function dayOf(moment) {
  const date = new Date(moment)
  if (Number.isNaN(date.getTime())) return ''

  const pad = number => String(number).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** "2026-11-20" -> the moment that day starts by the reader's clock, or the
 *  day `days` after it does. */
function startOf(day, days = 0) {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date + days).getTime()
}

// Nothing to find before the account was made, or after today. Written as a
// date field's value reads ("2026-11-20"), which sorts as dates do, and as
// the calendar dates the fields and their calendars are held to.
const now = useNow()
const firstDay = computed(() => dayOf(profile.value?.joinedAt) || X_BEGAN)
const lastDay = computed(() => dayOf(now.value))
const firstDate = computed(() => parseDate(firstDay.value))
const lastDate = computed(() => parseDate(lastDay.value))

// A field's date inside those two, written the same way. Anything else in
// a field counts as empty.
function dayIn(field) {
  const day = field.value?.toString() ?? ''

  return /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= firstDay.value && day <= lastDay.value ? day : ''
}

let settling = null

/** Takes the fields as they stand. True when that changed the dates. */
function applyDates() {
  clearTimeout(settling)

  const days = [from, to].map(dayIn)
  // The wrong way round is read the right way round.
  if (days[0] && days[1] && days[0] > days[1]) days.reverse()

  // The first day there could be a tweet from, and today, are where the
  // fields start: an end left there is an end left open.
  const first = days[0] === firstDay.value ? '' : days[0]
  const last = days[1] === lastDay.value ? '' : days[1]
  const key = first || last ? `${first}..${last}` : ''

  if (key === (dates.value?.key ?? '')) return false

  dates.value = key
    ? {
        key,
        since: first ? startOf(first) : undefined,
        // The last day counts in full: up to the start of the day after.
        until: last ? startOf(last, 1) : undefined,
      }
    : null

  return true
}

// Picked on a tweet's page, dates go back to the feed, as picking a tab does.
watch([from, to], () => {
  clearTimeout(settling)
  settling = setTimeout(() => { if (applyDates()) leaveTweet() }, 600)
})

// Back to everything: the day the account was made, to today.
function clearDates() {
  from.value = firstDate.value
  to.value = lastDate.value

  if (applyDates()) leaveTweet()
}

// The fields follow the two ends while they are still on them: From when
// the profile arrives with the day it was made, To when midnight passes.
watch(firstDate, (day, before) => {
  if (!before || from.value?.compare(before) === 0) from.value = day
}, { immediate: true })

watch(lastDate, (day, before) => {
  if (!before || to.value?.compare(before) === 0) to.value = day
}, { immediate: true })

// A day picked in a field's calendar is that field's date, there and then,
// and the calendar is done. Picking the day it already had takes it away.
function pickDay(field, day) {
  field.model.value = day ?? null
  field.open.value = false

  if (applyDates()) leaveTweet()
}

onBeforeUnmount(() => clearTimeout(settling))

/*
 * The search field with them keeps every tab to the tweets with its words.
 * `search` is the field and `words` what the feeds go by, set a little after
 * the typing stops, or at once on Enter, so a word isn't looked up letter by
 * letter.
 */
const search = ref('')
const words = ref('')

let searchSettling = null

/** Takes the field as it stands. True when that changed the words. */
function applySearch() {
  clearTimeout(searchSettling)

  const text = search.value.trim().replace(/\s+/g, ' ')
  if (text === words.value) return false

  words.value = text
  return true
}

// Typed on a tweet's page, a search goes back to the feed, as the dates do.
watch(search, () => {
  clearTimeout(searchSettling)
  searchSettling = setTimeout(searchNow, 800)
})

function searchNow() {
  if (applySearch()) leaveTweet()
}

onBeforeUnmount(() => clearTimeout(searchSettling))

// The X in the field: the words go at once, without the pause typing gets,
// and the field keeps the focus for the next search.
const searchField = useTemplateRef('searchField')

function clearSearch() {
  search.value = ''
  searchNow()
  searchField.value?.inputRef?.focus()
}

// From a note that the words or dates found nothing, back to all of the
// account's tweets: the words and the dates both go, at once.
function showEverything() {
  search.value = ''
  applySearch()
  clearDates()
}

// What the feeds are kept to, as the searches take it: the words, and the
// dates as moments. Nothing when there are neither, and the feeds are the
// account's own.
const limits = computed(() => (words.value || dates.value
  ? { text: words.value || undefined, since: dates.value?.since, until: dates.value?.until }
  : null))

// What the store keeps the open feeds under: the handle, with the dates and
// then the words after it once there are either. Each is a feed of its own,
// so going back to one, or to none, costs nothing.
const feedKey = computed(() => (
  limits.value
    ? [username.value, dates.value?.key ?? '', words.value].join(' ')
    : username.value
))

/*
 * Each tab's feed: what it has so far (null until its first page arrives),
 * where its next page starts, and how a page is fetched and kept. The
 * timeline, the replies with what they answer, and the posts with photos
 * and videos. Each is listed and kept under the feed's key, and fetched for
 * the words searched for and the dates picked, if any.
 */
const FEEDS = {
  tweets: {
    list: key => store.tweetsFor(key),
    cursor: key => store.nextCursorFor(key),
    // The timeline can't be asked for words or dates. With either it is a
    // search.
    fetch: (account, cursor) => (limits.value
      ? searchTweets(account.handle, { cursor, ...limits.value })
      : fetchTweets(account.id, { cursor })),
    append: (key, page) => store.appendTimeline(key, page),
  },
  replies: {
    list: key => store.repliesByFor(key),
    cursor: key => store.nextRepliesByCursorFor(key),
    fetch: (account, cursor) => fetchReplies(account.handle, { cursor, ...limits.value }),
    append: (key, page) => store.appendRepliesBy(key, page),
  },
  media: {
    list: key => store.mediaFor(key),
    cursor: key => store.nextMediaCursorFor(key),
    fetch: (account, cursor) => fetchMedia(account.handle, { cursor, ...limits.value }),
    append: (key, page) => store.appendMedia(key, page),
  },
}

/** What the open tab lists. */
const feed = computed(() => FEEDS[tab.value].list(feedKey.value) ?? [])

/**
 * The list's entries: a tweet on its own, or the parts of a thread the
 * timeline sent (its first tweet and its latest ones, as X lists them), kept
 * together in thread order. FeedThread fills in the middle.
 */
const feedGroups = computed(() => {
  const groups = []

  for (const item of feed.value) {
    const group = groups.at(-1)
    const last = group?.at(-1)

    const sameThread = last && !last.retweeted && !item.retweeted
      && item.conversation && item.conversation === last.conversation
      && item.author.handle === last.author.handle
      && (item.continuesThread || last.continuesThread)

    if (sameThread) group.push(item)
    else groups.push([item])
  }

  // Ids grow with time, and a thread is written in order.
  const byAge = (a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1)
  return groups.map(group => (group.length > 1 ? [...group].sort(byAge) : group))
})

// The pinned tweet heads the Tweets tab, in either layout. As on X, the
// other tabs have none, and neither do tweets kept to some words or dates:
// it is among them if it belongs there. It comes in with the tweets under
// it, rather than standing alone over their shimmer.
const pin = computed(() => (
  tab.value === 'tweets' && !limits.value && store.tweetsFor(username.value) ? pinned.value : null
))

/**
 * In the grid, a card's still opens the media of every card in it, in the
 * grid's order, starting at that card's, so the viewer pages through them
 * all.
 */
const viewer = useMediaViewer()

function openGridMedia(tweet) {
  const cards = [pin.value, ...feed.value.map(item => item.retweeted ?? item)].filter(Boolean)
  const items = cards.flatMap(viewerItems)
  const owner = tweet.media.length ? tweet : (tweet.quoted ?? tweet)

  viewer.show(items, items.findIndex(item => item.tweetId === owner.id))
}

/** Stands where the tweets would be when there are none to show. */
const feedNote = computed(() => {
  if (profile.value?.isProtected) return 'These tweets are protected'

  // Until the feed's first page is in, the shimmer stands there instead.
  const nothing = FEEDS[tab.value].list(feedKey.value)?.length === 0

  if (limits.value) {
    if (!nothing) return ''

    if (words.value) {
      return {
        tweets: 'No tweets found',
        replies: 'No replies found',
        media: 'No media found',
      }[tab.value]
    }

    return {
      tweets: 'No tweets in these dates',
      replies: 'No replies in these dates',
      media: 'No media in these dates',
    }[tab.value]
  }

  if (tab.value === 'media') return nothing ? 'No media yet' : ''
  if (tab.value === 'replies') return nothing ? 'No replies yet' : ''

  if (!store.tweetsFor(username.value)) return ''
  if (!tweets.value.length && !pinned.value) return 'No tweets yet'

  return ''
})

// The way back the note offers when the words or dates found nothing, named
// for what was asked: the words, or the dates alone. Either clears both.
const noteClears = computed(() => {
  if (!feedNote.value || !limits.value || profile.value?.isProtected) return ''
  return words.value ? 'Clear search' : 'Clear dates'
})

const stats = computed(() => [
  { label: 'Following', value: compactNumber(profile.value?.following) },
  { label: 'Followers', value: compactNumber(profile.value?.followers) },
  { label: 'Tweets', value: compactNumber(profile.value?.tweets) },
])

/** Arriving from the form the profile is already cached; a direct load or a
 *  refresh has to fetch it. Either way it only ever costs one lookup.
 *  The timeline is asked for by account id, so it waits for the profile.
 *  The pinned tweet is asked for alongside it, and the feed waits for both,
 *  so the pin is in place when it appears rather than pushing it down
 *  afterwards. */
async function load(handle) {
  if (!handle) return

  const key = handle.toLowerCase()
  if (inFlight.has(key)) return

  inFlight.add(key)

  try {
    let account = store.profileFor(handle)

    if (!account) {
      account = await fetchProfile(handle)
      store.setProfile(account)
    }

    // Not on a tweet's page, which doesn't show the feed. Asked once the
    // profile is here, so moving from the tweet to the feed meanwhile still
    // gets the feed.
    if (!tweetId.value && !account.isProtected && !store.tweetsFor(handle)) {
      // The pin is waited for even when the timeline fails, so "Try again"
      // can't start while it is still out and ask for it twice.
      const pin = loadPinned(handle, account)
      let timeline

      try {
        timeline = await fetchTweets(account.id)
      } finally {
        await pin
      }

      store.setTimeline(handle, timeline)
    }
  } catch (error) {
    store.setFailure(handle, error?.code)
  } finally {
    inFlight.delete(key)
  }
}

/** Fetches the account's pinned tweet, if it has one and it isn't here
 *  already. It is kept as soon as it arrives, so when the timeline beside it
 *  fails, "Try again" doesn't pay for the pin a second time. A pin that can't
 *  be fetched just isn't shown. */
async function loadPinned(handle, account) {
  if (!account.pinnedTweetId || store.pinnedFor(handle)) return

  const tweet = await fetchTweet(account.pinnedTweetId).catch(() => null)
  if (tweet) store.setPinned(handle, tweet)
}

// Whenever this handle is missing something and nothing has failed, go and
// get it: on arrival, on moving to another profile, on coming back from a
// tweet's page to a feed not fetched yet, and after "Try again".
watch([username, missing], ([handle, isMissing]) => {
  if (isMissing) load(handle)
}, { immediate: true })

function tryAgain() {
  store.clearFailure(username.value)
}

/*
 * Paging. The page itself scrolls, so the wheel works wherever the pointer
 * is, while the profile column stays pinned beside the tweets. A sentinel
 * sits after the last tweet. When it comes within reach the next page of
 * the open tab is fetched and appended, until the API says there is no more.
 * The timeline's first page comes with the profile (see load()); the other
 * tabs' is fetched the same way as the rest, the first time the tab is open,
 * and so is every tab's for the words searched for or the dates picked.
 * "See all media" pages the Media tab's feed too, whichever tab is open.
 */
const sentinel = ref(null)
// The pages on their way, each as its tab and feed. Each tab pages on its
// own: one loading doesn't hold the other up. Nor does a page still out for
// a search or dates since changed. That one is kept for its own feed when it
// comes, and the feed now open asks for its own.
const pagesOut = reactive(new Set())
const loadingMore = reactive({
  tweets: computed(() => pagesOut.has(`tweets ${feedKey.value}`)),
  replies: computed(() => pagesOut.has(`replies ${feedKey.value}`)),
  media: computed(() => pagesOut.has(`media ${feedKey.value}`)),
})
// Set when a page fails to arrive. That tab's paging then waits for
// "Try again" rather than asking again on every scroll.
const loadMoreFailed = reactive({ tweets: false, replies: false, media: false })
let endWatcher = null

async function loadMore(which = tab.value) {
  const key = feedKey.value
  const out = `${which} ${key}`
  const account = store.profileFor(username.value)

  if (!account || account.isProtected || pagesOut.has(out) || loadMoreFailed[which]) return

  const source = FEEDS[which]
  const cursor = source.cursor(key)
  const notAskedFor = (which !== 'tweets' || Boolean(limits.value)) && !source.list(key)

  if (!cursor && !notAskedFor) return

  pagesOut.add(out)

  try {
    source.append(key, await source.fetch(account, cursor))
  } catch {
    // Only if the reader is still on the feed it was for.
    if (key === feedKey.value) loadMoreFailed[which] = true
  } finally {
    pagesOut.delete(out)
  }

  // Also after a failure: if it was for a profile, tab, search or dates
  // since left, the feed now on screen may be waiting at its end. (After one
  // for this feed, loadMore() declines until "Try again".)
  recheckEnd()
}

function tryMoreAgain() {
  loadMoreFailed[tab.value] = false
  loadMore()
}

/*
 * "See all media", under the tabs: the viewer over everything the Media tab
 * lists, from the newest. It shows that tab's feed, kept to the words
 * searched for and the dates picked like the tab is, so the first page is
 * fetched here if the tab was never opened. The viewer asks for each next
 * one as the end of what it has comes near (MediaViewer), and it joins the
 * strip as it arrives.
 */
const allMedia = computed(() => (store.mediaFor(feedKey.value) ?? []).flatMap(viewerItems))
// The feed whose media the viewer is paging through, while it is.
const showingAllOf = ref(null)

// What the viewer pages with. A page that fails ends it, as it ends the
// Media tab's own paging until "Try again" there.
const allMediaPaging = {
  load: () => loadMore('media'),
  loading: toRef(loadingMore, 'media'),
  left: computed(() => (
    Boolean(store.nextMediaCursorFor(feedKey.value)) && !loadMoreFailed.media
  )),
}

// The first page is on its way, for this button or for the Media tab.
const mediaOpening = computed(() => loadingMore.media && !store.mediaFor(feedKey.value))
// Nothing to open: the tweets can't be read, or the feed came back empty.
const noMedia = computed(() => (
  Boolean(profile.value?.isProtected) || store.mediaFor(feedKey.value)?.length === 0
))

const busy = useBusy()

async function seeAllMedia() {
  const key = feedKey.value

  // A page that failed before, the first or a later one, is asked for again:
  // the click is the retry.
  loadMoreFailed.media = false

  if (!store.mediaFor(key)) {
    // The screen blurs under the drawing logo until the viewer opens.
    const done = busy.start('Loading media')

    try {
      await loadMore('media')
    } finally {
      done()
    }

    if (key !== feedKey.value) return

    // It didn't come. The Media tab is where that is said, with its
    // "Try again", so the reader is taken there.
    if (!store.mediaFor(key)) {
      tab.value = 'media'
      leaveTweet()
      return
    }
  }

  if (!allMedia.value.length) return

  showingAllOf.value = key
  viewer.show(allMedia.value, 0, allMediaPaging)
}

watch(viewer.open, isOpen => {
  if (!isOpen) showingAllOf.value = null
})

watch([showingAllOf, allMedia], ([key, list]) => {
  if (!key || key !== feedKey.value) return

  if (list.length > viewer.items.value.length) viewer.items.value = list
})

// A feed's first page didn't come: the Replies or Media tab's, or any tab's
// for a search or the dates picked. (The timeline's own comes with the
// profile.) With no posts to end, its failure stands where they would be,
// laid out like a profile that wouldn't load, rather than as "Couldn't load
// more" at the end of the feed.
const firstPageFailed = computed(() => (
  (tab.value !== 'tweets' || Boolean(limits.value))
  && loadMoreFailed[tab.value] && !FEEDS[tab.value].list(feedKey.value)
))

const couldntLoad = computed(() => ({
  tweets: 'Couldn’t load tweets',
  replies: 'Couldn’t load replies',
  media: 'Couldn’t load media',
}[tab.value]))

// The open feed's first page is still to come: the timeline's with the
// profile, or any other's as soon as the end of the feed is in reach,
// which with nothing in it yet is at once.
const firstPageLoading = computed(() => (
  !profile.value?.isProtected && !FEEDS[tab.value].list(feedKey.value) && !firstPageFailed.value
))

// The grid's cards on their way: two rows for a first page, one for each
// page after it.
const shimmerCards = computed(() => {
  if (firstPageLoading.value) return 6

  return loadingMore[tab.value] ? 3 : 0
})

// For screen readers: a feed's first page isn't "more" of anything.
const loadingLabel = computed(() => {
  if (FEEDS[tab.value].list(feedKey.value)) return 'Loading more tweets'

  return { tweets: 'Loading tweets', replies: 'Loading replies', media: 'Loading media' }[tab.value]
})

/**
 * The observer only reports changes. After the list grows (or first loads)
 * the sentinel can still be in reach, so make it look again; if there is
 * nothing more to fetch, loadMore() simply declines.
 */
async function recheckEnd() {
  await nextTick()
  if (!endWatcher || !sentinel.value) return

  endWatcher.unobserve(sentinel.value)
  endWatcher.observe(sentinel.value)
}

// The timeline's first page arrives with the profile's lookup, not by
// paging, and takes the place of the shimmer, which kept the end in reach
// all along: the observer saw no change to report.
watch(() => FEEDS[tab.value].list(feedKey.value), () => recheckEnd())

// The feed column only exists while the page is ready, and is built anew
// each time it comes back, so the observer watches whichever sentinel is on
// the page. It is built again for the other layout too, which starts at a
// different distance.
watch([sentinel, view], ([target, layout]) => {
  endWatcher?.disconnect()
  endWatcher = null

  if (!target) return

  endWatcher = new IntersectionObserver(
    ([entry]) => { if (entry.isIntersecting) loadMore() },
    // The list starts a screen or so early, so the next page is usually
    // there before the reader reaches the bottom. A page of the grid is only
    // about a screen tall, so starting that early would fetch its second
    // page before any scrolling: there it starts about a row early.
    { rootMargin: layout === 'grid' ? '200px 0px' : '600px 0px' }
  )
  endWatcher.observe(target)
}, { flush: 'post' })

onBeforeUnmount(() => endWatcher?.disconnect())

// Saved in the browser, so the button says the same on every visit and the
// account has a row on the Targets page.
const isTarget = computed(() => targets.has(username.value))

function toggleTarget() {
  if (isTarget.value) targets.remove(profile.value.handle)
  else targets.add(profile.value)
}

const bannerFailed = ref(false)

// Looking someone else up from here reuses this component, so anything that
// belonged to the last profile is cleared. (The router puts the page back at
// the top.)
watch(username, () => {
  bannerFailed.value = false
  loadMoreFailed.tweets = false
  loadMoreFailed.replies = false
  loadMoreFailed.media = false
  tab.value = 'tweets'
  // The next profile starts with all of its own. (Not clearDates(), which
  // would also leave a tweet's page the reader has just arrived at.)
  from.value = firstDate.value
  to.value = lastDate.value
  applyDates()
  search.value = ''
  applySearch()

  recheckEnd()
})

// Other words or dates are other feeds: a page that failed for the last
// ones says nothing about these.
watch([words, dates], () => {
  loadMoreFailed.tweets = false
  loadMoreFailed.replies = false
  loadMoreFailed.media = false
})

// Another tab, layout, search or stretch of dates starts from its top, and
// may leave the end of the feed in reach at once: that is how a feed's first
// page is asked for, other than the timeline's own.
watch([tab, view, words, dates], () => {
  window.scrollTo({ top: 0 })
  recheckEnd()
})

// On a tweet's page the tabs still show how the feed was left. Picking one
// goes back to the feed, opened that way.
function leaveTweet() {
  if (tweetId.value) router.push({ name: 'target', params: { username: profile.value.handle } })
}

const contentTabs = [
  { label: 'Tweets', value: 'tweets' },
  { label: 'Replies', value: 'replies' },
  { label: 'Media', value: 'media' },
]

const viewTabs = [
  { label: 'List', value: 'list' },
  { label: 'Grid', value: 'grid' },
]

// The search field, dressed as the form's: no box, with the Stalk field's
// room above and below its words, and flush with the column at the sides.
// Its words are set like the tabs', in the text colour, and its placeholder
// muted, as the date fields' are, with none of the accent.
//
// Once something is typed, its X stands at the right end, flush with the
// line, and the words keep clear of it. On the right whichever way they
// read, so the room is kept on the right too, not at the words' end, which
// for Arabic is the left.
const searchFieldUi = computed(() => ({
  root: 'w-full',
  // At md and up, as the Stalk field sets its own size.
  base: [
    'px-0 py-1.5 rounded-none ring-0 md:text-sm font-medium text-default placeholder:text-muted',
    search.value && 'pe-0 pr-6',
  ],
  trailing: 'pe-0',
}))

// The row the two fields sit in, as wide as the profile column. Their
// calendars open under it, each on its field's side: From's from the row's
// start, To's back from its end, so neither reaches over the tweets. Below
// 1280px the column is too narrow for the two side by side, so To sits under
// From, and both calendars open under the pair from its start, where the two
// fields line up.
const datesRow = ref(null)
const datesSideBySide = useMediaQuery('(min-width: 80rem)')

const dateFields = [
  { label: 'From', model: from, open: ref(false), align: 'start' },
  { label: 'To', model: to, open: ref(false), align: 'end' },
]

// Nuxt UI's date field, dressed as the form's field: no box, the dates in
// the text colour, the parts not filled in yet muted, and the part being
// typed in tinted with the text colour, with none of the accent. The parts
// are narrowed to fit two fields side by side.
const dateFieldUi = {
  base: 'p-0 rounded-none font-normal text-default',
  segment: `
    rounded-none data-placeholder:text-muted focus:bg-inverted/15
    data-[segment=day]:w-6 data-[segment=month]:w-7 data-[segment=year]:w-9
  `,
}

// Its calendar, in the page's own colours: squared like the buttons, the
// picked day filled with the text colour rather than the accent, everything
// around the days muted.
const calendarPopoverUi = {
  content: 'rounded-none shadow-none bg-secondary ring-oil/30 dark:ring-zinc-700',
}

const calendarUi = {
  headCell: 'rounded-none font-medium text-muted',
  // Nuxt UI's neutral fill is plain white. This one is the page's own text
  // colour, with the page's colour on it, like the Stalk button reversed.
  cellTrigger: 'rounded-none data-selected:bg-(color:--ui-text) data-selected:text-secondary',
}

// The calendar's own buttons are ghost ones, whose hover is a grey box.
// These are the plain kind the rest of the page uses.
const calendarButton = { variant: 'link' }

// The selected tab and its underline take the text colour, not the accent.
// Unselected ones are muted, which is the component's default.
const tabsUi = {
  list: 'border-0 gap-x-3 p-0',
  trigger: 'data-[state=active]:text-default p-0',
  indicator: 'bg-(--ui-text)',
}
</script>

<template>
  <UContainer class="flex-1 flex flex-col pt-5">
    <!-- No profile to show, so the feed column stands alone, centred, with
         the form to look up someone else. -->
    <div
      v-if="status === 'not-found' || status === 'failed'"
      class="w-full max-w-150 mx-auto flex flex-col gap-y-6"
    >
      <StalkForm variant="mini" />

      <div
        role="status"
        class="pt-12 flex flex-col items-center gap-y-1 text-center"
      >
        <template v-if="status === 'not-found'">
          <p>@{{ username }} isn’t on X</p>
          <p class="text-sm text-muted">Check the username and try again.</p>
        </template>

        <template v-else>
          <p>Couldn’t load @{{ username }}</p>
          <ULink class="text-sm text-primary underline" @click="tryAgain">
            Try again
          </ULink>
        </template>
      </div>
    </div>

    <div v-else class="flex items-start gap-x-6 w-full">
      <!-- The profile on its way: its shape, in the shimmer. -->
      <div
        v-if="status === 'loading'"
        role="status"
        class="w-70 xl:w-[375px] shrink-0 sticky top-[calc(var(--ui-header-height)+1.25rem)]"
      >
        <ShimmerProfile />
        <span class="sr-only">Loading @{{ username }}</span>
      </div>

      <!-- Stays where it starts, just under the header, while the page
           scrolls the tweets past it. 375px wide from 1280px, as the desktop
           design draws it. Below that 280px, a little under the tablet
           design's 300 so the tweets get the room. -->
      <div v-else class="w-70 xl:w-[375px] shrink-0 space-y-3 sticky top-[calc(var(--ui-header-height)+1.25rem)]">
        <header>
          <!-- Keyed by the picture, as the avatar is: given another one, the
               browser would keep showing the last profile's until the new
               one came, beside the new name, rather than the shimmer.
               Three times as wide as it's tall, the shape X shows banners
               in and the size they're asked for (1500x500), so none of it
               is cut off. -->
          <img
            v-if="profile?.banner && !bannerFailed"
            :key="profile.banner"
            v-shimmer
            class="aspect-3/1 w-full object-cover"
            :src="profile.banner"
            :alt="`@${profile.handle} profile banner`"
            @error="bannerFailed = true"
          />

          <!-- No banner, or one that won't load: our logo in a space the
               same size, so the header keeps its shape. -->
          <div
            v-else
            class="aspect-3/1 flex items-center justify-center"
          >
            <BaseLogo muted class="w-24 h-auto" aria-hidden="true" />
          </div>

          <div class="flex items-center justify-between -mt-6 px-4">
            <UAvatar
              :key="profile?.avatar ?? ''"
              v-shimmer
              :src="profile?.avatar ?? undefined"
              :alt="profile?.name ?? username"
              :ui="{
                root: 'size-28 p-1.5 bg-transparent inset-ring-8 inset-ring-secondary',
              }"
            >
              <!-- Shown when there is no picture, or it won't load. -->
              <BaseLogo muted class="w-14 h-auto" aria-hidden="true" />
            </UAvatar>

            <TargetButton :targeting="isTarget" @click="toggleTarget" />
          </div>
        </header>

        <div class="space-y-1.5">
          <div>
            <h1 class="text-2xl font-bold">{{ profile?.name || username }}</h1>
            <!-- The account's own spelling, not however the address had it. -->
            <p class="text-muted">@{{ profile.handle }}</p>
          </div>

          <BaseLinkedText v-if="profile.bioParts.length" :parts="profile.bioParts" />

          <div
            v-if="profile?.location || profile?.website"
            class="flex gap-x-4 flex-wrap text-muted text-sm"
          >
            <div v-if="profile.location" class="inline-flex items-center gap-x-1">
              <UIcon name="game-icons:cave-entrance" class="size-4" />
              {{ profile.location }}
            </div>

            <ULink
              v-if="profile.website"
              :to="profile.website.href"
              target="_blank"
              rel="noopener noreferrer"
              class="text-primary underline"
            >
              {{ profile.website.label }}
            </ULink>
          </div>

          <div v-if="profile?.joinedAt" class="flex gap-x-4 flex-wrap text-muted text-sm">
            <div class="inline-flex items-center gap-x-1">
              <UIcon name="game-icons:potion-of-madness" class="size-4" />
              Joined {{ monthAndYear(profile.joinedAt) }}
            </div>
          </div>

          <div v-if="profile" class="flex gap-x-4 flex-wrap text-sm text-muted">
            <div
              v-for="stat in stats"
              :key="stat.label"
              class="inline-flex items-center gap-x-1"
            >
              <strong class="font-semibold text-default">{{ stat.value }}</strong>
              {{ stat.label }}
            </div>
          </div>
        </div>

        <div class="mt-4 flex flex-col gap-y-3">
          <UTabs
            v-model="tab"
            variant="link"
            color="neutral"
            :content="false"
            :items="contentTabs"
            :ui="tabsUi"
            @update:model-value="leaveTweet"
          />
          <UTabs
            v-model="view"
            variant="link"
            color="neutral"
            :content="false"
            :items="viewTabs"
            :ui="tabsUi"
            @update:model-value="leaveTweet"
          />

          <!-- A plain muted link, like a tab that isn't selected, flush with
               the tabs above it. -->
          <UButton
            variant="link"
            color="neutral"
            size="md"
            class="self-start p-0"
            :disabled="mediaOpening || noMedia"
            @click="seeAllMedia"
          >
            See all media
          </UButton>

          <!-- The words every tab is kept to, in the form's own kind of
               field: plain text over its drawn line, with its name inside it
               until something is typed, as the Stalk field has. -->
          <div class="flex flex-col">
            <UInput
              ref="searchField"
              v-model="search"
              variant="none"
              size="xs"
              dir="auto"
              placeholder="Search"
              aria-label="Search"
              autocomplete="off"
              enterkeyhint="search"
              :ui="searchFieldUi"
              @keydown.enter="searchNow"
            >
              <!-- Clears the words, in the muted icon style of the calendar
                   buttons under it. -->
              <template v-if="search" #trailing>
                <UButton
                  variant="link"
                  color="neutral"
                  size="xs"
                  icon="lucide:x"
                  aria-label="Clear search"
                  :ui="{ base: 'p-0.5 text-muted' }"
                  @click="clearSearch"
                />
              </template>
            </UInput>

            <BaseBorder plain class="w-full" />
          </div>

          <!-- The dates every tab is kept to. Each is typed into the field,
               day first, or picked from the calendar its icon opens, over
               the form's drawn line. Side by side from 1280px. Below that,
               To sits under From: each field's box gives way (`contents`),
               so the two labels share the grid's first column and the
               fields line up in its second. -->
          <div
            ref="datesRow"
            class="grid grid-cols-[auto_auto] justify-start items-center gap-x-2 gap-y-3 xl:flex xl:items-start xl:gap-x-4"
          >
            <div
              v-for="field in dateFields"
              :key="field.label"
              class="contents xl:flex items-center gap-x-2 text-sm font-medium text-muted"
            >
              <span>{{ field.label }}</span>

              <!-- As wide as the field and its icon: `w-0 min-w-full` keeps
                   the drawn line, 720px by itself, from stretching it. -->
              <span class="flex flex-col">
                <span class="flex items-center gap-x-1">
                  <UInputDate
                    v-model="field.model.value"
                    variant="none"
                    size="xs"
                    locale="en-GB"
                    :min-value="firstDate"
                    :max-value="lastDate"
                    :aria-label="`${field.label} date`"
                    :ui="dateFieldUi"
                  />

                  <!-- The calendar opens under the row, on its own field's
                       side of it, rather than hanging off the icon. Under
                       the stacked pair, both open from its start. -->
                  <UPopover
                    v-model:open="field.open.value"
                    :reference="datesRow ?? undefined"
                    :content="{ align: datesSideBySide ? field.align : 'start', sideOffset: 8 }"
                    :ui="calendarPopoverUi"
                  >
                    <UButton
                      variant="link"
                      color="neutral"
                      size="xs"
                      icon="lucide:calendar"
                      :aria-label="`Pick the ${field.label.toLowerCase()} date`"
                      :ui="{ base: 'p-0.5 text-muted' }"
                    />

                    <template #content>
                      <UCalendar
                        :model-value="field.model.value"
                        color="neutral"
                        size="sm"
                        locale="en-GB"
                        :year-controls="false"
                        :min-value="firstDate"
                        :max-value="lastDate"
                        :prev-month="calendarButton"
                        :next-month="calendarButton"
                        :view-control="calendarButton"
                        :ui="calendarUi"
                        class="p-2"
                        @update:model-value="pickDay(field, $event)"
                      />
                    </template>
                  </UPopover>
                </span>

                <BaseBorder plain class="w-0 min-w-full" />
              </span>
            </div>
          </div>

          <UButton
            v-if="dates"
            variant="link"
            color="neutral"
            size="md"
            class="self-start p-0"
            @click="clearDates"
          >
            Clear dates
          </UButton>
        </div>
      </div>
      <!-- min-w-0 lets a wide row of media scroll inside its tweet instead of
           stretching the column. -->
      <div class="grow min-w-0 flex flex-col gap-y-6 pb-16">
        <!-- Stays just under the header while the tweets scroll, in the
             page's own colour so they pass beneath it. The padding fills the
             gap up to the header and leaves a little air below; the negative
             margins keep the form where it sat without them. -->
        <StalkForm
          variant="mini"
          class="sticky top-(--ui-header-height) z-10 bg-secondary -mt-5 pt-5 pb-3 -mb-3"
        />

        <!-- A tweet's page. Keyed, so moving to another tweet starts afresh. -->
        <template v-if="tweetId">
          <TweetDetail
            v-if="profile"
            :key="tweetId"
            :tweet-id="tweetId"
            :handle="profile.handle"
          />

          <!-- It waits for the profile beside it. -->
          <ShimmerTweet v-else />
        </template>

        <template v-else>
          <!-- Keyed like the rest, so its copied state doesn't carry over to
               the next profile's pin. -->
          <BaseTweet
            v-if="pin && view === 'list'"
            :key="pin.id"
            :tweet="pin"
            variant="pinned"
          />

          <!-- After words or dates that found nothing, the way back to
               everything follows in the same sentence, as Try again does
               under the tweets. -->
          <p v-if="feedNote" class="pt-12 text-center text-sm text-muted">
            {{ feedNote }}<template v-if="noteClears">.
              <ULink class="text-primary underline" @click="showEverything">
                {{ noteClears }}
              </ULink>
            </template>
          </p>

          <div
            v-else-if="firstPageFailed"
            role="status"
            class="pt-12 flex flex-col items-center gap-y-1 text-center"
          >
            <p>{{ couldntLoad }}</p>
            <ULink class="text-sm text-primary underline" @click="tryMoreAgain">
              Try again
            </ULink>
          </div>

          <!-- The cards keep about the size the designs draw them, 190px, as
               many across as fit: three on desktop, two beside the profile
               on a tablet. The pin first, and the cards on their way last. -->
          <div
            v-if="view === 'grid' && (pin || feed.length || shimmerCards)"
            class="grid grid-cols-[repeat(auto-fill,minmax(11.25rem,1fr))] gap-x-3 gap-y-4 items-start"
          >
            <BaseTweetCard
              v-if="pin"
              :key="pin.id"
              :tweet="pin"
              variant="pinned"
              @open-media="openGridMedia(pin)"
            />

            <BaseTweetCard
              v-for="item in feed"
              :key="item.id"
              :tweet="item.retweeted ?? item"
              :variant="item.retweeted ? 'repost' : 'own'"
              @open-media="openGridMedia(item.retweeted ?? item)"
            />

            <ShimmerCard v-for="n in shimmerCards" :key="`shimmer-${n}`" />
          </div>

          <template v-else-if="view === 'list'">
            <!-- Each reply under the tweet it answers. -->
            <template v-if="tab === 'replies'">
              <FeedReply
                v-for="item in feed"
                :key="item.id"
                :reply="item"
                :handle="profile.handle"
              />
            </template>

            <template v-else>
              <template v-for="group in feedGroups" :key="group[0].id">
                <FeedThread v-if="group.length > 1" :parts="group" />

                <BaseTweet
                  v-else
                  :tweet="group[0].retweeted ?? group[0]"
                  :variant="group[0].retweeted ? 'repost' : 'own'"
                />
              </template>
            </template>

            <!-- The tweets on their way: a screenful for a first page, the
                 next one for each page after it. -->
            <ShimmerFeed v-if="firstPageLoading || loadingMore[tab]" :more="!firstPageLoading" />
          </template>

        <!-- Watched by the observer above: in reach means fetch the next page.
             What is on its way shows above it, in the shimmer; here it is
             only said, for screen readers. `relative` keeps the sr-only label
             inside the column. Without it the label is positioned against
             the page, lands thousands of pixels down, and makes the whole
             page scroll while loading. -->
        <div
          ref="sentinel"
          role="status"
          class="relative flex justify-center"
        >
          <span v-if="firstPageLoading || loadingMore[tab]" class="sr-only">
            {{ loadingLabel }}
          </span>

          <p v-else-if="loadMoreFailed[tab] && !firstPageFailed" class="text-sm text-muted">
            Couldn’t load more tweets.
            <ULink class="text-primary underline" @click="tryMoreAgain">
              Try again
            </ULink>
          </p>
        </div>
        </template>
      </div>
    </div>
  </UContainer>
</template>
