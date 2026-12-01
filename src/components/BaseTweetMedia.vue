<script setup>
defineProps({
  /** One entry of a tweet's `media`: a photo, a video or an animated GIF. */
  item: { type: Object, required: true },
  /** The author's handle, for the accessible name. */
  handle: { type: String, required: true },
})
</script>

<!-- One photo or video in a tweet. Its size comes from the tweet (class and
     style fall through to whichever element renders), since that depends on
     the items beside it.

     A GIF on X is a silent looping video, so it plays itself. Playback
     depends on the referrer meta in index.html: see there.

     Photos are fetched only as they come near the screen, so a long feed, or
     a post with twenty of them, doesn't download everything up front. -->
<template>
  <video
    v-if="item.video"
    class="bg-black"
    :src="item.video.src"
    :poster="item.src"
    :controls="item.type !== 'animated_gif'"
    :autoplay="item.type === 'animated_gif'"
    :loop="item.type === 'animated_gif'"
    :muted="item.type === 'animated_gif'"
    playsinline
    preload="none"
    :aria-label="`Video from @${handle}`"
  />

  <img
    v-else
    loading="lazy"
    :src="item.src"
    :alt="`Media from @${handle}`"
  />
</template>
