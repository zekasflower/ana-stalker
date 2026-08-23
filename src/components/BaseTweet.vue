<script setup>
import { ref } from 'vue';


const stats = ref({
  replies: { icon: 'lucide:reply', value: 3, },
  retweets: { icon: 'lucide:repeat-2', value: 3, },
  likes: { icon: 'lucide:heart', value: 3, },
  reach: { icon: 'lucide:chart-no-axes-column', value: 3, },
})

const actions = ref({
  bookmark: { icon: 'lucide:bookmark', value: false, },
  link: { icon: 'lucide:link', value: 'https://www.anastalker.com/target/akadivlopr/tweet-no-13', },
  original: { icon: 'lucide:twitter', value: 'https://www.x.com/akadivlopr/tweet-no-13', },
})
</script>

<template>
  <section class="flex flex-col gap-y-1 border border-oil/40 p-3 relative">

    <UIcon
      name="lucide:repeat-2"
      class="p-0.5 text-xl absolute bg-secondary -top-2.5 left-1"
    />

    <header class="flex items-center justify-between">
      <div class="flex items-center text-xs text-oil">
        <div class="flex items-center">
          <UAvatar
            size="sm"
            src="https://pbs.twimg.com/profile_images/2079985548324646913/1zELxDNx_400x400.jpg"
            class="me-1.5"
          />

          <h3 class="font-semibold text-primary">abdullah</h3>&nbsp;
          <span>@akadivlopr</span>
          <span class="mx-1 text-oil">·</span>
        </div>
        <span>Jul 11, 2026</span>
      </div>

      <ul
        class="flex items-center gap-x-1.5 text-oil"
      >

        <li
          v-for="(stat, key, index) in stats"
          class="flex items-center gap-x-0.5 p-0.5"
        >
          <UIcon :name="stat.icon" />
          <span v-text="stat.value" class="text-xs" />
        </li>

        <UButton
          variant="link"
          size="xs"
          v-for="(action, key, index) in actions"
          @click="actions.bookmark.value = !actions.bookmark.value"
          :icon="action.icon"
          :ui="{
            base: 'p-0.5 text-oil',
            leadingIcon: (key === 'bookmark' && action.value) && '*:stroke-primary *:fill-primary'
          }"
        />
      </ul>
    </header>

    <div>
      <p class="text-sm">
        I wish I wasn't so stupid
      </p>
    </div>

    <div>
      <img
        class="object-contain max-h-100"
        src="https://pbs.twimg.com/profile_images/2079985548324646913/1zELxDNx_400x400.jpg"
      />
    </div>

    <section class="flex flex-col gap-y-1 border border-oil/40 p-3">
      <header class="flex items-center justify-between">
        <div class="flex items-center text-xs text-oil">
          <div class="flex items-center">
            <UAvatar
              size="sm"
              src="https://pbs.twimg.com/profile_images/2079985548324646913/1zELxDNx_400x400.jpg"
              class="me-1.5"
            />

            <h3 class="font-semibold text-primary">abdullah</h3>&nbsp;
            <span>@akadivlopr</span>
            <span class="mx-1 text-oil">·</span>
          </div>
          <span>Jul 11, 2026</span>
        </div>
      </header>

      <div>
        <p class="text-sm">
          I wish I wasn't so stupid
        </p>
      </div>

      <div>
        <img
          class="object-contain max-h-100"
          src="https://pbs.twimg.com/profile_images/2079985548324646913/1zELxDNx_400x400.jpg"
        />
      </div>
    </section>
  </section>
</template>