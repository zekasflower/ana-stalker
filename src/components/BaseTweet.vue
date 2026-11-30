<script setup>
import { computed, ref } from 'vue';

import { compactNumber, tweetDate } from '@/utils/format'

const props = defineProps({
  tweet: { type: Object, required: true },
  /**
   * own    — the target's own tweet: no author line, no frame.
   * repost — someone else's tweet they reposted: framed, badged, author shown.
   * quoted — the tweet being quoted: framed, author shown, no engagement row.
   */
  variant: { type: String, default: 'own' },
  /**
   * Shrink the media to a thumbnail grid beside the text. X does this to a
   * quoted tweet when the quoting tweet has media of its own, so the two
   * sets of images don't compete.
   */
  compact: { type: Boolean, default: false },
})

const isOwn = computed(() => props.variant === 'own')
const isRepost = computed(() => props.variant === 'repost')
const showsStats = computed(() => props.variant !== 'quoted')

const stats = computed(() => [
  { key: 'replies', icon: 'lucide:reply', value: props.tweet.stats.replies },
  { key: 'retweets', icon: 'lucide:repeat-2', value: props.tweet.stats.retweets },
  { key: 'likes', icon: 'lucide:heart', value: props.tweet.stats.likes },
  { key: 'views', icon: 'lucide:chart-no-axes-column', value: props.tweet.stats.views },
])

const links = computed(() => ({
  link: { icon: 'lucide:link', href: props.tweet.url },
  original: { icon: 'lucide:twitter', href: props.tweet.url },
}))

const isBookmarked = ref(false)

const MEDIA_MAX_WIDTH = 360
const MEDIA_MAX_HEIGHT = 400

/**
 * Several items share the row, so each is capped at MEDIA_MAX_WIDTH and all
 * of them take the height of the shortest one at that width. That keeps the
 * widest item exactly at the cap and the rest narrower, never distorted.
 * Null when there is one item or a dimension is missing; the per-item caps
 * apply then.
 */
const sharedMediaHeight = computed(() => {
  const { media } = props.tweet
  if (media.length < 2) return null

  const heights = media.map(item =>
    item.width && item.height
      ? Math.min(MEDIA_MAX_HEIGHT, (MEDIA_MAX_WIDTH * item.height) / item.width)
      : null
  )

  if (heights.some(height => height === null)) return null

  return Math.floor(Math.min(...heights))
})
</script>

<template>
  <section
    class="flex flex-col gap-y-1"
    :class="!isOwn && 'relative border border-oil/30 dark:border-zinc-700 p-3'"
  >

    <UIcon
      v-if="isRepost"
      name="lucide:repeat-2"
      class="size-4 box-content p-0.5 absolute bg-secondary -top-[11px] left-[3px]"
    />

    <header class="flex items-center justify-between gap-x-3">
      <div v-if="!isOwn" class="flex items-center gap-x-1.5 min-w-0">
        <UAvatar
          :src="tweet.author.avatar ?? undefined"
          :alt="tweet.author.name"
          :ui="{ root: 'size-7 shrink-0' }"
        />

        <p class="text-sm truncate">
          <span class="font-semibold text-default">{{ tweet.author.name }}</span>
          <span class="text-muted"> @{{ tweet.author.handle }} · {{ tweetDate(tweet.date) }}</span>
        </p>
      </div>

      <span v-else class="text-xs text-muted">{{ tweetDate(tweet.date) }}</span>

      <ul
        v-if="showsStats"
        class="flex items-center gap-x-2 text-muted shrink-0"
      >

        <li
          v-for="stat in stats"
          :key="stat.key"
          class="flex items-center gap-x-1 p-0.5"
        >
          <UIcon :name="stat.icon" class="size-4" />
          <span v-text="compactNumber(stat.value)" class="text-xs font-medium" />
        </li>

        <li>
          <UButton
            variant="link"
            size="xs"
            icon="lucide:bookmark"
            :aria-label="isBookmarked ? 'Remove bookmark' : 'Bookmark'"
            :aria-pressed="isBookmarked"
            :ui="{
              base: 'p-0.5 text-muted',
              leadingIcon: isBookmarked && '*:stroke-primary *:fill-primary'
            }"
            @click="isBookmarked = !isBookmarked"
          />
        </li>

        <li
          v-for="(link, key) in links"
          :key="key"
        >
          <UButton
            variant="link"
            size="xs"
            :icon="link.icon"
            :to="link.href"
            :aria-label="key === 'original' ? 'View original on X' : 'Open tweet'"
            target="_blank"
            rel="noopener noreferrer"
            :ui="{
              base: 'p-0.5 text-muted'
            }"
          />
        </li>
      </ul>
    </header>

    <div
      v-if="compact && tweet.media.length"
      class="flex items-start gap-x-3"
    >
      <BaseMediaGrid
        :media="tweet.media"
        :alt="`Media from @${tweet.author.handle}`"
      />

      <p v-if="tweet.text" class="text-base min-w-0" dir="auto">{{ tweet.text }}</p>
    </div>

    <template v-else>
      <p v-if="tweet.text" class="text-base" dir="auto">{{ tweet.text }}</p>

      <div
        v-if="tweet.media.length"
        class="flex items-start gap-x-1 overflow-x-auto"
      >
        <!-- One landscape item can have the row; several share it, so each
             is capped and they line up at the shortest one's height. -->
        <template v-for="item in tweet.media" :key="item.id">
          <!-- A GIF on X is a silent looping video, so it plays itself. -->
          <!-- Unlike an image, a video has no intrinsic size until it loads
               (and preload is off), so its aspect ratio comes from the payload
               and the browser fits it inside the caps the same way.
               Playback depends on the referrer meta in index.html: see there. -->
          <video
            v-if="item.video"
            class="shrink-0 h-auto w-auto max-h-[400px] bg-black"
            :class="tweet.media.length > 1 ? 'max-w-[360px]' : 'max-w-full'"
            :style="{
              aspectRatio: item.width && item.height ? `${item.width} / ${item.height}` : '16 / 9',
              ...(sharedMediaHeight ? { height: `${sharedMediaHeight}px` } : {}),
            }"
            :src="item.video.src"
            :poster="item.src"
            :controls="item.type !== 'animated_gif'"
            :autoplay="item.type === 'animated_gif'"
            :loop="item.type === 'animated_gif'"
            :muted="item.type === 'animated_gif'"
            playsinline
            preload="none"
            :aria-label="`Video from @${tweet.author.handle}`"
          />

          <img
            v-else
            class="shrink-0 max-h-[400px]"
            :class="tweet.media.length > 1 ? 'max-w-[360px]' : 'max-w-full'"
            :style="sharedMediaHeight && { height: `${sharedMediaHeight}px`, width: 'auto' }"
            :src="item.src"
            :alt="`Media from @${tweet.author.handle}`"
          />
        </template>
      </div>
    </template>

    <BaseTweet
      v-if="tweet.quoted"
      :tweet="tweet.quoted"
      variant="quoted"
      :compact="tweet.media.length > 0"
    />
  </section>
</template>
