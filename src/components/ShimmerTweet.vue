<script setup>
defineProps({
  /** Its text, as the width of each line. */
  lines: { type: Array, default: () => ['100%', '92%', '64%'] },
  /** A photo or video under the text. */
  media: { type: Boolean, default: false },
  /** Its lines start from the right, among tweets that read that way. */
  rtl: { type: Boolean, default: false },
})
</script>

<!-- A tweet on its way, in its broad strokes: a short bar where the date
     goes, its lines of text, and maybe a picture. -->
<template>
  <div class="flex flex-col gap-y-3" aria-hidden="true">
    <span class="shimmer h-3 w-14" />

    <div class="flex flex-col gap-y-3" :class="rtl && 'items-end'">
      <span
        v-for="(width, index) in lines"
        :key="index"
        class="shimmer h-3"
        :style="{ width }"
      />
    </div>

    <span v-if="media" class="shimmer w-full max-w-[540px] aspect-video" />
  </div>
</template>
