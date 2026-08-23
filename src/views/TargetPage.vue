<script setup>
import { ref } from 'vue'

const isTarget = ref(false)

const contentTabs = ref([
  { label: 'Tweets' },
  { label: 'Media' },
])

const viewTabs = ref([
  { label: 'List' },
  { label: 'Grid' },
])
</script>

<template>
  <UContainer class="h-full">
    <div class="flex gap-x-6 h-full w-full">
      <div class="w-93.75 shrink-0 space-y-3">
        <header>
          <img
            class="h-37.5 object-cover"
            src="https://pbs.twimg.com/profile_banners/2079984992948494337/1784752625/1500x500"
          />

          <div class="flex items-center justify-between -mt-6 px-4">
            <UAvatar
              src="https://pbs.twimg.com/profile_images/2079985548324646913/1zELxDNx_400x400.jpg"
              :ui="{
                root: 'size-28 p-1.5 inset-ring-8 inset-ring-secondary',
              }"
            />

            <UButton
              :variant="isTarget ? 'outline' : 'solid'"
              type="submit"
              size="md"
              :ui="{
                base: 'px-4 ring-oil dark:ring-zinc-500'
              }"
              @click="isTarget = !isTarget"
            >
              {{ isTarget ? 'Targeting' : 'Target' }}
            </UButton>
          </div>
        </header>

        <div class="space-y-1.5">
          <div>
            <h1 class="text-2xl font-bold">abdullah</h1>
            <h4 class="text-oil">@akadivlopr</h4>
          </div>

          <p>Everything is connected</p>

          <div class="flex gap-x-4 flex-wrap text-oil text-sm">
            <div class="inline-flex items-center gap-x-1">
              <UIcon name="game-icons:cave-entrance" class="size-4" />
              Rasta Garfield
            </div>
            <ULink to="https://ngl.link/akadivlopr" target="_blank" class="text-black underline">ngl.link/akadivlopr</ULink>
          </div>

          <div class="flex gap-x-4 flex-wrap text-oil text-sm">
            <div class="inline-flex items-center gap-x-1">
              <UIcon name="lucide:baby" class="size-4" />
              Born 1 October
            </div>
            <div class="inline-flex items-center gap-x-1">
              <UIcon name="game-icons:potion-of-madness" class="size-4" />
              Joined July 2026
            </div>
          </div>

          <div class="flex gap-x-4 flex-wrap text-sm text-oil">
            <div class="inline-flex items-center gap-x-1">
              <strong class="font-semibold text-primary">313</strong>
              Following
            </div>
            <div class="inline-flex items-center gap-x-1">
              <strong class="font-semibold text-primary">3.4K</strong>
              Followers
            </div>
            <div class="inline-flex items-center gap-x-1">
              <strong class="font-semibold text-primary">82.9K</strong>
              Tweets
            </div>
          </div>
        </div>
        <div class="mt-4 flex flex-col gap-y-3">
          <UTabs
            variant="link"
            :content="false"
            :items="contentTabs"
            :ui="{
              list: 'border-0 gap-x-3 p-0',
              trigger: 'data-[state=inactive]:text-oil p-0'
            }"
          />
          <UTabs
            variant="link"
            :content="false"
            :items="viewTabs"
            :ui="{
              list: 'border-0 gap-x-3 p-0',
              trigger: 'data-[state=inactive]:text-oil p-0'
            }"
          />
        </div>
      </div>
      <div class="grow flex flex-col gap-y-6 h-200 overflow-y-auto">
        <StalkForm variant="mini" />

        <BaseTweet />
      </div>
    </div>
  </UContainer>
</template>