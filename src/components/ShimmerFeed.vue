<script setup>
import { computed } from 'vue'

const props = defineProps({
  /** Just the next one, at the end of the list, rather than a screenful. */
  more: { type: Boolean, default: false },
})

// About a screenful of tweets, the same on every tab: mostly words, one
// with a picture.
const SHAPES = [
  { lines: ['100%', '92%', '56%'] },
  { lines: ['84%'], media: true },
  { lines: ['100%', '70%'] },
]

const shapes = computed(() => (props.more ? SHAPES.slice(0, 1) : SHAPES))
</script>

<!-- The list view's tweets on their way. The grid's are ShimmerCards, among
     the grid's own. -->
<template>
  <div class="flex flex-col gap-y-6" aria-hidden="true">
    <ShimmerTweet v-for="(shape, index) in shapes" :key="index" v-bind="shape" />
  </div>
</template>
