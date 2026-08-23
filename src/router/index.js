import { createRouter, createWebHistory } from 'vue-router'

const routes = [
  {
    path: '/',
    component: () => import('@/views/homepage.vue'),
  },

  {
    path: '/target/:akadivlopr',
    name: 'target',
    component: () => import('@/views/TargetPage.vue')
  },

  {
    path: '/:pathMatch(.*)*',
    redirect: '/',
    component: () => import('@/views/homepage.vue'),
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