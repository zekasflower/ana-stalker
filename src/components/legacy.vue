<script setup>
import { reactive, watch } from 'vue'
import * as v from 'valibot'

// Paths on x.com that aren't user profiles
const RESERVED = new Set([
  'home', 'explore', 'search', 'settings', 'notifications', 'messages',
  'i', 'intent', 'compose', 'login', 'signup', 'about', 'tos', 'privacy'
])

function toHandle(input) {
  let s = input.trim()

  const urlMatch = s.match(
    /^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:twitter|x)\.com\/(?:#!\/)?([^/?#]+)/i
  )
  if (urlMatch) s = urlMatch[1]

  return s.replace(/^@/, '').replace(/\/+$/, '').split(/[?#]/)[0]
}

const schema = v.object({
  account: v.pipe(
    v.string(),
    v.trim(),
    v.nonEmpty('Enter a username or profile link'),
    v.transform(toHandle),
    v.check(
      h => !RESERVED.has(h.toLowerCase()),
      'That is not a profile URL'
    ),
    v.regex(
      /^[A-Za-z0-9_]{1,15}$/,
      'Usernames are 1–15 characters: letters, numbers, underscores'
    )
  )
})

const state = reactive({
  account: ''
})

const toast = useToast()

// Normalize pasted URLs into a bare handle
watch(() => state.account, (val) => {
  if (val.includes('/') || val.startsWith('@')) {
    const clean = toHandle(val)
    if (clean !== val) state.account = clean
  }
})

async function onSubmit(event) {
  toast.add({
    title: 'Found',
    description: `Searching for @${event.data.account}`,
    color: 'success'
  })
  console.log(event.data.account)
}
</script>

<template>
  <UForm :schema="schema" :state="state" class="space-y-4" @submit="onSubmit">
    <UFormField
      name="account"
    >
      <div>
        <UInput
          variant="none"
          placeholder="@username, or URL"
        />
  
        <BaseBorder />
      </div>
    </UFormField>

    <UButton type="submit">
      Search
    </UButton>
  </UForm>
</template>