<script>
// Handles with a lookup out, so arriving twice doesn't ask twice. Kept
// outside the component so it outlives it: leaving the page mid-lookup and
// coming back finds the first lookup still counted.
const inFlight = new Set()
</script>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch, watchEffect } from 'vue'
import { useRoute } from 'vue-router'

import { fetchProfile, fetchTweet, fetchTweets } from '@/api/twitter'
import { useGeneralStore } from '@/stores/general'
import { compactNumber, monthAndYear } from '@/utils/format'

const route = useRoute()
const store = useGeneralStore()

const username = computed(() => String(route.params.username ?? ''))
const profile = computed(() => store.profileFor(username.value))
const tweets = computed(() => store.tweetsFor(username.value) ?? [])
const pinned = computed(() => store.pinnedFor(username.value))
const failure = computed(() => store.failureFor(username.value))

/**
 * What the page shows, worked out from what the store holds for this handle:
 *
 *   loading    the profile or its first page of tweets is still on its way
 *   ready      both are here. A protected account's tweets can't be read,
 *              so for one of those the profile is enough.
 *   not-found  there is no such account
 *   failed     the lookup went wrong some other way
 *
 * Being derived, it can't be set by a lookup still running for a profile
 * that has since been left.
 */
const status = computed(() => {
  if (failure.value) return failure.value === 'not-found' ? 'not-found' : 'failed'
  if (!profile.value) return 'loading'
  if (!profile.value.isProtected && !store.tweetsFor(username.value)) return 'loading'

  return 'ready'
})

// The tab reads the way X's does, "Name (@handle) / X", with this site's name
// at the end. Until the profile is here, and once the page is left, it's just
// the site's name (as in index.html).
const SITE_NAME = 'Ana Stalker'

watchEffect(() => {
  const account = profile.value

  document.title = account
    ? `${account.name || account.handle} (@${account.handle}) / ${SITE_NAME}`
    : SITE_NAME
})

onBeforeUnmount(() => { document.title = SITE_NAME })

/** Stands where the tweets would be when there are none to show. */
const feedNote = computed(() => {
  if (profile.value?.isProtected) return 'These tweets are protected'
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

    if (!account.isProtected && !store.tweetsFor(handle)) {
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
 * sits after the last tweet. When it comes within reach the next page is
 * fetched and appended, until the API says there is no more.
 */
const sentinel = ref(null)
const loadingMore = ref(false)
// Set when a page fails to arrive. Paging then waits for "Try again" rather
// than asking again on every scroll.
const loadMoreFailed = ref(false)
let endWatcher = null

async function loadMore() {
  const handle = username.value
  const cursor = store.nextCursorFor(handle)
  const userId = store.profileFor(handle)?.id

  if (!cursor || !userId || loadingMore.value || loadMoreFailed.value) return

  loadingMore.value = true

  try {
    store.appendTimeline(handle, await fetchTweets(userId, { cursor }))
  } catch {
    // Only if the reader is still on the profile it was for.
    if (handle === username.value) loadMoreFailed.value = true
  } finally {
    loadingMore.value = false
  }

  // Also after a failure: if it was for a profile since left, the one now on
  // screen may be waiting at its end. (After one for this profile,
  // loadMore() declines until "Try again".)
  recheckEnd()
}

function tryMoreAgain() {
  loadMoreFailed.value = false
  loadMore()
}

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
// the page.
watch(sentinel, (target) => {
  endWatcher?.disconnect()
  endWatcher = null

  if (!target) return

  endWatcher = new IntersectionObserver(
    ([entry]) => { if (entry.isIntersecting) loadMore() },
    // Start a screen or so early, so the next page is usually there before
    // the reader reaches the bottom.
    { rootMargin: '600px 0px' }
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
  loadMoreFailed.value = false

  recheckEnd()
})

const contentTabs = [
  { label: 'Tweets' },
  { label: 'Media' },
]

const viewTabs = [
  { label: 'List' },
  { label: 'Grid' },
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
            variant="link"
            color="neutral"
            :content="false"
            :items="contentTabs"
            :ui="tabsUi"
          />
          <UTabs
            variant="link"
            color="neutral"
            :content="false"
            :items="viewTabs"
            :ui="tabsUi"
          />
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

        <!-- Keyed like the rest, so its bookmark and copied states don't carry
             over to the next profile's pin. -->
        <BaseTweet v-if="pinned" :key="pinned.id" :tweet="pinned" variant="pinned" />

        <p v-if="feedNote" class="pt-12 text-center text-sm text-muted">
          {{ feedNote }}
        </p>

        <BaseTweet
          v-for="item in tweets"
          :key="item.id"
          :tweet="item.retweeted ?? item"
          :variant="item.retweeted ? 'repost' : 'own'"
        />

        <!-- Watched by the observer above: in reach means fetch the next page.
             `relative` keeps the sr-only label inside the column. Without it
             the label is positioned against the page, lands thousands of
             pixels down, and makes the whole page scroll while loading. -->
        <div
          ref="sentinel"
          role="status"
          class="relative flex justify-center"
        >
          <template v-if="loadingMore">
            <BaseLogo drawing class="w-16 h-auto" aria-hidden="true" />
            <span class="sr-only">Loading more tweets</span>
          </template>

          <p v-else-if="loadMoreFailed" class="text-sm text-muted">
            Couldn’t load more tweets.
            <ULink class="text-primary underline" @click="tryMoreAgain">
              Try again
            </ULink>
          </p>
        </div>
      </div>
    </div>
  </UContainer>
</template>
