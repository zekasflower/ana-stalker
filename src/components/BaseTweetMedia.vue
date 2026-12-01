<script>
// The video with sound that is playing now, if any, wherever on the page it
// is: starting another stops it, so two never talk over each other.
let playing = null
</script>

<script setup>
import { computed, onBeforeUnmount, useTemplateRef } from 'vue'

const props = defineProps({
  /** One entry of a tweet's `media`: a photo, a video or an animated GIF. */
  item: { type: Object, required: true },
  /** The author's handle, for the accessible name. */
  handle: { type: String, required: true },
})

// A GIF is silent and plays itself, so it neither stops a video nor is
// stopped by one.
const isGif = computed(() => props.item.type === 'animated_gif')
const video = useTemplateRef('video')

function onPlay() {
  if (isGif.value) return

  if (playing && playing !== video.value) playing.pause()
  playing = video.value
}

function onStop() {
  if (playing === video.value) playing = null
}

onBeforeUnmount(() => {
  if (video.value) onStop()
})
</script>

<!-- One photo or video in a tweet. Its size comes from the tweet (class and
     style fall through to whichever element renders), since that depends on
     the items beside it.

     A GIF on X is a silent looping video, so it plays itself. Playback
     depends on the referrer meta in index.html: see there.

     Photos are fetched only as they come near the screen, so a long feed, or
     a post with twenty of them, doesn't download everything up front.

     Where the tweet gives a box that isn't the item's own shape (a very wide
     one in a carousel), a photo fills it and loses its sides; a video keeps
     everything and gets bars, which is what the browser does by itself. -->
<template>
  <video
    v-if="item.video"
    ref="video"
    class="bg-black"
    :src="item.video.src"
    :poster="item.src"
    :controls="!isGif"
    :autoplay="isGif"
    :loop="isGif"
    :muted="isGif"
    playsinline
    @play="onPlay"
    @pause="onStop"
    @ended="onStop"
    preload="none"
    :aria-label="item.alt || `Video from @${handle}`"
  />

  <img
    v-else
    class="object-cover"
    loading="lazy"
    :src="item.src"
    :alt="item.alt || `Media from @${handle}`"
  />
</template>
