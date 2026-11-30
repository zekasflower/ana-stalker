import { createRouter, createWebHistory } from 'vue-router'
import * as v from 'valibot'

import { accountSchema } from '@/utils/handle'

const routes = [
  {
    path: '/',
    component: () => import('@/views/homepage.vue'),
  },

  {
    path: '/target/:username',
    name: 'target',
    component: () => import('@/views/TargetPage.vue'),
    // A typed or pasted address skips the form, so the form's check runs
    // here too: anything that can't be a handle goes home instead of
    // spending a lookup, and "@name" settles on the bare handle.
    beforeEnter(to) {
      const result = v.safeParse(accountSchema, to.params.username)

      if (!result.success) return '/'

      if (result.output !== to.params.username) {
        return { name: 'target', params: { username: result.output }, replace: true }
      }
    },
  },

  {
    path: '/:pathMatch(.*)*',
    redirect: '/',
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (to.hash) {
      return new Promise((resolve) => {
        setTimeout(() => {
          const element = document.querySelector(to.hash)
          if (element) {
            resolve({
              el: to.hash,
              behavior: 'smooth',
              top: 80,
            })
          } else {
            resolve({ top: 0 })
          }
        }, 100)
      })
    }
    
    return savedPosition || { top: 0 }
  },
})


export default router