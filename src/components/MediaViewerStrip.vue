<script setup>
import { useTemplateRef, watch } from 'vue'

import { vShimmer } from '@/directives/shimmer'

defineProps({
  items: { type: Array, required: true },
  // Worked by finger: the strip goes under the photo.
  touch: Boolean,
  // A list that is still arriving: whether more is to come, and on its way.
  moreLeft: Boolean,
  loadingMore: Boolean,
})

const index = defineModel('index', { type: Number, required: true })

// The strip keeps the shown one in its middle when there are more than fit:
// at once as it opens, sliding from then on. It scrolls itself alone, where
// scrollIntoView could move whatever is around it too.
const strip = useTemplateRef('strip')

watch([strip, index], ([element], [was]) => {
  const thumb = element?.children[index.value]
  if (!thumb) return

  element.scrollTo({
    left: thumb.offsetLeft - (element.clientWidth - thumb.offsetWidth) / 2,
    behavior: was === element ? 'smooth' : 'instant',
  })
}, { flush: 'post' })
</script>

<!-- The viewer's thumbnails: under the photo by finger, scrolling sideways
     when there are more than fit, and in the middle of the top bar with a
     mouse. Placed in its own right either way, so each thumbnail's offset is
     from the strip's start, which is what the strip scrolls by. -->
<template>
  <ol
    ref="strip"
    class="min-w-0 flex items-center gap-x-1 overflow-x-auto [scrollbar-width:none]"
    :class="touch
      ? 'relative shrink-0 self-center max-w-[calc(100%-2rem)] mt-4 mb-[max(1rem,env(safe-area-inset-bottom))]'
      : 'absolute top-8 left-1/2 -translate-x-1/2 -translate-y-1/2 max-w-[calc(100%-19rem)]'"
  >
    <li v-for="(item, i) in items" :key="item.key" class="shrink-0">
      <button
        type="button"
        class="relative block h-10 w-8 cursor-pointer"
        :class="i === index && 'border-2 border-black-pearl dark:border-elusive-blue'"
        :aria-label="`Media ${i + 1} of ${items.length}`"
        :aria-current="i === index || undefined"
        @click="index = i"
      >
        <img v-shimmer class="size-full object-cover" :src="item.src" alt="" loading="lazy" />

        <!-- A video's still, marked as on the grid's cards. -->
        <UIcon
          v-if="item.video"
          name="lucide:play"
          class="absolute inset-0 m-auto size-4 text-white drop-shadow *:fill-white"
          aria-hidden="true"
        />
      </button>
    </li>

    <!-- While more is to come, a thumbnail's worth of space is kept after the
         last one, so the next one's shimmer has somewhere to stand that the
         strip can already scroll to. -->
    <li
      v-if="moreLeft"
      role="status"
      class="relative shrink-0 h-10 w-8"
    >
      <template v-if="loadingMore">
        <span class="shimmer block size-full" aria-hidden="true" />
        <span class="sr-only">Loading more media</span>
      </template>
    </li>
  </ol>
</template>
