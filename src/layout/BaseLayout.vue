<template>
  <UApp>
    <UHeader
      title=""
      :ui="{
        root: 'bg-transparent border-b-0 backdrop-blur-none'
      }"
    >
  
      <template #right>
        <UColorModeButton
          color="primary"
          variant="link"
          size="xl"
          :ui="{
            base: 'p-1',
            leadingIcon: 'size-8 [&_path]:stroke-[1.5px] [&_circle]:stroke-[1.5px]'
          }"
        />
      </template>
    </UHeader>

    <RouterView />
  </UApp>
</template>

