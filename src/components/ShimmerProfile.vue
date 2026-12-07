<!-- A profile on its way, in its broad strokes: the banner, the picture in
     its ring of the page's colour, where the profile column has them, then a
     bar for the name and two lines of text. The banner has the real one's
     shape, three times as wide as it's tall. -->
<template>
  <div class="space-y-3" aria-hidden="true">
    <header>
      <span class="shimmer block aspect-3/1 w-full" />

      <div class="-mt-6 px-4">
        <span class="block size-28 p-2 rounded-full bg-secondary">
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
