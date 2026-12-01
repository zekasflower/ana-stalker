<script setup>
defineProps({
  /**
   * A tweet's text or a bio, in runs from the API module: plain text, web
   * addresses (`href`) and @mentions (`to`, a profile on this site).
   */
  parts: { type: Array, required: true },
})
</script>

<!-- One line on purpose: the text keeps its own line breaks (pre-wrap), so
     any whitespace between these tags would show. Links look like the rest
     of the site's: the accent colour, underlined. A @handle or web address
     has its own direction, so a leading one doesn't make Arabic text read
     left to right: the paragraph goes by the author's own first words, and
     a hashtag is one of them. -->
<template>
  <p class="whitespace-pre-wrap wrap-break-word" dir="auto"><template v-for="(part, index) in parts" :key="index"><RouterLink v-if="part.to" :to="part.to" dir="auto" class="text-primary underline">{{ part.text }}</RouterLink><a v-else-if="part.href" :href="part.href" :dir="part.text.startsWith('#') ? null : 'auto'" target="_blank" rel="noopener noreferrer" class="text-primary underline">{{ part.text }}</a><template v-else>{{ part.text }}</template></template></p>
</template>
