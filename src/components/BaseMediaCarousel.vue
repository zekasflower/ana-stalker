<script setup>
import { useId, useTemplateRef } from 'vue'
import { BlossomCarousel, useBlossomNavigation } from '@blossom-carousel/vue'
import '@blossom-carousel/vue/style.css'

const props = defineProps({
  /** One slide each, drawn by the default slot from `item`. */
  items: { type: Array, required: true },
  /** The space between each slide and the next, as CSS lengths: 4px each when not given. */
  gaps: { type: Array, default: null },
})

function spaceBefore(index) {
  if (index === 0) return null
  return props.gaps?.[index - 1] ?? '4px'
}

// The arrows find their strip by its id.
const id = useId()
const carousel = useTemplateRef('carousel')
// Whether there's more to see either way, from where the strip actually is.
const navigation = useBlossomNavigation(id)

// The media viewer's arrows (MediaViewer): black squares in either theme.
const ARROW = 'absolute top-1/2 -translate-y-1/2 text-elusive-blue bg-black-pearl hover:bg-black-pearl/85 active:bg-black-pearl/85'

// A mouse press on a video's controls is for seeking, not for dragging the
// strip, so it goes no further than its slide.
function keepToVideo(event) {
  if (event.target.closest('video[controls]')) event.stopPropagation()
}

/**
 * The arrows move the strip one slide along from wherever it is, lining that
 * slide up with the strip's start. They scroll the strip alone: Blossom's own
 * prev and next scroll the slide into view, which moves the page as well
 * whenever part of the strip is off screen.
 */
function step(direction) {
  const strip = carousel.value.el
  const left = strip.scrollLeft
  const origin = strip.getBoundingClientRect().left - left
  const end = strip.scrollWidth - strip.clientWidth
  // Where each slide starts, but never past where the strip can go.
  const starts = [...strip.children].map(slide =>
    Math.min(slide.getBoundingClientRect().left - origin, end)
  )
  const target = direction > 0
    ? starts.find(start => start > left + 1)
    : starts.findLast(start => start < left - 1)

  if (target !== undefined) strip.scrollTo({ left: target, behavior: 'smooth' })
}
</script>

<!-- A strip of slides, as on X, built on Blossom Carousel: it is a plain
     scrolling area, so a trackpad or a finger moves it the way the browser
     moves anything else, freely, and it stays where it's left. A mouse can
     drag it too. Each arrow shows only while there's more that way and moves
     one slide along, so a strip that fits has none, and there's no scrollbar.
     The frame clips the strip's stretch when it's dragged past an end. -->
<template>
  <div class="relative flex overflow-hidden">
    <BlossomCarousel :id="id" ref="carousel">
      <div
        v-for="(item, index) in items"
        :key="item.id ?? index"
        :style="{ marginInlineStart: spaceBefore(index) }"
        @pointerdown="keepToVideo"
      >
        <slot :item="item" />
      </div>
    </BlossomCarousel>

    <UButton
      v-if="navigation.canPrev"
      icon="lucide:chevron-left"
      color="neutral"
      aria-label="Previous media"
      :aria-controls="id"
      :class="[ARROW, 'start-2']"
      @click="step(-1)"
    />

    <UButton
      v-if="navigation.canNext"
      icon="lucide:chevron-right"
      color="neutral"
      aria-label="Next media"
      :aria-controls="id"
      :class="[ARROW, 'end-2']"
      @click="step(1)"
    />
  </div>
</template>
