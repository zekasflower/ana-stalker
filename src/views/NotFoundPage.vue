<!--
  Any address the app doesn't know. The logo's eyes, cut flat, peek over the
  brush line from the homepage's field, with a word and the way back under
  them. The header leaves out its small logo here, as on the homepage.

  Also the blocked page (utils/blocked.js), with its own code and line and no
  way back, since every address leads here.
-->
<script setup>
defineProps({
  code: { type: String, default: '404' },
  line: { type: String, default: 'Nobody here but us.' },
  back: { type: Boolean, default: true },
})
</script>

<template>
  <!-- In the middle of the screen: the room left under it matches the
       header above it. -->
  <UContainer class="flex-1 flex flex-col items-center justify-center gap-y-16 pb-(--ui-header-height)">
    <!-- The line at the field's 720px and the eyes across 396px of it, the
         size the design draws them. A narrower screen gets both smaller. -->
    <div class="relative w-full max-w-180">
      <!-- The eyes are the field's own (BaseLeftEye, BaseRightEye) at the
           logo's spacing, a touch wider than tall as in the design, and cut
           65px down, about two thirds of the way. -->
      <div class="relative mx-auto w-[55%] aspect-[396/65] overflow-hidden">
        <BaseLeftEye
          preserveAspectRatio="none"
          class="absolute top-0 left-0 w-[34.22%] h-[154.52%]"
        />
        <BaseRightEye
          preserveAspectRatio="none"
          class="absolute top-0 right-0 w-[34.22%] h-[154.52%]"
        />
      </div>

      <!-- Centred on the cut, so it runs right along it. -->
      <BaseBorder class="absolute inset-x-0 bottom-0 w-full translate-y-1/2" />
    </div>

    <div class="flex flex-col items-center gap-y-6 text-center">
      <div class="flex flex-col items-center gap-y-2">
        <p class="text-muted">
          {{ code }}
        </p>
        <p class="text-3xl">
          {{ line }}
        </p>
      </div>

      <!-- Underlined in the accent, as Try again is. -->
      <ULink v-if="back" to="/" class="text-primary underline">
        Back to stalking
      </ULink>
    </div>
  </UContainer>
</template>
