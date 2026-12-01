<script>
// Lookups that are out, by what they're for. Kept outside the component so
// leaving a tweet and coming back mid-lookup waits on the first one instead
// of asking again.
const pending = new Map()

function once(key, lookup) {
  if (!pending.has(key)) {
    pending.set(key, lookup().finally(() => pending.delete(key)))
  }

  return pending.get(key)
}
</script>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import { fetchConversation, fetchTweet } from '@/api/twitter'
import { useGeneralStore } from '@/stores/general'

const props = defineProps({
  tweetId: { type: String, required: true },
  /** The profile beside it, for the way back. */
  handle: { type: String, required: true },
})

const router = useRouter()
const store = useGeneralStore()

/*
 * The tweet. Reached from a feed, the store has it already. Opened straight
 * from its address, it costs one lookup.
 */
const tweet = computed(() => store.tweetFor(props.tweetId))

// Set when X no longer serves it (deleted, or its account went private), or
// when the lookup went wrong some other way.
const missing = ref(false)
const failed = ref(false)

async function loadTweet() {
  const id = props.tweetId
  if (store.tweetFor(id)) return

  failed.value = false

  try {
    const found = await once(`tweet:${id}`, () => fetchTweet(id))

    if (found) store.setTweet(found)
    else missing.value = true
  } catch {
    failed.value = true
  }
}

loadTweet()

// The page stays with the profile it was opened from, so a tweet someone else
// wrote (one they reposted or quoted, a reply, or one a reply answers) names
// its author, as in the feed. The profile's own go without.
function variantFor(shown) {
  return shown.author.handle.toLowerCase() === props.handle.toLowerCase() ? 'own' : 'byline'
}

/*
 * The conversation above it, the rest of its thread and the first page of
 * its replies, from one lookup, kept once fetched (fetchConversation). A
 * tweet that answers nothing, that nobody answered, has nothing around it
 * and isn't asked about.
 */
const hasConversation = computed(() => (
  tweet.value?.stats.replies > 0 || Boolean(tweet.value?.inReplyTo)
))
const conversation = computed(() => store.repliesFor(props.tweetId))
const conversationFailed = ref(false)

async function loadConversation() {
  const id = props.tweetId
  if (!hasConversation.value || store.repliesFor(id)) return

  conversationFailed.value = false

  try {
    const found = await once(`conversation:${id}`, () => fetchConversation(tweet.value))
    store.setReplies(id, found)
  } catch {
    conversationFailed.value = true
  }
}

watch(tweet, (found) => { if (found) loadConversation() }, { immediate: true })

/*
 * A reply, or a tweet partway down a thread, waits for the tweets above it,
 * so it doesn't show alone and then get pushed down the page when they
 * arrive. One that answers nothing shows at once, with the rest filling in
 * below.
 */
const waitsForAbove = computed(() => Boolean(
  tweet.value?.inReplyTo && !conversation.value && !conversationFailed.value
))

// The author's carrying on is counted among the tweet's replies, but shown
// as the thread.
const othersReplied = computed(() => (
  (tweet.value?.stats.replies ?? 0) - (conversation.value?.below.length ? 1 : 0)
))

// X counts more replies than came back: the API's later pages, or ones it
// leaves out (a locked account's). Its cursor isn't a sign of more on its
// own: it often leads to an empty page.
const hasMoreReplies = computed(() => Boolean(
  conversation.value && othersReplied.value > conversation.value.tweets.length
))

/**
 * Back to the profile. Arriving from it, this steps back in history, so the
 * feed opens where it was left. Otherwise it goes to the top of the feed.
 */
function goBack() {
  const profile = { name: 'target', params: { username: props.handle } }
  const back = window.history.state?.back

  if (back && back.toLowerCase() === router.resolve(profile).fullPath.toLowerCase()) {
    router.back()
  } else {
    router.push(profile)
  }
}
</script>

<template>
  <div class="flex flex-col gap-y-4">
    <div class="flex">
      <UButton
        variant="link"
        size="xs"
        icon="lucide:move-left"
        :label="`Back to @${handle}`"
        :ui="{
          base: 'p-0.5 text-muted'
        }"
        @click="goBack"
      />
    </div>

    <template v-if="tweet && !waitsForAbove">
      <!-- The conversation reads top to bottom as X shows it: what the tweet
           answers above it, its author's thread below, each tweet as the
           feed lists it. -->
      <BaseTweet
        v-for="part in conversation?.above"
        :key="part.id"
        :tweet="part"
        :variant="variantFor(part)"
      />

      <!-- With tweets above it, the one the page is for is framed so it
           can be found among them. On its own at the top it needs no frame,
           as in the design. -->
      <BaseTweet
        :tweet="tweet"
        :variant="variantFor(tweet)"
        :highlighted="Boolean(conversation?.above.length)"
      />

      <BaseTweet
        v-for="part in conversation?.below"
        :key="part.id"
        :tweet="part"
        :variant="variantFor(part)"
      />

      <template v-if="hasConversation">
        <!-- Only over replies that came: the API can leave out every one X
             counts (from a locked account, say), leaving just the link. -->
        <USeparator
          v-if="conversation?.tweets.length"
          label="Replies"
          :ui="{
            border: 'border-zinc-700/30 dark:border-zinc-700',
            container: 'font-normal'
          }"
        />

        <BaseTweet
          v-for="reply in conversation?.tweets"
          :key="reply.id"
          :tweet="reply"
          variant="byline"
        />

        <div
          v-if="!conversation"
          role="status"
          class="relative flex justify-center"
        >
          <p v-if="conversationFailed" class="text-sm text-muted">
            Couldn’t load the replies.
            <ULink class="text-primary underline" @click="loadConversation">
              Try again
            </ULink>
          </p>

          <template v-else>
            <BaseLogo drawing class="w-16 h-auto" aria-hidden="true" />
            <span class="sr-only">Loading replies</span>
          </template>
        </div>

        <div v-if="hasMoreReplies" class="flex justify-center">
          <UButton
            variant="link"
            size="md"
            label="View more replies on X"
            trailing-icon="lucide:external-link"
            :to="tweet.url"
            target="_blank"
            rel="noopener noreferrer"
            :ui="{
              base: 'p-1.5 font-normal'
            }"
          />
        </div>
      </template>
    </template>

    <!-- The tweet is on its way, or didn't come: laid out like a profile
         that is loading or wouldn't load. -->
    <div
      v-else
      role="status"
      class="pt-12 flex flex-col items-center gap-y-1 text-center"
    >
      <template v-if="missing">
        <p>This tweet isn’t available</p>
        <p class="text-sm text-muted">It may have been deleted, or its account made private.</p>
      </template>

      <template v-else-if="failed">
        <p>Couldn’t load this tweet</p>
        <ULink class="text-sm text-primary underline" @click="loadTweet">
          Try again
        </ULink>
      </template>

      <template v-else>
        <BaseLogo drawing class="w-16 h-auto" aria-hidden="true" />
        <span class="sr-only">Loading the tweet</span>
      </template>
    </div>
  </div>
</template>
