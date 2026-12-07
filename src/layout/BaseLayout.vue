<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'

import { useTargetsStore } from '@/stores/targets'

const route = useRoute()
const targets = useTargetsStore()

// A link appears once there's something behind it, and goes again once that
// has all been let go. The Targets one also stays while its page is open,
// where a row outlives its account being let go until the page is left.
// Bookmarks aren't kept yet, so they have no link.
const showsTargets = computed(() => targets.list.length > 0 || route.name === 'targets')
</script>

<template>
  <UApp>
    <!-- The links sit in the middle at every width, so there's nothing for
         the mobile menu toggle to open. The header stays at the top while
         the page scrolls, in the page's own colour, so tweets pass under it
         rather than showing through. -->
    <UHeader
      :toggle="false"
      :ui="{
        root: 'bg-secondary border-b-0 backdrop-blur-none',
        center: 'flex'
      }"
    >
      <!-- The homepage shows the logo large in the page, so not here too. -->
      <template #left>
        <div>
          <ULink v-if="route.path !== '/'" to="/" aria-label="Ana Stalker">
            <BaseLogo class="w-20 h-auto" />
          </ULink>
        </div>
      </template>

      <!-- The page you're on in the text colour, the rest muted. `exact` is
           what has the link tell screen readers it's the current page. -->
      <nav v-if="showsTargets" class="flex items-center">
        <ULink to="/targets" exact class="px-3 py-1.5" active-class="text-default">
          Targets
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

    <RouterView />

    <!-- Opened by whichever tweet's media is clicked (useMediaViewer). -->
    <MediaViewer />

    <!-- Over everything while a click waits on a lookup (useBusy). -->
    <BusyOverlay />
  </UApp>
</template>
