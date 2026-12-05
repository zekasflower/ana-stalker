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
import { computed, nextTick, onBeforeUnmount, reactive, ref, toRef, watch, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { fetchMedia, fetchProfile, fetchReplies, fetchTweet, fetchTweets } from '@/api/twitter'
import { useMediaViewer, viewerItems } from '@/composables/useMediaViewer'
import { useGeneralStore } from '@/stores/general'
import { compactNumber, monthAndYear } from '@/utils/format'

const route = useRoute()
const router = useRouter()
const store = useGeneralStore()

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
 *   loading    the profile or its first page of tweets is still on its way
 *   ready      both are here. A protected account's tweets can't be read,
 *              so for one of those the profile is enough, and so it is on
 *              a tweet's page, whose feed waits for the way back to it.
 *   not-found  there is no such account
 *   failed     the lookup went wrong some other way
 *
 * Being derived, it can't be set by a lookup still running for a profile
 * that has since been left.
 */
const status = computed(() => {
  if (failure.value) return failure.value === 'not-found' ? 'not-found' : 'failed'
  if (!profile.value) return 'loading'
  if (!tweetId.value && !profile.value.isProtected && !store.tweetsFor(username.value)) return 'loading'

  return 'ready'
})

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
 * Each tab's feed: what it has so far (null until its first page arrives),
 * where its next page starts, and how a page is fetched and kept. The
 * timeline, the replies with what they answer, and the posts with photos
 * and videos.
 */
const FEEDS = {
  tweets: {
    list: handle => store.tweetsFor(handle),
    cursor: handle => store.nextCursorFor(handle),
    fetch: (account, cursor) => fetchTweets(account.id, { cursor }),
    append: (handle, page) => store.appendTimeline(handle, page),
  },
  replies: {
    list: handle => store.repliesByFor(handle),
    cursor: handle => store.nextRepliesByCursorFor(handle),
    fetch: (account, cursor) => fetchReplies(account.handle, { cursor }),
    append: (handle, page) => store.appendRepliesBy(handle, page),
  },
  media: {
    list: handle => store.mediaFor(handle),
    cursor: handle => store.nextMediaCursorFor(handle),
    fetch: (account, cursor) => fetchMedia(account.handle, { cursor }),
    append: (handle, page) => store.appendMedia(handle, page),
  },
}

/** What the open tab lists. */
const feed = computed(() => FEEDS[tab.value].list(username.value) ?? [])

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
// other tabs have none.
const pin = computed(() => (tab.value === 'tweets' ? pinned.value : null))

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

  // Until the tab's first page is in, the loader stands there instead.
  if (tab.value === 'media') {
    return store.mediaFor(username.value)?.length === 0 ? 'No media yet' : ''
  }

  if (tab.value === 'replies') {
    return store.repliesByFor(username.value)?.length === 0 ? 'No replies yet' : ''
  }

  if (!tweets.value.length && !pinned.value) return 'No tweets yet'

  return ''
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
// get it: on arrival, on moving to another profile, and after "Try again".
watch([username, status], ([handle, now]) => {
  if (now === 'loading') load(handle)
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
 * tabs' is fetched the same way as the rest, the first time the tab is open.
 * "See all media" pages the Media tab's feed too, whichever tab is open.
 */
const sentinel = ref(null)
// Each tab pages on its own: one loading doesn't hold the other up.
const loadingMore = reactive({ tweets: false, replies: false, media: false })
// Set when a page fails to arrive. That tab's paging then waits for
// "Try again" rather than asking again on every scroll.
const loadMoreFailed = reactive({ tweets: false, replies: false, media: false })
let endWatcher = null

async function loadMore(which = tab.value) {
  const handle = username.value
  const account = store.profileFor(handle)

  if (!account || account.isProtected || loadingMore[which] || loadMoreFailed[which]) return

  const source = FEEDS[which]
  const cursor = source.cursor(handle)
  const notAskedFor = which !== 'tweets' && !source.list(handle)

  if (!cursor && !notAskedFor) return

  loadingMore[which] = true

  try {
    source.append(handle, await source.fetch(account, cursor))
  } catch {
    // Only if the reader is still on the profile it was for.
    if (handle === username.value) loadMoreFailed[which] = true
  } finally {
    loadingMore[which] = false
  }

  // Also after a failure: if it was for a profile or tab since left, the one
  // now on screen may be waiting at its end. (After one for this profile and
  // tab, loadMore() declines until "Try again".)
  recheckEnd()
}

function tryMoreAgain() {
  loadMoreFailed[tab.value] = false
  loadMore()
}

/*
 * "See all media", under the tabs: the viewer over everything the Media tab
 * lists, from the newest. It shows that tab's feed, so the first page is
 * fetched here if the tab was never opened. The viewer asks for each next
 * one as the end of what it has comes near (MediaViewer), and it joins the
 * strip as it arrives.
 */
const allMedia = computed(() => (store.mediaFor(username.value) ?? []).flatMap(viewerItems))
// The handle whose media the viewer is paging through, while it is.
const showingAllOf = ref(null)

// What the viewer pages with. A page that fails ends it, as it ends the
// Media tab's own paging until "Try again" there.
const allMediaPaging = {
  load: () => loadMore('media'),
  loading: toRef(loadingMore, 'media'),
  left: computed(() => (
    Boolean(store.nextMediaCursorFor(username.value)) && !loadMoreFailed.media
  )),
}

// The first page is on its way, for this button or for the Media tab.
const mediaOpening = computed(() => loadingMore.media && !store.mediaFor(username.value))
// Nothing to open: the tweets can't be read, or the feed came back empty.
const noMedia = computed(() => (
  Boolean(profile.value?.isProtected) || store.mediaFor(username.value)?.length === 0
))

async function seeAllMedia() {
  const handle = username.value

  // A page that failed before, the first or a later one, is asked for again:
  // the click is the retry.
  loadMoreFailed.media = false

  if (!store.mediaFor(handle)) {
    await loadMore('media')

    if (handle !== username.value) return

    // It didn't come. The Media tab is where that is said, with its
    // "Try again", so the reader is taken there.
    if (!store.mediaFor(handle)) {
      tab.value = 'media'
      leaveTweet()
      return
    }
  }

  if (!allMedia.value.length) return

  showingAllOf.value = handle
  viewer.show(allMedia.value, 0, allMediaPaging)
}

watch(viewer.open, isOpen => {
  if (!isOpen) showingAllOf.value = null
})

watch([showingAllOf, allMedia], ([handle, list]) => {
  if (!handle || handle !== username.value) return

  if (list.length > viewer.items.value.length) viewer.items.value = list
})

// The Replies or Media tab's first page didn't come. With no posts to end,
// its failure stands where they would be, laid out like a profile that
// wouldn't load, rather than as "Couldn't load more" at the end of the feed.
const firstPageFailed = computed(() => (
  tab.value !== 'tweets' && loadMoreFailed[tab.value] && !FEEDS[tab.value].list(username.value)
))

// For screen readers: a tab's first page isn't "more" of anything.
const loadingLabel = computed(() => {
  if (tab.value === 'tweets' || FEEDS[tab.value].list(username.value)) return 'Loading more tweets'

  return tab.value === 'replies' ? 'Loading replies' : 'Loading media'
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

const isTarget = ref(false)
const bannerFailed = ref(false)

// Looking someone else up from here reuses this component, so anything that
// belonged to the last profile is cleared: the button would otherwise still
// say "Targeting". (The router puts the page back at the top.)
watch(username, () => {
  isTarget.value = false
  bannerFailed.value = false
  loadMoreFailed.tweets = false
  loadMoreFailed.replies = false
  loadMoreFailed.media = false
  tab.value = 'tweets'

  recheckEnd()
})

// Another tab or layout starts from its top, and may leave the end of the
// feed in reach at once: that is how the Replies and Media tabs' first page
// is asked for.
watch([tab, view], () => {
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
    <!-- The profile and its first tweets are on their way. -->
    <div
      v-if="status === 'loading'"
      role="status"
      class="flex-1 flex items-center justify-center"
    >
      <BaseLogo drawing class="w-16 h-auto" aria-hidden="true" />
      <span class="sr-only">Loading @{{ username }}</span>
    </div>

    <!-- No profile to show, so the feed column stands alone, centred, with
         the form to look up someone else. -->
    <div
      v-else-if="status === 'not-found' || status === 'failed'"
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
      <!-- Stays where it starts, just under the header, while the page
           scrolls the tweets past it. -->
      <div class="w-[375px] shrink-0 space-y-3 sticky top-[calc(var(--ui-header-height)+1.25rem)]">
        <header>
          <img
            v-if="profile?.banner && !bannerFailed"
            class="h-[150px] w-full object-cover"
            :src="profile.banner"
            :alt="`@${profile.handle} profile banner`"
            @error="bannerFailed = true"
          />

          <!-- No banner, or one that won't load: our logo in a space the
               same size, so the header keeps its shape. -->
          <div
            v-else
            class="h-[150px] flex items-center justify-center"
          >
            <BaseLogo muted class="w-24 h-auto" aria-hidden="true" />
          </div>

          <div class="flex items-center justify-between -mt-6 px-4">
            <UAvatar
              :src="profile?.avatar ?? undefined"
              :alt="profile?.name ?? username"
              :ui="{
                root: 'size-28 p-1.5 bg-transparent inset-ring-8 inset-ring-secondary',
              }"
            >
              <!-- Shown when there is no picture, or it won't load. -->
              <BaseLogo muted class="w-14 h-auto" aria-hidden="true" />
            </UAvatar>

            <UButton
              :variant="isTarget ? 'outline' : 'solid'"
              size="md"
              :ui="{
                base: 'px-4 ring-oil dark:ring-zinc-500'
              }"
              @click="isTarget = !isTarget"
            >
              {{ isTarget ? 'Targeting' : 'Target' }}
            </UButton>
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
            :loading="mediaOpening"
            :disabled="mediaOpening || noMedia"
            @click="seeAllMedia"
          >
            See all media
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
        <TweetDetail
          v-if="tweetId"
          :key="tweetId"
          :tweet-id="tweetId"
          :handle="profile.handle"
        />

        <template v-else>
          <!-- Keyed like the rest, so its bookmark and copied states don't carry
               over to the next profile's pin. -->
          <BaseTweet
            v-if="pin && view === 'list'"
            :key="pin.id"
            :tweet="pin"
            variant="pinned"
          />

          <p v-if="feedNote" class="pt-12 text-center text-sm text-muted">
            {{ feedNote }}
          </p>

          <div
            v-else-if="firstPageFailed"
            role="status"
            class="pt-12 flex flex-col items-center gap-y-1 text-center"
          >
            <p>{{ tab === 'replies' ? 'Couldn’t load replies' : 'Couldn’t load media' }}</p>
            <ULink class="text-sm text-primary underline" @click="tryMoreAgain">
              Try again
            </ULink>
          </div>

          <!-- Three across, as in the design, the pin first. -->
          <div
            v-if="view === 'grid' && (pin || feed.length)"
            class="grid grid-cols-3 gap-x-3 gap-y-4 items-start"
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
          </template>

        <!-- Watched by the observer above: in reach means fetch the next page.
             `relative` keeps the sr-only label inside the column. Without it
             the label is positioned against the page, lands thousands of
             pixels down, and makes the whole page scroll while loading. -->
        <div
          ref="sentinel"
          role="status"
          class="relative flex justify-center"
        >
          <template v-if="loadingMore[tab]">
            <BaseLogo drawing class="w-16 h-auto" aria-hidden="true" />
            <span class="sr-only">{{ loadingLabel }}</span>
          </template>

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
