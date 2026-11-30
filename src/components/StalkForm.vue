<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import * as v from 'valibot'

import { fetchProfile } from '@/api/twitter'
import { accountSchema } from '@/utils/handle'
import { useStalkGuard } from '@/composables/useStalkGuard'
import { useGeneralStore } from '@/stores/general'

const props = defineProps({
  variant: { type: String, default: 'default' },
})

const isMini = computed(() => props.variant === 'mini')

const route = useRoute()
const router = useRouter()
const store = useGeneralStore()
const { honeypot, looksAutomated, throttle, record } = useStalkGuard()

const schema = v.object({ account: accountSchema })

/**
 * On the target page the field shows the text that got you there — a URL
 * stays a URL. Falls back to the bare handle on a direct load, where there
 * is nothing typed to show. The homepage has no route param, so it is empty.
 */
function fieldFor(username) {
  if (!username) return ''
  return store.queryFor(username) || username
}

const state = reactive({ account: fieldFor(String(route.params.username ?? '')) })

watch(() => route.params.username, (username) => {
  state.account = fieldFor(String(username ?? ''))
})

const loading = ref(false)

function goToTarget(username) {
  router.push({ name: 'target', params: { username } })
}

async function onSubmit(event) {
  if (loading.value) return          // a lookup is already out
  if (looksAutomated()) return       // honeypot or instant submit: give nothing away

  // Over the rate limit: stop here. No designed surface for this state.
  if (throttle()) return

  const typed = state.account
  const handle = event.data.account

  // Already looked this one up — navigate without spending a credit. The
  // stored handle is used so the address reads the same as on a first lookup,
  // however it was capitalised this time.
  const known = store.profileFor(handle)

  if (known) {
    store.rememberQuery(typed, known.handle)
    goToTarget(known.handle)
    return
  }

  loading.value = true
  record()

  try {
    const profile = await fetchProfile(handle)
    store.setProfile(profile)
    store.rememberQuery(typed, profile.handle)
    goToTarget(profile.handle)
  } catch {
    // A failed or missing lookup simply doesn't navigate. No designed
    // surface for the failure yet.
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <UForm
    :schema="schema"
    :state="state"
    class="flex items-center"
    :class="isMini ? 'gap-x-6' : 'flex-col gap-y-10'"
    @submit="onSubmit"
  >
    <!-- Honeypot: off-screen for people, irresistible to naive bots. -->
    <input
      v-model="honeypot"
      type="text"
      name="website"
      tabindex="-1"
      autocomplete="off"
      aria-hidden="true"
      class="absolute -left-[9999px] size-0 opacity-0"
    >

    <UFormField name="account" :ui="{ error: 'hidden' }">
      <div
        class="flex flex-col"
        :class="isMini ? '' : 'gap-y-2'"
      >
        <UInput
          variant="none"
          :size="isMini ? 'md' : 'xl'"
          :disabled="loading"
          placeholder="@username, or URL"
          :ui="{
            root: 'w-full',
            base: `
              ${ isMini ? 'md:text-sm ps-6 pe-6' : 'md:text-3xl text-center' }
              text-primary placeholder:text-oil rounded-none ring-0
            `,
            leading: 'ps-0',
            trailing: 'pe-0'
          }"
          v-model="state.account"
        >
          <template #leading>
            <BaseLeftEye
              v-if="state.account"
              :class="isMini && 'w-4'"
            />
          </template>
          <template #trailing>
            <BaseRightEye
              v-if="state.account"
              :class="isMini && 'w-4'"
            />
          </template>
        </UInput>
  
        <BaseBorder class="w-full" />
      </div>
    </UFormField>

    <UButton
      type="submit"
      :size="isMini ? 'md' : 'xl'"
      :loading="loading"
      :disabled="loading"
      :ui="{
        base: isMini ? 'px-6' : 'px-14 py-3'
      }"
      :label="isMini ? 'Stalk' : `Let's Stalk`"
    />
  </UForm>
</template>
