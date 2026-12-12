<script setup>
import { computed, defineAsyncComponent } from 'vue'
import { useRoute } from 'vue-router'

import { useBookmarksStore } from '@/stores/bookmarks'
import { useTargetsStore } from '@/stores/targets'
import { blocked } from '@/utils/blocked'

// The 404 page's look, loaded only for a blocked device, as the route loads
// it only for an unknown address.
const BlockedPage = defineAsyncComponent(() => import('@/views/NotFoundPage.vue'))

const route = useRoute()
const targets = useTargetsStore()
const bookmarks = useBookmarksStore()

// A link appears once there's something behind it, and goes again once that
// has all been let go. Each also stays while its page is open, where what's
// let go of stays on the page until it's left. A blocked device has none:
// every page is the blocked one.
const showsTargets = computed(() => !blocked && (targets.list.length > 0 || route.name === 'targets'))
const showsBookmarks = computed(() => !blocked && (bookmarks.list.length > 0 || route.name === 'bookmarks'))

// On a phone, a profile's tabs take the top of the screen once it has
// scrolled away (TargetPage), so there the header leaves with the profile.
// A tweet's page has no tabs on a phone, so its header stays.
const leavesOnPhones = computed(() => route.name === 'target')
</script>

<template>
  <UApp>
    <!-- The links sit in the middle at every width, so there's nothing for
         the mobile menu toggle to open. Both sides take an equal share of the
         row whatever is in them, so the links stay at the exact centre of the
         screen and the logo, when there is one, doesn't push them over. The
         header stays at the top while the page scrolls, in the page's own
         colour, so tweets pass under it rather than showing through. (Not
         on a profile on a phone: see leavesOnPhones.) -->
    <UHeader
      :toggle="false"
      :ui="{
        root: ['bg-secondary border-b-0 backdrop-blur-none', leavesOnPhones && 'max-md:static'],
        left: 'flex-1',
        center: 'flex',
        right: 'flex-1'
      }"
    >
      <!-- The homepage shows the logo large in the page, and the 404 and
           blocked pages its eyes, so not here too. -->
      <template #left>
        <div>
          <ULink v-if="!blocked && route.path !== '/' && route.name !== 'not-found'" to="/" aria-label="Stalki">
            <BaseLogo class="w-16 md:w-20 h-auto" />
          </ULink>
        </div>
      </template>

      <!-- The page you're on in the text colour, the rest muted. `exact` is
           what has the link tell screen readers it's the current page. -->
      <nav v-if="showsTargets || showsBookmarks" class="flex items-center">
        <ULink v-if="showsTargets" to="/targets" exact class="px-3 py-1.5" active-class="text-default">
          Targets
        </ULink>

        <ULink v-if="showsBookmarks" to="/bookmarks" exact class="px-3 py-1.5" active-class="text-default">
          Bookmarks
        </ULink>
      </nav>

      <template #right>
        <UColorModeButton
          color="primary"
          variant="link"
          size="xl"
          :ui="{
            base: 'p-1',
            leadingIcon: 'size-6 [&_path]:stroke-[1.5px] [&_circle]:stroke-[1.5px]'
          }"
        />
      </template>
    </UHeader>

    <!-- In place of every page, so none that looks anything up is opened.
         The address stays as it was typed. -->
    <BlockedPage
      v-if="blocked"
      code="403"
      line="Fuck Israel."
      :back="false"
    />
    <RouterView v-else />

    <!-- Opened by whichever tweet's media is clicked (useMediaViewer). -->
    <MediaViewer />

    <!-- Over everything while a click waits on a lookup (useBusy). -->
    <BusyOverlay />
  </UApp>
</template>
