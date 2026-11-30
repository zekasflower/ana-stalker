<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { fetchProfile, fetchTweets } from '@/api/twitter'
import { useGeneralStore } from '@/stores/general'
import { compactNumber, monthAndYear } from '@/utils/format'

const route = useRoute()
const store = useGeneralStore()

const username = computed(() => String(route.params.username ?? ''))
const profile = computed(() => store.profileFor(username.value))
const tweets = computed(() => store.tweetsFor(username.value) ?? [])

const stats = computed(() => [
  { label: 'Following', value: compactNumber(profile.value?.following) },
  { label: 'Followers', value: compactNumber(profile.value?.followers) },
  { label: 'Tweets', value: compactNumber(profile.value?.tweets) },
])

/** Arriving from the form the profile is already cached; a direct load or a
 *  refresh has to fetch it. Either way it only ever costs one lookup.
 *  The timeline is asked for by account id, so it waits for the profile. */
async function load(handle) {
  if (!handle) return

  try {
    let profile = store.profileFor(handle)

    if (!profile) {
      profile = await fetchProfile(handle)
      store.setProfile(profile)
    }

    if (!store.tweetsFor(handle)) {
      store.setTimeline(handle, await fetchTweets(profile.id))
    }
  } catch {
    // No designed surface for a failed load yet.
  }

  recheckEnd()
}

/*
 * Paging. The tweet column scrolls, not the page, and a sentinel sits after
 * the last tweet. When it comes within reach the next page is fetched and
 * appended, until the API says there is no more.
 */
const scroller = ref(null)
const sentinel = ref(null)
const loadingMore = ref(false)
let endWatcher = null

async function loadMore() {
  const handle = username.value
  const cursor = store.nextCursorFor(handle)
  const userId = store.profileFor(handle)?.id

  if (!cursor || !userId || loadingMore.value) return

  loadingMore.value = true

  try {
    store.appendTimeline(handle, await fetchTweets(userId, { cursor }))
  } catch {
    // Nothing designed for this yet either. Deliberately no recheck: the
    // observer then only fires again once the sentinel leaves reach and
    // comes back, so a failure that persists (say, a rate limit) costs one
    // request per scroll rather than a request loop.
    return
  } finally {
    loadingMore.value = false
  }

  recheckEnd()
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

onMounted(() => {
  endWatcher = new IntersectionObserver(
    ([entry]) => { if (entry.isIntersecting) loadMore() },
    // Start a screen or so early, so the next page is usually there before
    // the reader reaches the bottom.
    { root: scroller.value, rootMargin: '600px 0px' }
  )
  endWatcher.observe(sentinel.value)

  load(username.value)
})

onBeforeUnmount(() => endWatcher?.disconnect())

const isTarget = ref(false)
const bannerFailed = ref(false)

// Looking someone else up from here reuses this component, so anything that
// belonged to the last profile is cleared: the button would otherwise still
// say "Targeting", and a profile already in the store would open scrolled
// to wherever the previous one was left.
watch(username, (handle) => {
  isTarget.value = false
  bannerFailed.value = false
  if (scroller.value) scroller.value.scrollTop = 0

  load(handle)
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
  <UContainer class="flex-1 min-h-0 pt-5">
    <div class="flex gap-x-6 h-full w-full">
      <div class="w-[375px] shrink-0 space-y-3">
        <header>
          <img
            v-if="profile?.banner && !bannerFailed"
            class="h-[150px] w-full object-cover"
            :src="profile.banner"
            :alt="`@${username} profile banner`"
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
            <p class="text-muted">@{{ username }}</p>
          </div>

          <p v-if="profile?.bio" dir="auto">{{ profile.bio }}</p>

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
      <div
        ref="scroller"
        class="grow flex flex-col gap-y-6 h-full overflow-y-auto pb-16"
      >
        <StalkForm variant="mini" />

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
        </div>
      </div>
    </div>
  </UContainer>
</template>
