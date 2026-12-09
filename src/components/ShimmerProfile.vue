<!-- A profile on its way, in its broad strokes: the banner, the picture in
     its ring of the page's colour, where the profile column has them, then a
     bar for the name and two lines of text. The banner has the real one's
     shape, three times as wide as it's tall. On a phone it reaches the
     screen's edges and the picture is smaller, as the profile's are there. -->
<template>
  <div class="space-y-3" aria-hidden="true">
    <header>
      <span class="shimmer block aspect-3/1 -mx-4 sm:-mx-6 md:mx-0" />

      <div class="-mt-5 md:-mt-6 md:px-4">
        <span class="block size-16 p-1 md:size-28 md:p-2 rounded-full bg-secondary">
          <span class="shimmer block size-full rounded-full" />
        </span>
      </div>
    </header>

    <div class="flex flex-col gap-y-3 py-1.5">
      <span class="shimmer h-5 w-40" />
      <span class="shimmer h-3 w-full" />
      <span class="shimmer h-3 w-2/3" />
    </div>
  </div>
</template>
