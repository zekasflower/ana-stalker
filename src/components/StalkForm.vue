<script setup>
import { ref } from 'vue'

const username = ref('')

const props = defineProps(['variant'])
</script>

<template>
  <UForm
    class="flex items-center"
    :class="props.variant === 'mini' ? ' gap-x-6' : 'flex-col gap-y-10' "
  >
    <UFormField>
      <div
        class="flex flex-col"
        :class="props.variant === 'mini' ? '' : 'gap-y-2'"
      >
        <UInput
          variant="none"
          :size="props.variant === 'mini' ? 'md' : 'xl'"
          placeholder="@username, or URL"
          :ui="{
            root: 'w-full',
            base: `
              ${ props.variant === 'mini' ? 'md:text-sm ps-6 pe-6' : 'md:text-3xl text-center' }
              text-primary placeholder:text-oil rounded-none
            `,
            leading: 'ps-0',
            trailing: 'pe-0'
          }"
          v-model="username"
        >
          <template #leading>
            <BaseLeftEye
              v-if="username"
              :class="props.variant === 'mini' && 'w-4'"
            />
          </template>
          <template #trailing>
            <BaseRightEye
              v-if="username"
              :class="props.variant === 'mini' && 'w-4'"
            />
          </template>
        </UInput>
  
        <BaseBorder class="w-full" />
      </div>
    </UFormField>

    <UButton
      type="submit"
      :size="props.variant === 'mini' ? 'md' : 'xl'"
      :ui="{
        base: props.variant === 'mini' ? 'px-6' : 'px-14 py-3'
      }"
      :label="props.variant === 'mini' ? 'Stalk' : `Let's Stalk`"
    />
  </UForm>
</template>