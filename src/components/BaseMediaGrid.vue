<script setup>
import { computed } from 'vue'

import { vShimmer } from '@/directives/shimmer'

const props = defineProps({
  media: { type: Array, required: true },
  alt: { type: String, default: '' },
})

// A tile opens its item full screen (MediaViewer), by its place in `media`,
// and not the tweet's page as well.
const emit = defineEmits(['open'])

/**
 * How X tiles a thumbnail: one image fills it, two split it down the middle,
 * three give the first the whole left half with the rest stacked on the
 * right, and four make a 2×2. Anything past four is dropped, as X does.
 */
const LAYOUTS = {
  1: ['col-span-2 row-span-2'],
  2: ['row-span-2', 'row-span-2'],
  3: ['row-span-2', '', ''],
  4: ['', '', '', ''],
}

const tiles = computed(() => {
  const items = props.media.slice(0, 4)
  const layout = LAYOUTS[items.length] ?? []

  return items.map((item, index) => ({ ...item, cell: layout[index] ?? '' }))
})
</script>

<template>
  <div class="grid grid-cols-2 grid-rows-2 gap-0.5 size-[100px] shrink-0 overflow-hidden">
    <!-- Videos show their poster with a play badge; the full tweet has the player. -->
    <div
      v-for="(tile, index) in tiles"
      :key="tile.id"
      class="relative min-h-0 cursor-zoom-in!"
      :class="tile.cell"
      @click.stop="emit('open', index)"
    >
      <img
        v-shimmer
        class="size-full object-cover cursor-zoom-in!"
        loading="lazy"
        :src="tile.src"
        :alt="tile.alt || alt"
      />

      <UIcon
        v-if="tile.video"
        name="lucide:play"
        class="absolute inset-0 m-auto size-5 text-white drop-shadow *:fill-white"
        aria-hidden="true"
      />
    </div>
  </div>
</template>
