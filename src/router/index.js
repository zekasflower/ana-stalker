import { createRouter, createWebHistory } from 'vue-router'
import * as v from 'valibot'

import { accountSchema } from '@/utils/handle'

/**
 * A typed or pasted address skips the form, so the form's check runs here
 * too: anything that can't be a handle goes home instead of spending a
 * lookup, and "@name" settles on the bare handle.
 */
function checkHandle(to) {
  const result = v.safeParse(accountSchema, to.params.username)

  if (!result.success) return '/'

  if (result.output !== to.params.username) {
    return { name: to.name, params: { ...to.params, username: result.output }, replace: true }
  }
}

// One component for both, so moving between a profile's feed and one of its
// tweets keeps the profile on screen instead of building the page again.
const TargetPage = () => import('@/views/TargetPage.vue')

const routes = [
  {
    path: '/',
    component: () => import('@/views/homepage.vue'),
  },

  {
    path: '/target/:username',
    name: 'target',
    component: TargetPage,
    beforeEnter: checkHandle,
  },

  // A tweet and its replies, beside the profile it was opened from.
  // Anything but a number for the id goes home with the other bad addresses.
  {
    path: '/target/:username/tweet/:tweetId(\\d+)',
    name: 'tweet',
    component: TargetPage,
    beforeEnter: checkHandle,
  },

  // The accounts saved with the Target button.
  {
    path: '/targets',
    name: 'targets',
    component: () => import('@/views/TargetsPage.vue'),
  },

  // The tweets saved with the bookmark button.
  {
    path: '/bookmarks',
    name: 'bookmarks',
    component: () => import('@/views/BookmarksPage.vue'),
  },

  {
    path: '/:pathMatch(.*)*',
    redirect: '/',
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  // Back and forward return to where the page was; anywhere new starts at
  // the top.
  scrollBehavior(to, from, savedPosition) {
    return savedPosition || { top: 0 }
  },
})


export default router