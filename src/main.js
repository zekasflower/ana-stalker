import './css/style.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import ui from '@nuxt/ui/vue-plugin'
import { Icon } from '@iconify/vue'

import App from './App.vue'
import router from './router'

const app = createApp(App)
const pinia = createPinia()

/* Iconify */
app.component('Icon', Icon)

/* Nuxt UI */
app.use(ui)
app.use(pinia)
app.use(router)

app.mount('#app')
