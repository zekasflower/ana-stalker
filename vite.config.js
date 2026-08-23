import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import ui from '@nuxt/ui/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    ui({
      ui: {
        button: {
          slots: {
            base: 'rounded-none'
          },
          compoundVariants: [
            {
              color: 'primary',
              variant: 'solid',
              class: 'text-secondary'
            },
          ]
        }
      }
    })
  ],
  resolve: { alias: { '@': '/src' } },
})
