<script setup>
import { useRoute } from 'vue-router'

const route = useRoute()
</script>

<template>
  <UApp>
    <!-- No nav yet, so the mobile menu toggle would open an empty panel.
         It stays at the top while the page scrolls, in the page's own
         colour, so tweets pass under it rather than showing through. -->
    <UHeader
      :toggle="false"
      :ui="{
        root: 'bg-secondary border-b-0 backdrop-blur-none'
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
