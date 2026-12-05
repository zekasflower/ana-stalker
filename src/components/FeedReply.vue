<script setup>
import { computed } from 'vue'

import { isRtl } from '@/utils/direction'

const props = defineProps({
  /**
   * One of the profile's replies, with what it answers in `above`, oldest
   * first (fetchReplies).
   */
  reply: { type: Object, required: true },
  /** The profile's handle: its own tweets go without an author line. */
  handle: { type: String, required: true },
})

const chain = computed(() => [...props.reply.above, props.reply])

// Someone else's tweet names its author, as in the feed and on a tweet's
// page. The profile's own go without.
function variantFor(tweet) {
  return tweet.author.handle.toLowerCase() === props.handle.toLowerCase() ? 'own' : 'byline'
}

// Which way the exchange reads: its first tweet with words decides. Left to
// right when none has any.
const readsRtl = computed(() => {
  for (const tweet of chain.value) {
    const rtl = isRtl(tweet.parts)
    if (rtl !== null) return rtl
  }

  return false
})
</script>

<!-- A reply in the Replies tab, as on X: under the tweet it answers, the two
     joined the way a thread is in the feed (FeedThread), by a line on the
     side the text starts from. A reply whose parent X no longer serves
     stands alone, like any tweet: its text still starts with who it was to. -->
<template>
  <div
    v-if="chain.length > 1"
    class="flex flex-col gap-y-4 border-oil/30 dark:border-zinc-700"
    :class="readsRtl ? 'border-r pr-3' : 'border-l pl-3'"
  >
    <BaseTweet
      v-for="tweet in chain"
      :key="tweet.id"
      :tweet="tweet"
      :variant="variantFor(tweet)"
    />
  </div>

  <BaseTweet v-else :tweet="reply" variant="own" />
</template>
