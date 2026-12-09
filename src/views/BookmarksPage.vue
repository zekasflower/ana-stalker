<script setup>
import { onBeforeUnmount, ref } from 'vue'

import { useBookmarksStore } from '@/stores/bookmarks'

const bookmarks = useBookmarksStore()

// The tweets as they stood when the page opened, newest first, each as it was
// when saved. Letting one go here leaves it in place, its bookmark empty, so a
// second press saves it again just where it was (stores/bookmarks). It's gone
// the next time the page opens, as on the Targets page.
const shown = ref([...bookmarks.list])

// The tab reads as the Targets page's does.
const SITE_NAME = 'Ana Stalker'

document.title = `Bookmarks / ${SITE_NAME}`
onBeforeUnmount(() => { document.title = SITE_NAME })
</script>

<template>
  <UContainer class="flex-1 flex flex-col pt-2 md:pt-5">
    <!-- One column down the middle, each tweet's picture out to its left. On
         a phone the column is the screen, and the picture sits in the
         author's line (BaseTweet). -->
    <div
      v-if="shown.length"
      class="w-full max-w-150 mx-auto flex flex-col gap-y-4 pb-16"
    >
      <BaseTweet
        v-for="entry in shown"
        :key="entry.tweet.id"
        :tweet="entry.tweet"
        variant="bookmark"
      />
    </div>

    <div
      v-else
      class="pt-12 flex flex-col items-center gap-y-1 text-center"
    >
      <p>No bookmarks yet</p>
      <p class="text-sm text-muted">Bookmark a tweet to keep it here.</p>
    </div>
  </UContainer>
</template>
