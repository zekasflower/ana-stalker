<script setup>
import { computed, reactive, ref, useTemplateRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import Panzoom from '@panzoom/panzoom'

import { useBusy } from '@/composables/useBusy'
import { useMediaViewer } from '@/composables/useMediaViewer'
import { vShimmer } from '@/directives/shimmer'
import { useBookmarksStore } from '@/stores/bookmarks'
import { useGeneralStore } from '@/stores/general'

const { open, items, index, more } = useMediaViewer()
const busy = useBusy()

const current = computed(() => items.value[index.value] ?? null)
const hasMany = computed(() => items.value.length > 1)
const isGif = computed(() => current.value?.type === 'animated_gif')
const title = computed(() => (current.value ? `Media from @${current.value.handle}` : 'Media'))

// Both arrows always show, as in the design, so each end leads round to the
// other. Not forwards from the end of a list that is still arriving, though:
// its next part is already asked for (askForMore), and the next press moves
// on once it is in.
function step(direction) {
  const count = items.value.length
  if (direction > 0 && index.value === count - 1 && moreLeft.value) return

  index.value = (index.value + direction + count) % count
}

/*
 * The arrow keys step too, wherever the focus is: a click on the photo or
 * the space around it takes it off the buttons. Not while typing a zoom or
 * on a video, where they move the caret and seek, nor with a modifier, which
 * makes them the browser's (alt and left is Back).
 */
function onKeydown(event) {
  if (!hasMany.value || event.altKey || event.ctrlKey || event.metaKey) return
  if (event.target.closest?.('input, video')) return

  if (event.key === 'ArrowLeft') step(-1)
  else if (event.key === 'ArrowRight') step(1)
  else return

  event.preventDefault()
}

watch(open, (isOpen, _, onCleanup) => {
  if (!isOpen) return

  // A video left playing in the feed would talk over the one opened here.
  for (const video of document.querySelectorAll('video')) {
    if (!video.muted) video.pause()
  }

  window.addEventListener('keydown', onKeydown)
  onCleanup(() => window.removeEventListener('keydown', onKeydown))
})

// It shows what the page behind it has, so it goes when that page does
// (Back, say).
const route = useRoute()
watch(() => route.fullPath, () => { open.value = false })

/*
 * The viewer fills the screen, so it has no backdrop to click. A click on the
 * empty space around the media closes it instead, anywhere that isn't the
 * media or a control. Only a click that also began there: a zoomed photo's
 * drag can end outside the photo, and that still counts as a click on what
 * holds both ends. The press is read on its way down (capture), since
 * Panzoom keeps the photo's own from travelling up.
 */
const NOT_EMPTY = 'img, video, button, input, ol, [data-control]'
let pressedEmpty = false

function onPress(event) {
  pressedEmpty = !event.target.closest(NOT_EMPTY)
}

function onClick(event) {
  if (pressedEmpty && !event.target.closest(NOT_EMPTY) && !downloading.value) open.value = false
}

// It opens with the focus on itself, not on the first thumbnail, where Enter
// or the space bar would jump to that one.
function focusViewer(event) {
  event.preventDefault()
  event.target.focus({ preventScroll: true })
}

/*
 * The photo fits the space between the bars, never past its own size, as on
 * X. Its own size comes with the tweet, or failing that from the photo once
 * it loads.
 */
const area = useTemplateRef('area')
const room = reactive({ width: 0, height: 0 })

watch(area, (element, _, onCleanup) => {
  if (!element) return

  const observer = new ResizeObserver(([entry]) => {
    room.width = entry.contentRect.width
    room.height = entry.contentRect.height
  })

  observer.observe(element)
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })

const measured = reactive({})

function measure(event) {
  const { naturalWidth: width, naturalHeight: height } = event.target
  if (width && height && !current.value.width) measured[current.value.key] = { width, height }
}

const natural = computed(() => {
  const item = current.value
  if (!item) return null

  return measured[item.key] ?? (item.width && item.height ? { width: item.width, height: item.height } : null)
})

const fit = computed(() => {
  if (!natural.value || !room.width || !room.height) return 1

  return Math.min(1, room.width / natural.value.width, room.height / natural.value.height)
})

const box = computed(() => natural.value && {
  width: `${Math.round(natural.value.width * fit.value)}px`,
  height: `${Math.round(natural.value.height * fit.value)}px`,
})

/*
 * The feed's copy shows straight away, already loaded; the original upload,
 * up to 4096px a side, replaces it once it arrives, for zooming into. A
 * profile's picture or banner names its own (`full`): those addresses take
 * no size the same way.
 */
function fullSrc(item) {
  if (item.full) return item.full

  const url = new URL(item.src)
  url.searchParams.set('name', 'orig')
  return url.href
}

const arrived = reactive(new Set())

watch(current, item => {
  if (!item || item.video) return

  const src = fullSrc(item)
  if (arrived.has(src)) return

  const probe = new Image()
  probe.onload = () => arrived.add(src)
  probe.src = src
}, { immediate: true })

const shownSrc = computed(() => {
  const src = fullSrc(current.value)
  return arrived.has(src) ? src : current.value.src
})

/*
 * Zoom and pan come from Panzoom: the wheel, a pinch or a double click zooms
 * where it points, and a zoomed photo drags. The control below reads in the
 * photo's own size, like the design's "70%": a big photo fitted to the screen
 * shows under 100%.
 *
 * Panzoom works out where a zoom points from the photo's margins, so the
 * photo is centred with those (`m-auto`) and not by its parent.
 */
const MAX_ZOOM = 4
// How much of a zoom one pixel of wheel is. A trackpad sends many small
// events and a mouse wheel few big ones, so the zoom goes by the distance,
// not by the event. A trackpad pinch arrives as a wheel with ctrl held, in
// much smaller numbers.
const WHEEL_RATE = 0.002
const PINCH_RATE = 0.01

const image = useTemplateRef('image')
const scale = ref(1)
let panzoom = null

const maxZoom = computed(() => Math.max(MAX_ZOOM, fit.value))
const zoomed = computed(() => scale.value > 1.001)

/**
 * Where the photo may sit at a scale: it moves only as far as it overflows
 * the space, so an edge never comes inside it, and a side that fits stays in
 * the middle. Panzoom's own `contain` can't do this for a photo smaller than
 * the space around it.
 */
function held(element, x, y, at) {
  const reach = (size, space) => Math.max(0, size * at - space) / 2 / at
  const maxX = reach(element.offsetWidth, room.width)
  const maxY = reach(element.offsetHeight, room.height)

  return {
    x: Math.min(Math.max(x, -maxX), maxX),
    y: Math.min(Math.max(y, -maxY), maxY),
  }
}

watch(image, (element, _, onCleanup) => {
  if (!element) return

  const instance = Panzoom(element, {
    minScale: 1,
    maxScale: maxZoom.value / fit.value,
    panOnlyWhenZoomed: true,
    cursor: '',
    // Panzoom's own, but held in view. Where it had the photo further out,
    // it's told, or the next drag or zoom would start from out there.
    setTransform(target, { scale: at, x, y }, options) {
      const to = held(target, x, y, at)
      target.style.transform = `scale(${at}) translate(${to.x}px, ${to.y}px)`

      if (to.x !== x || to.y !== y) instance.pan(to.x, to.y, { force: true, animate: options.animate })
    },
  })

  function onChange(event) {
    scale.value = event.detail.scale
  }

  function onWheel(event) {
    event.preventDefault()

    // Some mice count in lines, not pixels.
    const distance = (event.deltaY || event.deltaX) * (event.deltaMode === 1 ? 16 : 1)
    const rate = event.ctrlKey ? PINCH_RATE : WHEEL_RATE

    instance.zoomToPoint(instance.getScale() * Math.exp(-distance * rate), event)
  }

  const parent = element.parentElement

  /*
   * A double click zooms in on where it points, to the photo's real size or
   * twice the fitted one, whichever is more, so it always shows; on a zoomed
   * photo it goes back. Panzoom's zoomToPoint can't animate, so this gives
   * its `zoom` the same point: the pointer from the photo's middle, which is
   * the space's, at the new scale.
   */
  function onDblclick(event) {
    if (instance.getScale() > 1.001) {
      instance.zoom(1, { animate: true })
      return
    }

    const to = Math.max(1 / fit.value, 2)
    const frame = parent.getBoundingClientRect()

    instance.zoom(to, {
      animate: true,
      focal: {
        x: (event.clientX - frame.left - frame.width / 2) * to,
        y: (event.clientY - frame.top - frame.height / 2) * to,
      },
    })
  }

  element.addEventListener('panzoomchange', onChange)
  element.addEventListener('dblclick', onDblclick)
  parent.addEventListener('wheel', onWheel, { passive: false })
  panzoom = instance
  scale.value = 1

  onCleanup(() => {
    element.removeEventListener('panzoomchange', onChange)
    element.removeEventListener('dblclick', onDblclick)
    parent.removeEventListener('wheel', onWheel)
    instance.destroy()
    if (panzoom === instance) panzoom = null
  })
}, { flush: 'post' })

// When the window, and so the fit, changes: the new limit, and the photo held
// in view again at the scale it has.
watch([fit, maxZoom, () => room.width, () => room.height], () => {
  if (!panzoom) return

  panzoom.setOptions({ maxScale: maxZoom.value / fit.value })
  panzoom.zoom(panzoom.getScale(), { animate: false })
})

const zoom = computed({
  get: () => fit.value * scale.value,
  set: value => panzoom?.zoom(value / fit.value, { animate: true }),
})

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

/*
 * A list that is still arriving ("See all media") gets its next part as its
 * end comes near, by either road: the strip scrolled towards it, or the
 * arrows reaching the last few. Like the feed, an end that is in reach
 * without scrolling counts, so a first part that all fits brings the next.
 * Whoever opened the viewer does the fetching.
 */
const STRIP_REACH = 200
const NEAR_END = 5

const loadingMore = computed(() => Boolean(more.value?.loading.value))
const moreLeft = computed(() => Boolean(more.value?.left.value))

function askForMore() {
  if (!open.value || !moreLeft.value || loadingMore.value) return

  const element = strip.value
  const stripNearEnd = element
    && element.scrollWidth - element.scrollLeft - element.clientWidth < STRIP_REACH

  if (stripNearEnd || index.value >= items.value.length - NEAR_END) more.value.load()
}

// Scrolling asks as it goes (see the strip); this asks whenever the answer
// could have changed without it: on opening, on stepping, and once a part
// has arrived, which may still leave the end in reach.
watch([open, strip, items, index, loadingMore, moreLeft], askForMore, { flush: 'post' })

/*
 * Saved under X's own file name, at the best quality X has: the original
 * photo, or the richest video, which can be more than the one played. The
 * file is fetched first, since a link can't make the browser save a file from
 * another site; if that's refused, it opens in a new tab to save from there.
 * Meanwhile the viewer blurs under the drawing logo, and stays open.
 */
const downloading = ref(false)

async function download() {
  const item = current.value
  const url = item.video ? (item.video.best ?? item.video.src) : fullSrc(item)
  downloading.value = true
  const done = busy.start('Downloading')

  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)

    const href = URL.createObjectURL(await response.blob())
    const link = Object.assign(document.createElement('a'), {
      href,
      // A banner's address ends in its size, no file name, so it brings one.
      download: item.name ?? new URL(url).pathname.split('/').pop(),
    })

    link.click()
    // Not at once: some browsers haven't begun saving yet.
    setTimeout(() => URL.revokeObjectURL(href), 30_000)
  } catch {
    window.open(url, '_blank', 'noopener')
  } finally {
    downloading.value = false
    done()
  }
}

// The bookmark of the tweet the media is from, the one on the tweet itself
// (stores/bookmarks). All the viewer has is its id, so the tweet is found
// where it was shown: among those fetched, or among the saved ones.
const bookmarks = useBookmarksStore()
const general = useGeneralStore()
const isBookmarked = computed(() => bookmarks.has(current.value?.tweetId))

function toggleBookmark() {
  const id = current.value.tweetId

  if (bookmarks.has(id)) {
    bookmarks.remove(id)
    return
  }

  const tweet = general.tweetFor(id) ?? bookmarks.find(id)
  if (tweet) bookmarks.add(tweet)
}

// Black like the tweet's carousel arrows, except on the dark page, which is
// that same black: there they're grey, as in the design, or they'd vanish.
// Each is level with the middle of the photo's space, which the bars above
// and below put a little off the screen's own: lower from tablets up, higher
// on a phone, where the top bar is shorter.
const ARROW = [
  'absolute top-[calc(50%-8px)] md:top-[calc(50%+4px)] -translate-y-1/2 text-elusive-blue',
  'bg-black-pearl hover:bg-black-pearl/85 active:bg-black-pearl/85',
  'dark:bg-zinc-700 dark:hover:bg-zinc-600 dark:active:bg-zinc-600',
]
</script>

<!-- A tweet's photos and videos full screen, in the page's colour: the
     others as thumbnails across the top with the actions beside them,
     arrows either side, and the zoom below. On a phone, as the mobile design
     draws it, the photo runs from edge to edge with the arrows over it, and
     the thumbnails start from the left of the bar, scrolling sideways when
     there are more than fit. -->
<template>
  <UModal
    v-model:open="open"
    fullscreen
    :title="title"
    :close="false"
    :dismissible="!downloading"
    :content="{ onOpenAutoFocus: focusViewer }"
    :ui="{
      overlay: 'z-60',
      content: 'z-60 bg-squash-blossom dark:bg-black-pearl divide-y-0'
    }"
  >
    <template #content>
      <div
        v-if="current"
        class="relative flex flex-col h-full"
        @pointerdown.capture="onPress"
        @click="onClick"
      >
        <header class="relative flex items-center justify-end gap-x-3 h-14 px-4 shrink-0 md:h-16 md:px-6">
          <!-- Placed in its own right at every width (`relative` on a
               phone), so each thumbnail's offset is from the strip's start,
               which is what the strip scrolls by. -->
          <ol
            v-if="hasMany"
            ref="strip"
            class="
              relative mr-auto min-w-0 flex items-center gap-x-1 overflow-x-auto [scrollbar-width:none]
              md:absolute md:left-1/2 md:top-1/2 md:-translate-x-1/2 md:-translate-y-1/2
              md:mr-0 md:max-w-[calc(100%-19rem)]
            "
            @scroll.passive="askForMore"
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

            <!-- While more is to come, a thumbnail's worth of space is kept
                 after the last one, so the next one's shimmer has somewhere
                 to stand that the strip can already scroll to. -->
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

          <div class="flex items-center gap-x-1.5 shrink-0">
            <UButton
              color="neutral"
              variant="link"
              icon="lucide:download"
              aria-label="Download"
              :disabled="downloading"
              :ui="{ base: 'text-default' }"
              @click="download"
            />

            <!-- A profile's picture or banner is from no tweet to save. -->
            <UButton
              v-if="current.tweetId"
              color="neutral"
              variant="link"
              icon="lucide:bookmark"
              :aria-label="isBookmarked ? 'Remove bookmark' : 'Bookmark'"
              :aria-pressed="isBookmarked"
              :ui="{
                base: 'text-default',
                leadingIcon: isBookmarked && '*:stroke-primary *:fill-primary'
              }"
              @click="toggleBookmark"
            />

            <UButton
              color="neutral"
              variant="link"
              icon="lucide:x"
              aria-label="Close"
              :ui="{ base: 'text-default' }"
              @click="open = false"
            />
          </div>
        </header>

        <div ref="area" class="relative flex-1 min-h-0 mt-2 flex md:mx-19 md:mt-6">
          <video
            v-if="current.video"
            :key="`video:${current.key}`"
            class="m-auto max-w-full max-h-full bg-black"
            :style="box"
            :src="current.video.src"
            :poster="current.src"
            :controls="!isGif"
            :loop="isGif"
            :muted="isGif"
            autoplay
            playsinline
            :aria-label="current.alt || `Video from @${current.handle}`"
          />

          <img
            v-else
            ref="image"
            :key="current.key"
            class="m-auto max-w-full max-h-full"
            :class="zoomed && 'cursor-grab active:cursor-grabbing'"
            :style="box"
            :src="shownSrc"
            :alt="current.alt || `Media from @${current.handle}`"
            draggable="false"
            @load="measure"
          />
        </div>

        <!-- A video has nothing to zoom, so it keeps the space empty. -->
        <div class="flex justify-center h-8 my-6 shrink-0">
          <UInputNumber
            v-if="!current.video"
            v-model="zoom"
            color="neutral"
            variant="none"
            class="w-43"
            data-control
            :min="fit"
            :max="maxZoom"
            :step="0.1"
            :step-snapping="false"
            :format-options="{ style: 'percent', maximumFractionDigits: 0 }"
            :increment="{ class: 'text-default' }"
            :decrement="{ class: 'text-default' }"
            :ui="{ base: 'text-sm text-default' }"
            aria-label="Zoom"
          />
        </div>

        <template v-if="hasMany">
          <UButton
            icon="lucide:chevron-left"
            color="neutral"
            aria-label="Previous media"
            :class="[ARROW, 'left-2 md:left-6']"
            @click="step(-1)"
          />

          <UButton
            icon="lucide:chevron-right"
            color="neutral"
            aria-label="Next media"
            :class="[ARROW, 'right-2 md:right-6']"
            @click="step(1)"
          />
        </template>
      </div>
    </template>
  </UModal>
</template>
