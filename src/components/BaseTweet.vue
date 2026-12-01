<script setup>
import { computed, onBeforeUnmount, ref } from 'vue';

import { useNow } from '@/composables/useNow'
import { compactNumber, tweetDate } from '@/utils/format'

const props = defineProps({
  tweet: { type: Object, required: true },
  /**
   * own    — the target's own tweet: no author line, no frame.
   * repost — someone else's tweet they reposted: framed, badged, author shown.
   * pinned — the tweet they pinned: framed like a repost, with a "Pinned"
   *          badge in place of the repost one.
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

// Worked out against a running clock, so "3m" doesn't stand still while the
// page stays open. It redraws only when the wording itself changes.
const now = useNow()
const posted = computed(() => tweetDate(props.tweet.date, now.value))

const showsStats = computed(() => props.variant !== 'quoted')

const stats = computed(() => [
  { key: 'replies', icon: 'lucide:reply', value: props.tweet.stats.replies },
  { key: 'retweets', icon: 'lucide:repeat-2', value: props.tweet.stats.retweets },
  { key: 'likes', icon: 'lucide:heart', value: props.tweet.stats.likes },
  { key: 'views', icon: 'lucide:chart-no-axes-column', value: props.tweet.stats.views },
])

/**
 * The tweet's address on this site, for sharing. Nothing answers it yet: the
 * tweet page is still to be built, and until then the router sends it home.
 * It sits under the author's profile, the way X puts it under theirs.
 */
const ownLink = computed(() => new URL(
  `/target/${props.tweet.author.handle}/tweet/${props.tweet.id}`,
  window.location.origin
).href)

// The link icon turns into a check for a moment once the link is copied.
const COPIED_FOR_MS = 1500
const copied = ref(false)
let copiedTimer = null

async function copyLink() {
  try {
    await navigator.clipboard.writeText(ownLink.value)
  } catch {
    // The browser refused (no permission, or the page isn't focused).
    // Nothing was copied, so no check.
    return
  }

  copied.value = true
  clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => { copied.value = false }, COPIED_FOR_MS)
}

onBeforeUnmount(() => clearTimeout(copiedTimer))

const isBookmarked = ref(false)

const MEDIA_MAX_WIDTH = 360
const MEDIA_MAX_HEIGHT = 400
// The shortest a carousel gets: about 16:9 at MEDIA_MAX_WIDTH.
const MEDIA_MIN_HEIGHT = 200
// The space between the two in a pair: gap-x-1.
const MEDIA_GAP = 4

const mediaSized = computed(() => props.tweet.media.every(item => item.width && item.height))

/**
 * single   — one item, as large as the column and the height cap allow.
 * pair     — two side by side, sized together to fill the column the way X
 *            shows them, so neither runs off its edge.
 * carousel — three or more, in a strip with arrows, like X's.
 */
const mediaLayout = computed(() => {
  const { length } = props.tweet.media

  if (!length) return null
  if (length === 1) return 'single'
  if (length === 2 && mediaSized.value) return 'pair'
  return 'carousel'
})

/**
 * In the carousel each item is capped at MEDIA_MAX_WIDTH and all of them take
 * the height of the shortest one at that width. That keeps the widest item
 * exactly at the cap and the rest narrower, never distorted.
 *
 * It stops at MEDIA_MIN_HEIGHT, though: one panorama would otherwise shrink
 * everything beside it to a sliver. Anything wider than that allows stays at
 * the width cap and loses its sides instead (a video keeps them and gets
 * bars: see BaseTweetMedia).
 *
 * Null when a dimension is missing; the per-item caps apply then.
 */
const sharedMediaHeight = computed(() => {
  if (mediaLayout.value !== 'carousel' || !mediaSized.value) return null

  const heights = props.tweet.media.map(item =>
    Math.min(MEDIA_MAX_HEIGHT, (MEDIA_MAX_WIDTH * item.height) / item.width)
  )

  return Math.max(MEDIA_MIN_HEIGHT, Math.floor(Math.min(...heights)))
})

/**
 * A pair is as wide as the column, or narrower where that would make the two
 * taller than the cap.
 */
const pairStyle = computed(() => {
  if (mediaLayout.value !== 'pair') return null

  const ratios = props.tweet.media.reduce((sum, item) => sum + item.width / item.height, 0)
  return { width: `min(100%, ${Math.floor(MEDIA_MAX_HEIGHT * ratios + MEDIA_GAP)}px)` }
})

/**
 * Every item's box is sized from the dimensions in the payload, so it holds
 * its place before the file arrives. Photos load only as they come into view
 * and the carousel measures its items when it starts, so a box that waited
 * for its image would sit at nothing and then shove things around.
 */
function mediaStyle(item) {
  if (!item.width || !item.height) {
    // Nothing to go on: a photo sizes itself once it loads, and a video
    // takes the common shape.
    return item.video ? { aspectRatio: '16 / 9' } : {}
  }

  const ratio = item.width / item.height
  const aspectRatio = `${item.width} / ${item.height}`

  if (mediaLayout.value === 'pair') {
    // Widths in proportion to the shapes give the two the same height. Scaled
    // up because grow factors that total under 1 (two tall screenshots) leave
    // part of the row unused.
    return { aspectRatio, flex: `${ratio * 100} 1 0%` }
  }

  if (mediaLayout.value === 'carousel') {
    return sharedMediaHeight.value
      ? { aspectRatio, height: `${sharedMediaHeight.value}px` }
      : { aspectRatio }
  }

  // On its own: its natural size, shrunk to fit under the cap and inside the
  // column, never stretched.
  const width = Math.floor(Math.min(item.width, MEDIA_MAX_HEIGHT * ratio))
  return { aspectRatio, width: `min(100%, ${width}px)` }
}

const MEDIA_CLASS = {
  single: 'h-auto max-w-full max-h-[400px]',
  pair: 'h-auto min-w-0',
  carousel: 'w-auto h-auto max-w-[360px] max-h-[400px]',
}

</script>

<template>
  <section
    class="flex flex-col gap-y-1"
    :class="!isOwn && 'relative border border-oil/30 dark:border-zinc-700 p-3'"
  >

    <!-- Sits on the frame's top edge, in the page colour, so the border
         breaks around it. -->
    <UIcon
      v-if="variant === 'repost'"
      name="lucide:repeat-2"
      class="size-4 box-content p-0.5 absolute bg-secondary -top-[11px] left-[3px]"
    />

    <p
      v-else-if="variant === 'pinned'"
      class="flex items-center gap-x-1 p-0.5 absolute bg-secondary -top-[11px] left-[3px] text-xs leading-4 font-medium"
    >
      <!-- Pinned the stalker's way: a dagger through a rose. -->
      <UIcon name="game-icons:dagger-rose" class="size-4" />
      Pinned
    </p>

    <header class="flex items-center justify-between gap-x-3">
      <div v-if="!isOwn" class="flex items-center gap-x-1.5 min-w-0">
        <UAvatar
          :src="tweet.author.avatar ?? undefined"
          :alt="tweet.author.name"
          :ui="{ root: 'size-7 shrink-0' }"
        />

        <p class="text-sm truncate">
          <span class="font-semibold text-default">{{ tweet.author.name }}</span>
          <span class="text-muted"> @{{ tweet.author.handle }} · {{ posted }}</span>
        </p>
      </div>

      <span v-else class="text-xs text-muted">{{ posted }}</span>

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
          <!-- Like X, a count of nothing is just the icon. -->
          <span v-if="stat.value" v-text="compactNumber(stat.value)" class="text-xs font-medium" />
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

        <li>
          <UButton
            variant="link"
            size="xs"
            :icon="copied ? 'lucide:check' : 'lucide:link'"
            :aria-label="copied ? 'Link copied' : 'Copy link to tweet'"
            :ui="{
              base: 'p-0.5 text-muted'
            }"
            @click="copyLink"
          />
        </li>

        <li>
          <UButton
            variant="link"
            size="xs"
            icon="lucide:twitter"
            :to="tweet.url"
            aria-label="View original on X"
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

      <BaseLinkedText v-if="tweet.parts.length" class="text-base min-w-0" :parts="tweet.parts" />
    </div>

    <template v-else>
      <BaseLinkedText v-if="tweet.parts.length" class="text-base" :parts="tweet.parts" />

      <!-- Three or more: a strip with arrows on its edges, as on X. -->
      <BaseMediaCarousel
        v-if="mediaLayout === 'carousel'"
        v-slot="{ item }"
        :items="tweet.media"
      >
        <BaseTweetMedia
          :item="item"
          :handle="tweet.author.handle"
          :class="MEDIA_CLASS.carousel"
          :style="mediaStyle(item)"
        />
      </BaseMediaCarousel>

      <div
        v-else-if="mediaLayout"
        class="flex items-start gap-x-1"
        :style="pairStyle"
      >
        <BaseTweetMedia
          v-for="item in tweet.media"
          :key="item.id"
          :item="item"
          :handle="tweet.author.handle"
          :class="MEDIA_CLASS[mediaLayout]"
          :style="mediaStyle(item)"
        />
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
