<!--
  Phones get the sizes their Figma frame draws. From 1440px (2xl) it's the
  desktop design's. Between, from tablets (md) up, they're a tenth smaller:
  they read a bit big at 1280px, and a tablet's shouldn't be any bigger.
-->
<template>
  <div class="flex-1 flex flex-col items-center px-4 md:px-8 pt-24 md:pt-[16vh] 2xl:pt-[18vh]">
    <!-- The field's width. A phone's spans the screen, up to a tablet's. -->
    <div class="w-full max-w-162 2xl:max-w-180 flex flex-col items-center gap-y-16 md:gap-y-18 2xl:gap-y-20">
      <BaseLogo class="w-50 md:w-54 2xl:w-60 h-auto" />

      <StalkForm class="w-full" />
    </div>
  </div>
</template>
