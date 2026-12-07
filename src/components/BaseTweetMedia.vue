<script>
// The video with sound that is playing now, if any, wherever on the page it
// is: starting another stops it, so two never talk over each other.
let playing = null
</script>

<script setup>
import { computed, onBeforeUnmount, ref, useTemplateRef } from 'vue'

import { vShimmer } from '@/directives/shimmer'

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

// Until it first plays, a video waits as a still under a play icon, with no
// controls.
const hasPlayed = ref(false)
const waits = computed(() => !isGif.value && !hasPlayed.value)

function onPlay() {
  hasPlayed.value = true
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

/*
 * A photo, or a GIF, opens full screen when clicked (MediaViewer). A waiting
 * video starts instead, and from then on its clicks are for its controls. A
 * press that ends up dragging a carousel along isn't a click on what it
 * started on.
 */
const emit = defineEmits(['open'])
const DRAG_PX = 5
let pressedAt = null

function onPointerdown(event) {
  pressedAt = { x: event.clientX, y: event.clientY }
}

function dragged(event) {
  return pressedAt && Math.hypot(event.clientX - pressedAt.x, event.clientY - pressedAt.y) > DRAG_PX
}

function onClick(event) {
  if (!dragged(event)) emit('open')
}

/*
 * The controls come with the `play` event, once the click that asked for it
 * is over, so that click can't also land on them and pause it again. A file
 * that won't play says so in those controls.
 */
function start() {
  video.value.play().catch(() => {})
}

function onVideoClick(event) {
  if (dragged(event)) return

  if (isGif.value) emit('open')
  else if (waits.value) start()
}

// Without controls a video can't be tabbed to, so a waiting one is made
// reachable, and Enter or Space starts it.
function onVideoKey(event) {
  if (!waits.value) return

  event.preventDefault()
  start()
}
</script>

<!-- One photo or video in a tweet. Its size comes from the tweet (class and
     style fall through to the photo, or to the box a video fills), since that
     depends on the items beside it.

     A video shows its still under the play icon of the grid's cards, with no
     controls, until it first plays: a click anywhere on it starts it, the
     icon letting clicks through.

     A GIF on X is a silent looping video, so it plays itself. Playback
     depends on the referrer meta in index.html: see there.

     Photos are fetched only as they come near the screen, so a long feed, or
     a post with twenty of them, doesn't download everything up front.

     Where the tweet gives a box that isn't the item's own shape (a very wide
     one in a carousel), a photo fills it and loses its sides; a video keeps
     everything and gets bars, which is what the browser does by itself. -->
<template>
  <div v-if="item.video" class="relative bg-black">
    <video
      ref="video"
      class="block size-full"
      :class="[isGif && 'cursor-zoom-in!', waits && 'cursor-pointer!']"
      :src="item.video.src"
      :poster="item.src"
      :controls="!isGif && hasPlayed"
      :autoplay="isGif"
      :loop="isGif"
      :muted="isGif"
      playsinline
      @play="onPlay"
      @pause="onStop"
      @ended="onStop"
      :tabindex="waits ? 0 : undefined"
      @pointerdown="onPointerdown"
      @click="onVideoClick"
      @keydown.enter.space="onVideoKey"
      preload="none"
      :aria-label="item.alt || `Video from @${handle}`"
    />

    <UIcon
      v-if="waits"
      name="lucide:play"
      class="absolute inset-0 m-auto size-10 text-white drop-shadow *:fill-white pointer-events-none"
      aria-hidden="true"
    />
  </div>

  <img
    v-else
    v-shimmer
    class="object-cover cursor-zoom-in!"
    loading="lazy"
    :src="item.src"
    :alt="item.alt || `Media from @${handle}`"
    @pointerdown="onPointerdown"
    @click="onClick"
  />
</template>
